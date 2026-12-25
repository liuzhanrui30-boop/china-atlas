import {fixtureNow} from './browser-clock.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {host,load} from './ios-host.mjs';
import {finishedVisits} from '../src/tripCompletion.ts';

const day=86400000,first='china-atlas.review-first-open',attempt='china-atlas.review-attempt';
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function app(keys,bridge){
  const {mount,bindings,native}=host();
  const state={currentState:'active',addEventListener(name,fn){
    assert.equal(name,'change');this.change=fn;return {remove:()=>{this.change=undefined}};
  }};
  const membership=load('membershipActivity.ts');
  const api=load('tripReview.ios.ts',{...bindings,
    'react-native':{AppState:state},
    expo:{requireOptionalNativeModule:name=>{assert.equal(name,'AtlasStoreReview');return bridge}},
    'expo-secure-store':{WHEN_UNLOCKED_THIS_DEVICE_ONLY:6,
      getItem:(k,o)=>{assert.equal(o.keychainAccessible,6);return keys.get(k)??null},
      setItem:(k,v,o)=>{assert.equal(o.keychainAccessible,6);keys.set(k,v)}},
    './membershipActivity':membership,
  });
  const frame=mount(load('AppFrame.ios.tsx',{...bindings,'./tripReview.ios':api}).AppFrame);
  frame({});
  return {render:mount(api.useTripReview),membership,state,native};
}

test('iPhone prompts only on a new final visit after day one, then waits 90 days across restarts and sign-outs',async t=>{
  const now=Date.UTC(2031,3,2);
  t.mock.timers.enable({apis:['Date'],now});
  const keys=new Map(),calls=[];
  const bridge={isOnline:async()=>true,requestReview:async(...args)=>{calls.push(args)}};
  const days=[{date:'2031-04-01',stops:['a']},{date:'2031-04-02',stops:['b']},{date:'2031-04-03',stops:[]}];
  const complete=(before,after)=>finishedVisits(days,'2031-04-02',before,after);
  const {render}=app(keys,bridge);
  const visit=render(false);
  assert.equal(keys.get(first),String(now));
  visit(true);await settle();
  assert.equal(calls.length,0);
  t.mock.timers.tick(day);
  for(const event of [complete([],['b']),complete(['a','b'],['a']),complete(['a','b'],['a','b'])]){
    visit(event);await settle();assert.equal(calls.length,0);
  }
  visit(complete(['a'],['a','b']));await settle();
  assert.deepEqual(calls,[[]]);
  assert.equal(keys.get(attempt),String(now+day));
  assert.deepEqual([...keys.keys()],[first,attempt]);
  render.unmount();
  const restored=app(keys,bridge).render(false);
  t.mock.timers.tick(90*day-1);
  restored();await settle();assert.equal(calls.length,1);
  t.mock.timers.tick(1);
  restored();await settle();assert.deepEqual(calls,[[],[]]);
});

test('iPhone suppresses a pending request after undo, navigation, scene changes or recent billing, with no network fallback',async()=>{
  for(const change of ['offline','blocked','undo','navigate','foreground','busy','recent','missing','corrupt','error']){
    const keys=new Map([[first,String(fixtureNow()-2*day)]]),path=Promise.withResolvers();
    let calls=0;
    const {state,render,membership}=app(keys,change==='missing'?null:{
      isOnline:()=>path.promise,requestReview:async()=>{calls++;throw Error('silently declined')},
    });
    if(change==='corrupt')keys.set(first,'bad');
    const visit=render(change==='blocked');
    visit();
    if(change==='undo')visit(false);
    if(change==='navigate')render.unmount();
    if(change==='foreground'){state.change('background');state.change('active')}
    if(change==='busy')membership.holdMembership();
    if(change==='recent')membership.holdMembership()();
    path.resolve(change!=='offline');
    await settle();
    assert.equal(calls,change==='error'?1:0,change);
    assert.equal(keys.has(attempt),change==='error',change);
    if(change==='error'){visit();await settle();assert.equal(calls,1)}
  }
});

test('only StoreKit in the active key window can present a rating, with no custom rating UI or result',()=>{
  const swift=readFileSync('modules/atlas-store-review/apple/AtlasStoreReviewModule.swift','utf8');
  assert.deepEqual([...swift.matchAll(/AsyncFunction\("([^"]+)"/g)].map(m=>m[1]),['isOnline','requestReview']);
  assert.match(swift,/NWPathMonitor\(\)/);
  assert.match(swift,/window.isKeyWindow[\s\S]*presentedViewController == nil[\s\S]*scene.activationState == .foregroundActive/);
  assert.match(swift,/AppStore.requestReview\(in: scene\)/);
  assert.match(swift,/SKStoreReviewController.requestReview\(in: scene\)/);
  assert.doesNotMatch(swift,/sendEvent|UIAlert|URLSession|print\(|UserDefaults/);
  for(const f of ['TripViews.tsx','RegionalJourney.tsx']){
    const source=readFileSync('src/'+f,'utf8');
    assert.match(source,/useTripReview\(/);
    assert.match(source,/finishedVisits\(/);
  }
});
