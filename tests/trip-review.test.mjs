import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import ts from 'typescript';
import {finishedVisits, firstOpen, reviewGate} from '../src/tripCompletion.ts';
import {regionalDays, defaultRegionPlan} from '../src/regionPlan.ts';
import {useTripReview as inactive} from '../src/tripReview.ts';

const day=86400000, start=Date.UTC(2030,1,1), read=path=>readFileSync(path,'utf8');
function device() {
  const data=new Map();
  return {data,read:key=>data.get(key)??null,write:(key,value)=>data.set(key,value)};
}

test('only completing the last planned visit today qualifies, including a regional trip with a departure buffer',()=>{
  const days=[{date:'a',stops:['1']},{date:'b',stops:['2','3']},{date:'c',stops:[]}];
  assert.ok(finishedVisits(days,'b',['1','2'],['1','2','3']));
  assert.ok(!finishedVisits(days,'a',[],['1']));
  assert.ok(!finishedVisits(days,'b',['1'],['1','2']));
  assert.ok(!finishedVisits(days,'b',['2'],['2','3']));
  assert.ok(!finishedVisits(days,'b',['1','2','3'],['1','2']));
  assert.ok(!finishedVisits(days,'c',['1','2'],['1','2','3']));
  assert.ok(!finishedVisits(days,'b',['1','2','3'],['1','2','3','4']));
  assert.ok(!finishedVisits([],'a',[],['x']));
  const plan={...defaultRegionPlan('gx','2030-05-02'),edges:'both'};
  const regional=regionalDays(plan).map(d=>({date:d.date,stops:d.picks.map(i=>d.date+'/'+i)}));
  const ids=regional.flatMap(d=>d.stops);
  assert.ok(finishedVisits(regional,ids.at(-1).split('/')[0],ids.slice(0,-1),ids));
});

test('the device clock survives restarts and limits concurrent attempts to one in 90 days',async()=>{
  const local=device();
  let now=start,calls=0,probes=0;
  const gate=()=>reviewGate(local,async()=>{probes++;return true},async()=>{calls++},()=>now);
  const ask=gate(),ready=()=>true;
  await ask(ready);
  firstOpen(local,now);
  now+=day-1;
  firstOpen(local,now);
  await ask(ready);
  assert.equal(probes,0);
  now++;
  await Promise.all([ask(ready),ask(ready),gate()(ready)]);
  assert.equal(calls,1);
  now+=90*day-1;
  await gate()(ready);
  assert.equal(calls,1);
  now++;
  await gate()(ready);
  assert.equal(calls,2);
  assert.deepEqual([...local.data.values()],[String(start),String(now)]);
  now=start;
  await ask(ready);
  assert.equal(calls,2);
});

test('no attempt during an error, offline, after navigation or on corrupt or unwritable storage',async()=>{
  const local=device(),now=()=>start+day;
  firstOpen(local,start);
  let calls=0,ready=true;
  const request=async()=>{calls++};
  for (const online of [async()=>false,async()=>{throw Error()},async()=>{ready=false;return true}])
    await reviewGate(local,online,request,now)(()=>ready);
  await reviewGate(local,async()=>true,request,now)(()=>false);
  assert.equal(local.data.size,1);
  const failed=()=>{throw Error()};
  firstOpen({read:failed,write:failed},start);
  for (const store of [{...local,read:failed},{...local,write:failed},{...local,read:()=>''},{...local,read:()=>'-1'}])
    await reviewGate(store,async()=>true,request,now)(()=>true);
  assert.equal(calls,0);
  await reviewGate(local,async()=>true,async()=>{calls++;throw Error('Play')},now)(()=>true);
  await reviewGate(local,async()=>true,request,now)(()=>true);
  assert.equal(calls,1);
  assert.equal(inactive(false)(),undefined);
});

function load(file,dependencies={},fetch) {
  const code=ts.transpileModule(read(file),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const exports={};
  compileFunction(code,['exports','require','fetch'])(exports,key=>dependencies[key],fetch);
  return exports;
}

test('Android rechecks the screen, purchases and foreground after the anonymous network probe',async()=>{
  const local=device(), membership=load('src/membershipActivity.ts'), state={currentState:'active'};
  firstOpen(local,Date.now()-2*day);
  let calls=0,probes=0,respond,cleanup;
  const deps={'./storage':local,'./tripCompletion':{reviewGate},'./membershipActivity':membership,
    './hosting':{config:{cloud:'https://example.org'}},'react-native':{AppState:state},
    '../modules/atlas-play-review':{requestReview:async()=>{calls++}},
    react:{useRef:current=>({current}),useLayoutEffect:fn=>{cleanup=fn()}}};
  const {useTripReview}=load('src/tripReview.android.ts',deps,(url,options)=>{
    assert.equal(url,'https://example.org/api/health');
    assert.equal(options.credentials,'omit');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.equal(options.cache,'no-store');
    assert.equal(options.body,undefined);
    probes++;
    return new Promise(resolve=>{respond=()=>resolve(Response.json({ok:true}))});
  });
  const settle=()=>new Promise(resolve=>setImmediate(resolve));
  useTripReview(true)();
  state.currentState='background';useTripReview(false)();
  assert.equal(probes,0);
  state.currentState='active';
  const onVisit=useTripReview(false);
  onVisit();onVisit(false);respond();await settle();
  onVisit();cleanup();respond();await settle();
  const ask=useTripReview(false);
  ask();const release=membership.holdMembership();
  respond();await settle();
  ask();release();ask();await settle();
  assert.equal(probes,3);
  assert.equal(calls,0);
  assert.equal(local.data.size,1);
});

test('the optional Play bridge has a single, silent entry point and no rating result',async()=>{
  const root='modules/atlas-play-review/';
  assert.match(read(root+'android/build.gradle'),/com\.google\.android\.play:review:2\.0\.2/);
  assert.deepEqual(JSON.parse(read(root+'expo-module.config.json')).platforms,['android']);
  const kotlin=read(root+'android/src/main/java/app/chinaatlas/review/AtlasPlayReviewModule.kt');
  assert.deepEqual([...kotlin.matchAll(/AsyncFunction\("([^"]+)"/g)].map(m=>m[1]),['requestReview']);
  assert.match(kotlin,/com\.android\.vending/);
  assert.match(kotlin,/activity != null && ready\(activity\)/);
  assert.match(kotlin,/task\.isSuccessful && ready\(activity\)/);
  assert.match(kotlin,/manager\.requestReviewFlow\(\)/);
  assert.match(kotlin,/manager\.launchReviewFlow\(activity, task\.result\)/);
  assert.doesNotMatch(kotlin,/sendEvent|Log\.|AlertDialog|Toast|launchReviewFlow\(.*\)\./);
  for (const api of [null,{requestReview(){throw Error()}},{requestReview:async()=>{throw Error()}}]) {
    const bridge=load(root+'index.android.ts',{expo:{requireOptionalNativeModule:()=>api}});
    await assert.doesNotReject(bridge.requestReview());
  }
});
