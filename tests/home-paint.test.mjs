import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate} from 'node:timers/promises';
import {afterHomePaint,chunk} from '../src/chunks.ts';
import {webInsets} from '../src/webInsets.ts';

function home(){
  const log=[],frames=[],idle=[],timers=new Map(),window=new EventTarget();
  const covers=[new EventTarget(),new EventTarget()];
  let change,live=false;
  const overview={querySelectorAll:()=>covers,querySelector:()=>({querySelector:()=>({dataset:{}})}),addEventListener(){}};
  const nodes={root:{querySelector:()=>live},boot:{isConnected:true},overview,
    'first-page':{remove:()=>log.push('retire')},'boot-help':{},'boot-retry':{},'boot-status':{}};
  const document={getElementById:key=>nodes[key],currentScript:{src:'https://example.org/atlas/offline-register.js'},
    querySelector:s=>s==='[data-testid="atlas-ready"]'&&live,documentElement:{lang:'en'}};
  const runtime={window,document,URL,localStorage:{getItem:()=>null},innerWidth:390,
    clearTimeout:id=>timers.delete(id),setTimeout:(fn,ms)=>{timers.set(fn,ms);return fn},
    requestAnimationFrame:fn=>frames.push(fn),matchMedia:()=>({matches:false}),
    navigator:{serviceWorker:{register:async()=>{log.push('register');return {}},ready:Promise.resolve({})}},
    MutationObserver:class{constructor(fn){change=fn}observe(){}disconnect(){}}};
  window.requestIdleCallback=fn=>idle.push(fn);
  const html=readFileSync('deploy/startup.html','utf8');
  runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1],runtime);
  runInNewContext(readFileSync('deploy/offline-register.js','utf8'),runtime);
  const mount=()=>{live=true;change()};
  return {log,window,covers,frames,idle,mount,timers};
}

test('covers, live map, paint, idle and a quiet window all precede automatic offline registration',async()=>{
  for(const late of [false,true]){
    const {log,window,covers,frames,idle,mount,timers}=home();
    const release=()=>covers.forEach((img,i)=>img.dispatchEvent(new Event(i?'error':'load')));
    window.atlasHomePaint.then(()=>log.push('paint'));
    if(!late)release();
    await setImmediate();
    assert.deepEqual(log,[]);
    assert.equal(frames.length,0);
    mount();
    frames.shift()();
    await setImmediate();
    assert.deepEqual(log,['retire']);
    assert.equal(idle.length,0);
    frames.shift()();
    assert.equal(idle.length,1);
    assert.deepEqual(log,['retire']);
    idle.shift()();
    await setImmediate();
    assert.deepEqual(log,['retire','paint']);
    if(late){
      assert.ok(![...timers.values()].includes(800));
      release();
      await setImmediate();
    }
    const [[quiet,ms]]=timers;
    assert.equal(ms,800);
    quiet();
    await setImmediate();
    assert.deepEqual(log,['retire','paint','register']);
  }
});

test('user navigation can start as soon as the covers settle, without waiting for idle work',async()=>{
  const paint=Promise.withResolvers(),photos=Promise.withResolvers(),events=[];
  globalThis.atlasHomePaint=paint.promise;
  globalThis.atlasPhotos=photos.promise;
  globalThis.atlasShared=async group=>events.push(group);
  try{
    const idle=afterHomePaint().then(()=>events.push('background'));
    const requested=chunk(async()=>events.push('app'),'start');
    await setImmediate();
    assert.deepEqual(events,[]);
    photos.resolve();
    await requested;
    assert.deepEqual(events,['start','app']);
    paint.resolve();
    await idle;
    assert.deepEqual(events,['start','app','background']);
  }finally{
    delete globalThis.atlasHomePaint;
    delete globalThis.atlasPhotos;
    delete globalThis.atlasShared;
  }
});

test('first layout uses measured web insets once, without doubling the horizontal padding',()=>{
  assert.equal(webInsets(),undefined);
  let top='',bottom='',width=390,height=844,left=0,right=0;
  const root={getBoundingClientRect:()=>({width,height,left:0,top:0})};
  globalThis.document={getElementById:id=>id==='root'?root:null};
  globalThis.getComputedStyle=el=>{
    assert.equal(el,root);
    return {getPropertyValue:key=>({'--atlas-top':top,'--atlas-bottom':bottom})[key],
      paddingLeft:left+'px',paddingRight:right+'px'};
  };
  try{
    assert.equal(webInsets(),undefined);
    top='47px';bottom='34px';
    assert.deepEqual(webInsets(),{frame:{x:0,y:0,width,height},insets:{left:0,right:0,top:47,bottom:34}});
    width=844;height=390;left=right=47;top='0px';bottom='21px';
    assert.deepEqual(webInsets(),{frame:{x:47,y:0,width:750,height},insets:{left:0,right:0,top:0,bottom:21}});
    height=0;
    assert.equal(webInsets(),undefined);
  }finally{
    delete globalThis.document;
    delete globalThis.getComputedStyle;
  }
});
