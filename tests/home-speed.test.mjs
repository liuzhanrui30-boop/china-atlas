import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate} from 'node:timers/promises';
import ts from 'typescript';
import {browserStart} from './browser-clock.mjs';
import {firstScriptBaseline,firstScriptLimit} from '../deploy/home-budget.mjs';
import {homeCities,previewCities,templates,tripRoute} from '../src/homeRoutes.ts';
import {templatePreferences} from '../src/planner.ts';
import {cities} from '../src/catalog.ts';
import {markerKey} from '../src/mapCities.ts';
import {markerNames} from '../src/mapLayout.ts';
import {takeHomeIntent} from '../src/homeLaunch.ts';
import {chunk} from '../src/chunks.ts';

test('importing the home profiler and speed gate leaves the caller’s clock alone',async()=>{
  const before=globalThis.Date;
  await import('./home-speed-browser.mjs');
  assert.equal(globalThis.Date,before);
  await import('./home-profile.mjs');
  assert.equal(globalThis.Date,before);
});

test('Discover creates the English short date formatter only when a trip needs it',()=>{
  const source=ts.transpileModule(readFileSync('src/dateText.ts','utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const dates={},calls=[];
  runInNewContext(source,{exports:dates,Intl:{DateTimeFormat:function(locale,options){
    calls.push([locale,options.timeZone]);
    return new Intl.DateTimeFormat(locale,options);
  }}});
  assert.equal(dates.tripRange('2026-06-01','2026-06-03','zh'),'2026年6月1日至3日');
  assert.equal(calls.length,0);
  assert.equal(dates.tripRange('2026-06-01','2026-06-03','en'),'Jun 1 – 3, 2026');
  assert.equal(dates.displayDate('2026-06-12','en'),'Jun 12, 2026');
  assert.deepEqual(calls,[['en-US','UTC']]);
});

test('Discover summaries and map previews agree with the full planner and bilingual catalogue',()=>{
  assert.equal(Object.keys(homeCities).length,12);
  for(const [id,cn] of Object.entries(homeCities)){
    assert.equal(cn,cities[id].chinese);
    assert.equal(markerNames[markerKey(id)],cities[id].name);
  }
  for(const template of templates){
    assert.deepEqual(previewCities(template),tripRoute(templatePreferences(template,browserStart.slice(0,10))));
  }
});

test('an early search or route tap transfers once, including Chinese and the chosen route',()=>{
  const events=[];
  const actions={onSearch:q=>events.push(q),onGuide:item=>events.push(item.cover),onTemplate:item=>events.push(item.name)};
  for(const name of ['search','route1','plan0']){
    globalThis.atlasIntent={name,query:'故宫'};
    takeHomeIntent(actions);
    takeHomeIntent(actions);
    assert.equal(globalThis.atlasIntent,undefined);
  }
  assert.deepEqual(events,['故宫','shantang','Classic China']);
});

test('shared code waits for both covers and never blocks other pages or native launches',async()=>{
  const wall=Promise.withResolvers(),canal=Promise.withResolvers(),seen=[];
  globalThis.atlasPhotos=Promise.all([wall.promise,canal.promise]);
  globalThis.atlasShared=async()=>{seen.push('shared')};
  try{
    const task=chunk(async()=>{seen.push('page')});
    wall.resolve();
    await setImmediate();
    assert.deepEqual(seen,[]);
    canal.resolve();
    await task;
    assert.deepEqual(seen,['shared','page']);
  }finally{
    delete globalThis.atlasShared;
    delete globalThis.atlasPhotos;
  }
  assert.equal(await chunk(async()=>42),42);
});

test('cold Chinese startup waits for both dictionaries and stays on the retry screen if unavailable',async()=>{
  const source=ts.transpileModule(readFileSync('index.ts','utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  for(const mode of ['en','zh','error']){
    const pending=Promise.withResolvers(),steps=[];
    const modules={
      '@expo/metro-runtime':{},expo:{registerRootComponent:()=>steps.push('mounted')},
      './src/dictionary':{chineseReady:()=>false,loadChinese:()=>{steps.push('Chinese');return pending.promise}},
      './src/initialApp':{initialApp:()=>function App(){}},
      './src/storage':{read:()=>mode==='en'?'en':'zh'},
    };
    runInNewContext(source,{exports:{},require:name=>modules[name],Event,
      document:{getElementById:id=>id==='atlas-shell'&&{dispatchEvent:event=>steps.push(event.type)}}});
    assert.deepEqual(steps,mode==='en'?['mounted']:['Chinese']);
    if(mode==='error')pending.reject(Error('offline'));
    else pending.resolve();
    await setImmediate();
    assert.deepEqual(steps,mode==='en'?['mounted']:['Chinese',mode==='error'?'error':'mounted']);
  }
});

test('offline registration prepares languages only for Chinese, installed or standalone sessions',async()=>{
  const source=readFileSync('deploy/offline-register.js','utf8');
  for(const mode of ['en','zh','ios','standalone']){
    const seen=[],events={},photos=Promise.withResolvers();
    const navigator={standalone:mode==='ios',serviceWorker:{addEventListener(){},
      register:async url=>seen.push(url.pathname),
      ready:Promise.resolve({active:{postMessage:data=>seen.push(data.type)}}),
    }};
    runInNewContext(source,{navigator,URL,MutationObserver:class{disconnect(){}},
      clearTimeout:()=>{},setTimeout:fn=>fn(),document:{querySelector:s=>s==='[data-testid="atlas-ready"]',currentScript:{src:'https://example.org/atlas/offline-register.js'},
      documentElement:{lang:mode==='zh'?'zh-CN':'en'}},matchMedia:()=>({matches:mode==='standalone'}),
      window:{atlasPhotos:photos.promise,addEventListener:(name,fn)=>events[name]=fn}});
    await setImmediate();
    assert.deepEqual(seen,[]);
    photos.resolve();
    await setImmediate();
    if(mode==='en'){
      assert.deepEqual(seen,['/atlas/offline-worker.js']);
      await events.appinstalled();
    }
    assert.deepEqual(seen,['/atlas/offline-worker.js','atlas:languages']);
  }
});

test('launch gate uses three independent medians and the measured script plus two percent',async()=>{
  const {medians,failures}=await import('./home-speed-browser.mjs');
  assert.ok(firstScriptBaseline>0&&firstScriptBaseline<=420000);
  assert.equal(firstScriptLimit,Math.floor(firstScriptBaseline*1.02));
  assert.ok(firstScriptLimit<=420000);
  const rows=[{lcp:5000,cls:.05,usable:2700,firstPhoto:750},
    {lcp:4000,cls:.01,usable:3500,firstPhoto:700},{lcp:3200,cls:.08,usable:3000,firstPhoto:800}];
  const result=medians(rows);
  assert.deepEqual(result,{lcp:4000,cls:.05,usable:3000,firstPhoto:750});
  assert.deepEqual(failures(result),[]);
  assert.deepEqual(failures({...result,lcp:4001,cls:.051,usable:3001}),['lcp','cls','usable']);
  assert.throws(()=>medians(rows.slice(0,2)));
  assert.throws(()=>medians([{...rows[0],firstPhoto:0},...rows.slice(1)]));
});
