import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const code=readFileSync('deploy/offline-worker.js','utf8');
const origin='https://preview.example',root='/china-atlas/',photo=root+'hill.jpg';
const fallback=root+'offline-photo.svg',help=root+'support/zh/';
const art=()=>new Response('JPEG',{headers:{'Content-Type':'image/jpeg'}});
const error=()=>new Response(null,{status:503});

function device(...responses){
  const core=new Map([[root,'MAP'],[fallback,'ART'],[help,'HELP']]);
  const media=new Map(),handlers={};
  let calls=0;
  const cache=store=>({
    keys:async()=>[...store.keys()].map(path=>({url:origin+path})),
    match:async path=>store.get(path),
    put:async (path,response)=>{store.set(path,response)}
  });
  const self={location:{origin},addEventListener:(name,fn)=>{handlers[name]=fn}};
  runInNewContext(code,{
    self,atlas:{root,version:'test',prefix:'atlas-',core:[help,fallback],photos:[photo]},
    caches:{open:async name=>cache(name==='atlas-photos'?media:core)},
    Response,URL,AbortController,clearTimeout,setTimeout:(fn,ms)=>ms===12000?setTimeout(fn,ms):ms===2500?setTimeout(fn,5):fn(),
    fetch:async(_,opts)=>{const reply=responses[calls++];if(!reply)throw Error('offline');return typeof reply==='function'?reply(opts):reply}
  });
  const read=async(path,mode='cors',method='GET')=>{
    const request={url:origin+path,mode,method,headers:new Headers()};
    let out;
    const wait=[];
    handlers.fetch({request,respondWith:r=>{out=r},waitUntil:r=>wait.push(r)});
    const value=await out;
    await Promise.all(wait);
    return value;
  };
  const report=async(type,url=origin+root+'trips/')=>{
    let result,work;
    handlers.message({source:{url},data:{type,path:'/api/sync'},ports:[{postMessage:data=>result=data}],waitUntil:p=>work=p});
    await work;
    return result;
  };
  return {read,media,core,report,calls:()=>calls};
}

test('a repair only requests missing guide assets for pages in scope, refuses mismatched releases',async()=>{
  const d=device(new Response('help content'),new Response('<html>other version</html>'));
  d.core.delete(help);
  assert.equal(await d.report('atlas:repair','https://example.net'+root),undefined);
  assert.equal(await d.report('atlas:repair',origin+'/other/'),undefined);
  assert.equal(await d.report('any:repair'),undefined);
  assert.equal((await d.report('atlas:check')).missing,1);
  assert.equal(d.calls(),0);
  assert.equal((await d.report('atlas:repair')).missing,0);
  assert.equal(await d.core.get(help).text(),'help content');
  assert.equal(d.calls(),1);
  assert.equal((await d.report('atlas:repair')).missing,0);
  assert.equal(d.calls(),1);
  d.core.delete(root);
  assert.equal((await d.report('atlas:repair')).missing,1);
  assert.equal(d.core.has(root),false);
  assert.equal(d.media.size,0);
  assert.equal(d.calls(),2);
});

test('offline shell can open the matching help page or map during a transient outage, without masking 404',async()=>{
  const d=device(error(),error(),new Response('missing',{status:404}));
  assert.equal(await d.read(root+'trips/','navigate'),'MAP');
  assert.equal(await d.read(help+'index.html','navigate'),'HELP');
  assert.equal((await d.read(root+'bad/','navigate')).status,404);
  assert.equal(await d.read(help,'navigate'),'HELP');
});

test('only interrupt a stalled navigation if the public shell exists',async()=>{
  let aborted=false;
  const d=device(({signal})=>new Promise((_,reject)=>{
    signal.addEventListener('abort',()=>{aborted=true;reject(new Error('Stalled'))});
  }),opts=>{
    assert.equal(opts?.signal,undefined);
    return new Response('Fresh');
  });
  assert.equal(await d.read(root+'trips/','navigate'),'MAP');
  assert.ok(aborted);
  d.core.clear();
  assert.equal(await (await d.read(root+'trips/','navigate')).text(),'Fresh');
});

test('an image is retried at most once, then cached only after real recovery',async()=>{
  const d=device(error(),art());
  assert.equal(await (await d.read(photo)).text(),'JPEG');
  assert.equal(await (await d.read(photo)).text(),'JPEG');
  assert.equal(d.calls(),2);
  assert.ok(d.media.has(photo));
});

test('concurrent map and guide views share a photo retry and have separately readable responses',async()=>{
  const d=device(error(),art());
  const reads=await Promise.all([d.read(photo),d.read(photo),d.read(photo)]);
  assert.deepEqual(await Promise.all(reads.map(r=>r.text())),['JPEG','JPEG','JPEG']);
  assert.equal(d.calls(),2);
  const weak=device(error(),error(),art());
  assert.deepEqual(await Promise.all([weak.read(photo),weak.read(photo)]),['ART','ART']);
  assert.equal(weak.media.size,0);
  assert.equal(await (await weak.read(photo)).text(),'JPEG');
  assert.equal(weak.calls(),3);
});

test('a repeated upstream outage returns artwork without overwriting a later successful response',async()=>{
  const d=device(error(),error(),art());
  assert.equal(await d.read(photo),'ART');
  assert.equal(d.calls(),2);
  assert.equal(d.media.size,0);
  assert.equal(await (await d.read(photo)).text(),'JPEG');
});

test('respect backoff and never intercept forms, explicit downloads or any API writes',async()=>{
  const d=device(new Response(null,{status:503,headers:{'Retry-After':'30'}}));
  assert.equal(await d.read(photo),'ART');
  assert.equal(await d.read(photo+'?offline=1'),undefined);
  assert.equal(await d.read(root+'api/language','cors','POST'),undefined);
  assert.equal(await d.read(root+'api/plan/status'),undefined);
  assert.equal(await d.read(help,'navigate','POST'),undefined);
  assert.equal(d.calls(),1);
});
