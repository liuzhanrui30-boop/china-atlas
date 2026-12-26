import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {registrations,partition,sharedLoader} from '../deploy/web-chunks.mjs';
import {lineQueue,rate} from './shared-line.mjs';
import {firstStepLimits,stepMedian} from './home-speed-browser.mjs';
import {chunk} from '../src/chunks.ts';

test('each Metro factory occurs once and every synchronous dependency stays with its callers',()=>{
  const code=(id,deps,body='')=>'__d(function(g,r,i,a,m,e,d){'+body+'},'+id+','+JSON.stringify(deps)+');';
  const rows=[code(1,[2]),code(2,[]),code(3,[1,5]),code(4,[5,2]),code(5,[]),code(6,[4])];
  const [app]=registrations('App',code(7,{0:1,1:3,2:4,3:6,4:2,paths:{4:'city.js'}},
    'r(d[0]);r(d[4])(d[1],d.paths);r(d[4])(d[2],d.paths,"./City");r(d[4])(d[3],d.paths);'));
  assert.deepEqual(app.imports,[1,2]);
  const common=registrations('common',rows.join('\n'));
  const groups=partition(common,{start:[app],plan:[common[2]],city:[common[3]]});
  assert.deepEqual(groups,{start:[rows[0],rows[1],rows[4]],plan:[rows[2]],city:[rows[3]],later:[rows[5]]});
  assert.deepEqual(Object.values(groups).flat().sort(),rows.sort());
  const both=registrations('both',code(8,{0:1,1:2,paths:{}},'r(d[1])(d[0],d.paths);r(d[0]);'));
  assert.deepEqual(both[0].imports,[1,2]);
  assert.throws(()=>registrations('unknown','doSomething();'),/Unexpected Metro/);
  assert.throws(()=>registrations('cut',rows[0].slice(0,-5)),/Unexpected Metro/);
  assert.throws(()=>partition(common.concat(common),{}),/Duplicate/);
});

test('direct openings share one script request per group, with retries after a failed download',async()=>{
  const files={start:'start.js',city:'city.js',plan:'plan.js',later:'later.js'};
  const loader=sharedLoader('/atlas/',files).slice(8,-9);
  for(const route of ['','plan/','city/beijing/','trips/']){
    const window={},seen=[],scripts=[];
    const document={createElement:()=>({remove(){}}),head:{append:script=>{
      seen.push(script.src.split('/').at(-1));scripts.push(script);
    }}};
    runInNewContext(loader,{window,location:{pathname:'/atlas/'+route},document});
    const direct=route.startsWith('city')?'city':route==='plan/'?'plan':undefined;
    assert.deepEqual(seen,direct?['start.js',files[direct]]:[]);
    const a=window.atlasShared('start'),b=window.atlasShared(direct??'start');
    scripts.forEach(s=>s.onload());
    await Promise.all([a,b]);
    assert.deepEqual(seen,direct?['start.js',files[direct]]:['start.js']);
    const all=window.atlasShared('all');
    assert.deepEqual([...seen].sort(),Object.values(files).sort());
    scripts.forEach(s=>s.src.endsWith('later.js')?s.onerror():s.onload());
    await assert.rejects(all,/offline/);
    const retry=window.atlasShared('all');
    assert.equal(seen.length,5);
    assert.equal(seen[4],'later.js');
    scripts[4].onload();
    await retry;
  }
});

test('screen activity spans both the shared and screen loads and always ends on error',async()=>{
  const trace=[];
  globalThis.atlasLoading=active=>trace.push(active);
  globalThis.atlasShared=async group=>trace.push(group);
  try{
    await chunk(async()=>trace.push('App'),'start');
    await assert.rejects(chunk(async()=>{throw Error('connection')},'plan'),/connection/);
    globalThis.atlasShared=async()=>{throw Error('offline')};
    await assert.rejects(chunk(async()=>trace.push('should not run'),'city'),/offline/);
    assert.deepEqual(trace,[true,'start','App',false,true,'plan',false,true,false]);
  }finally{
    delete globalThis.atlasLoading;
    delete globalThis.atlasShared;
  }
});

test('a worker and a document share one byte budget, including latency and coarse timer ticks',()=>{
  const line=lineQueue(),totals=[0,0],headers=[];
  for(const i of [0,1])line.enqueue({writeHead:()=>headers.push(i),write:buf=>totals[i]+=buf.length,end(){}},
    'file'+i,Buffer.alloc(20000),{},1000);
  line.tick(1149);
  assert.deepEqual(headers,[]);
  line.tick(1150);
  assert.deepEqual(headers,[0,1]);
  for(const t of [1166,1182,1200,1250]){
    line.tick(t);
    assert.equal(totals[0]+totals[1],rate*(t-1150)/1000);
    assert.ok(Math.abs(totals[0]-totals[1])<=512);
  }
  line.tick(1350);
  assert.equal(line.log.length,2);
  assert.deepEqual(totals,[20000,20000]);
  line.enqueue({writeHead(){},write:b=>totals[0]+=b.length,end(){}},'late',Buffer.alloc(1000),{},9999);
  line.tick(10150);
  assert.equal(totals[0],20200,'no throughput credit from idle time');
});

test('worker-enabled navigation has independent three-run medians, cache reuse and offline completion',()=>{
  assert.deepEqual(firstStepLimits,{tap:1500,plan:5000,city:5000});
  const samples=[{ms:1800,offline:22000},{ms:1500,offline:23000},{ms:1100,offline:21000}];
  assert.deepEqual(stepMedian(samples),{ms:1500,offline:22000});
  assert.throws(()=>stepMedian(samples.slice(1)));
  assert.throws(()=>stepMedian([{ms:2000},...samples.slice(1)]));
  const code=readFileSync('tests/home-speed-browser.mjs','utf8');
  const branch=code.slice(code.indexOf('async function firstStep('),code.indexOf('async function main('));
  assert.match(branch,/serviceWorkers:'allow'/);
  assert.doesNotMatch(branch,/\.route\(|Network\.emulateNetworkConditions|atlas:repair|atlas:check|setTimeout\(/);
  assert.match(branch,/--host-resolver-rules/);
  assert.match(branch,/dwell\(6000\)/);
  assert.match(branch,/\.controller\?\.state==='activated'/);
  assert.match(branch,/\.keys\(\)/);
});
