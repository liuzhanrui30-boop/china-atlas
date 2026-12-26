import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {setImmediate} from 'node:timers/promises';
import {installOrder} from '../deploy/shell-order.mjs';

const root='/atlas/',origin='https://example.org',dir=root+'_expo/static/js/web/';
const script=name=>dir+name+'-0123456789abcdef.js';
const common=script('__common'),app=script('App'),entry=script('index'),plan=script('__plan');
const terrain=root+'assets/terrain.0123456789abcdef.jpg';
const core=installOrder([root+'trips/',root+'atlas.png',terrain,script('mapDetail'),entry,script('__later'),
  script('CityPage'),script('__city'),app,common,plan,root+'offline-register.js']);
const source=readFileSync('deploy/offline-worker.js','utf8');
function installation({prior=false,fail,stale=false,pause=false}={}){
  const handlers={},batches=[],removed=[],events=[],timers=new Map();
  let body='',wake;
  const self={location:{origin},addEventListener:(name,fn)=>handlers[name]=fn,
    skipWaiting:async()=>{events.push('ready')}};
  function busy(active,url=origin+root){
    handlers.message({source:{url},data:{type:'atlas:foreground',active}});
  }
  const cache={
    async keys(){return []},
    async match(){return new Response(body)},
    async addAll(requests){
      batches.push(requests);
      if(pause&&batches.length===1){
        busy(true);
        wake=()=>busy(false);
      }
      for(const request of requests){
        const path=request.url;
        if(path===fail)throw Error('network error');
        if(path===root)body=stale||request.cache==='default'?'old':common+' '+entry;
        events.push(path);
      }
    },
  };
  runInNewContext(source,{
    self,atlas:{root,prefix:'atlas-',version:'new',core,photos:[],optional:[],languages:[]},
    caches:{keys:async()=>prior?['atlas-old','atlas-photos']:[],open:async()=>cache,delete:async name=>removed.push(name)},
    Request:class{constructor(url,options){Object.assign(this,{url},options)}},Response,URL,
    setTimeout(fn,ms){timers.set(fn,ms);return fn},clearTimeout:fn=>timers.delete(fn),
  });
  let work;
  handlers.install({waitUntil:p=>work=p});
  return {work,busy,events,batches,removed,wake:()=>wake(),timers};
}

test('install starts with shared code alone, pairs the next downloads and leaves large map assets last',async()=>{
  const d=installation({prior:true});
  await d.work;
  assert.deepEqual(d.batches.map(b=>Array.from(b,r=>r.url)).slice(0,3),
    [[common],[app,plan],[script('__city'),script('CityPage')]]);
  assert.ok(d.batches.every(b=>b.length<=2));
  assert.deepEqual([...d.events.slice(0,-1)].sort(),[...core,root].sort());
  assert.deepEqual(d.events.slice(-4),[script('__later'),script('mapDetail'),terrain,'ready']);
  for(const req of d.batches.flat()){
    assert.equal(req.priority,'low');
    assert.equal(req.cache,req.url.includes('0123456789abcdef')?'force-cache':'reload');
  }
  assert.deepEqual(d.removed,[]);
});

test('a page can pause the next batch and a closed page cannot strand the shell',async()=>{
  for(const leave of [true,false]){
    const d=installation({prior:true,pause:true});
    await setImmediate();
    assert.deepEqual(d.events,[common]);
    d.busy(false,'https://other.example/atlas/');
    d.busy(false,origin+'/outside/');
    await setImmediate();
    assert.deepEqual(d.events,[common]);
    if(leave){
      const [[resume,ms]]=d.timers;
      assert.ok(ms>0&&ms<=5000);
      resume();
    }else d.wake();
    await d.work;
    assert.equal(d.events.at(-1),'ready');
    assert.equal(d.timers.size,0);
  }
});

test('failed first or last downloads and mixed releases never replace the active shell',async()=>{
  for(const fail of [common,plan,terrain]){
    const d=installation({fail,prior:true});
    await assert.rejects(d.work,/network error/);
    assert.ok(!d.events.includes('ready'));
    assert.deepEqual(d.removed,['atlas-new']);
  }
  const old=installation({stale:true});
  await assert.rejects(old.work,/different release/);
  assert.deepEqual(old.removed,['atlas-new']);
  assert.ok(!old.events.includes('ready'));
  const fresh=installation();
  await fresh.work;
  assert.equal(fresh.batches.flat().find(req=>req.url===root+'atlas.png').cache,'default');
  assert.deepEqual(fresh.batches.flat().filter(r=>r.url===root).map(r=>r.cache),['default','reload']);
  assert.equal(fresh.events.at(-1),'ready');
});

test('a direct page waits for the real screen and a quiet window before starting the only installer',async()=>{
  const currentScript={src:origin+root+'offline-register.js'};
  const events=[],timers=new Map(),signals=[];
  let mounted=false,placeholder=true,changed;
  const document={currentScript,documentElement:{lang:'en'},getElementById:()=>({}),
    querySelector:s=>s==='[data-testid="atlas-ready"]'?mounted:placeholder};
  const registration={installing:{postMessage:data=>signals.push(data.active)}};
  const serviceWorker={register:async url=>{events.push(url.pathname);return registration},
    ready:Promise.resolve(registration),addEventListener(){}};
  const window={addEventListener(){}};
  runInNewContext(readFileSync('deploy/offline-register.js','utf8'),{
    window,document,navigator:{serviceWorker},URL,matchMedia:()=>({matches:false}),
    MutationObserver:class{constructor(fn){changed=fn}observe(){}disconnect(){}},
    setTimeout(fn,ms){timers.set(fn,ms);return fn},clearTimeout:fn=>timers.delete(fn),
  });
  await setImmediate();
  assert.equal(timers.size,0);
  mounted=true;changed();
  assert.equal(timers.size,0,'the lazy screen still has a placeholder');
  placeholder=false;changed();
  assert.equal(timers.size,1);
  window.atlasLoading(true);
  assert.equal(timers.size,0);
  window.atlasLoading(false);
  const [[settled,ms]]=timers;
  assert.ok(ms>=500);
  assert.deepEqual(events,[]);
  settled();
  await setImmediate();
  assert.deepEqual(events,[root+'offline-worker.js']);
  for(const active of [true,true,false,false])window.atlasLoading(active);
  assert.deepEqual(signals,[true,false]);
});
