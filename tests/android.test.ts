import assert from 'node:assert/strict';
import {test} from 'node:test';
import {handleBack} from '../src/backOrder';
import {openAndroidLink} from '../src/androidIntents';
import {directions} from '../src/services';
import {amap} from '../src/visit';
import {readFileSync} from 'node:fs';

test('Back consumes one native window, then item, day, planner step, page and finally the OS',()=>{
  const trace:string[]=[];
  const record=(name:string)=>()=>{trace.push(name)};
  // An editor and its picker each have their own modal dispatcher.
  const page=record('page'),planner=record('question');
  for(const sheet of ['picker','editor'])assert.ok(handleBack({sheet:record(sheet),planner,page}));
  assert.ok(handleBack({detail:record('item'),sheet:record('day'),page}));
  assert.ok(handleBack({sheet:record('day'),page}));
  assert.ok(handleBack({planner,page}));
  assert.ok(handleBack({page}));
  assert.equal(handleBack({}),false);
  assert.deepEqual(trace,['picker','editor','item','day','question','page']);
  assert.match(readFileSync('src/DayPage.tsx','utf8'),/onBackDetail=\{expanded\?\(\)=>expand\(undefined\)/);
  assert.match(readFileSync('src/ui.tsx','utf8'),/onRequestClose=.*handleBack/);
  assert.match(readFileSync('App.tsx','utf8'),/planner:plannerNav.current\?\.back/);
});

test('Android hands tel to the dialer and retains a chosen origin only for the selected routing service',async()=>{
  const opened:string[]=[];
  const links={openURL:async (value:string)=>{opened.push(value)},canOpenURL:async()=>true};
  await openAndroidLink('tel:120',links);
  const route=directions('北京南站 & 东门','transit','Hotel A');
  await openAndroidLink(route,links);
  assert.deepEqual(opened,['tel:120',route]);
  await openAndroidLink(route,{...links,canOpenURL:async()=>false});
  assert.equal(opened.at(-1),'geo:0,0?q='+encodeURIComponent('北京南站 & 东门'));
});

test('a phone without Google, geo or Amap handlers can fall back to the browser without a starting address',async()=>{
  const calls:string[]=[];
  const links={canOpenURL:async()=>{throw Error()},openURL:async(url:string)=>{
    calls.push(url);if(!url.startsWith('https:'))throw Error('no handler');
  }};
  const target='茶馆 #1';
  await openAndroidLink(directions(target,'walking','Private origin'),links);
  assert.deepEqual(calls.map(v=>v.split(':')[0]),['geo','androidamap','https']);
  assert.equal(calls.at(-1),amap(target));
  assert.doesNotMatch(calls.join(''),/Private|google/);
  calls.length=0;
  await openAndroidLink('geo:0,0?q='+encodeURIComponent(target),links);
  assert.equal(calls.at(-1),amap(target));
  await assert.rejects(openAndroidLink(amap(target),{...links,openURL:async()=>{throw Error('missing browser')}}));
});
