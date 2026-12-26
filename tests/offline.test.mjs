import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {dictionariesCached,dictionaryProbe} from './offline-dictionaries-fixture.mjs';
import {guideAssets,guideCardIndex,guidePreview} from '../deploy/guide-assets.mjs';
import credits from '../src/guidePhotos.json' with {type:'json'};
import {themePhotos} from '../src/guideCovers.ts';

const code=readFileSync('deploy/offline-worker.js','utf8');
const origin='https://preview.example',root='/china-atlas/',photo=root+'hill.jpg';
const gallery=root+'_expo/static/js/web/GuideGallery-1234.js';
const guidePhoto=root+'assets/assets/guides/beijing-07.1234.jpg';
const fallback=root+'offline-photo.svg',help=root+'support/zh/';
const art=()=>new Response('JPEG',{headers:{'Content-Type':'image/jpeg'}});
const error=()=>new Response(null,{status:503});

const dictionaries=['zh-1234.js','venueZh-4567.js'].map(file=>root+'_expo/static/js/web/'+file);
function device(...responses){
  const bilingual=responses[0]==='bilingual';
  if(bilingual)responses.shift();
  const core=new Map([[root,'MAP'],[fallback,'ART'],[help,'HELP']]);
  const media=new Map(),handlers={},installed=[],previous=new Map();
  let calls=0;
  const cache=store=>({
    addAll:async requests=>{
      for(const request of requests){
        const path=typeof request==='string'?request:request.url;
        installed.push(path);
        if(dictionaries.includes(path))store.set(path,'CACHED');
      }
    },
    keys:async()=>[...store.keys()].map(path=>({url:origin+path})),
    match:async path=>store.get(path),
    put:async (path,response)=>{store.set(path,response)}
  });
  const self={location:{origin},skipWaiting:async()=>{},addEventListener:(name,fn)=>{handlers[name]=fn}};
  runInNewContext(code,{
    self,atlas:{root,version:'test',prefix:'atlas-',placeGuides:['jiuzhaigou'],languages:bilingual?dictionaries:[],core:[help,fallback],optional:[gallery],photos:[photo,guidePhoto]},
    Request:class{constructor(url){this.url=url}},
    caches:{keys:async()=>[...previous.keys(),'atlas-test','atlas-photos'],
      open:async name=>cache(previous.get(name)??(name==='atlas-photos'?media:core))},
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
  async function install(){
    let work;
    handlers.install({waitUntil:task=>{work=task}});
    await work;
    return installed;
  }
  return {read,media,core,report,install,installed,previous,calls:()=>calls};
}

test('only known public place guides link to their offline app entry, in either language',async()=>{
  for(const zh of [false,true]){
    const url=root+'guides/place/jiuzhaigou/'+(zh?'zh/':'')+'?campaign=PRIVATE';
    const html=await (await device().read(url,'navigate')).text();
    assert.ok(html.includes('href="'+root+'place/jiuzhaigou/"'));
    assert.ok(html.includes(zh?'离线时可在应用中查看这个景点。':'Open this place in the app to read it offline.'));
    assert.doesNotMatch(html,/PRIVATE|<script|MAP/);
    const unknown=await (await device().read(url.replace('jiuzhaigou','unknown'),'navigate')).text();
    assert.ok(!unknown.includes('place/unknown'));
  }
});

test('public guides explain an offline or temporary failure in the URL language, without navigating home',async()=>{
  for(const path of ['guides/','guides/city/beijing/','guides/route/classic-china/','guides/journey/yn/']){
    for(const zh of [false,true]){
      const url=root+path+(zh?'zh/':'')+'index.html?campaign=PRIVATE';
      const d=device(error(),new Response('Online guide'),new Response('Missing',{status:404}));
      for(const response of [await d.read(url,'navigate'),await device().read(url,'navigate')]){
        assert.equal(response.headers.get('cache-control'),'no-store');
        const html=await response.text();
        assert.ok(html.includes(zh?'请联网后再打开这篇攻略。':'Connect to the internet to open this guide.'));
        assert.ok(html.includes('lang="'+(zh?'zh-CN':'en')+'"'));
        assert.ok(html.includes('href="'+root+'help.css"'));
        assert.ok(html.includes('href="'+root+'"'));
        assert.match(html,/<a href="">(Try again|重试)<\/a>/);
        assert.doesNotMatch(html,/PRIVATE|<script|MAP/);
      }
      assert.equal(await (await d.read(url,'navigate')).text(),'Online guide');
      assert.equal((await d.read(url,'navigate')).status,404);
      assert.equal(d.core.has(url),false);
    }
  }
});

test('Pages leaves all gallery assets and their index out of first-load files',()=>{
  const entries=['index-abcd.js','__common-1234.js','CityPage-4567.js','GuideGallery-1234.js','ignore.map'];
  const shellPhoto={path:root+'assets/assets/beijing.abc.jpg'};
  const photos=readdirSync('assets/guides').map(name=>({path:root+'assets/assets/guides/'+name.replace('.jpg','.1234.jpg')}));
  assert.equal(photos.length,Object.keys(credits).length);
  const out=guideAssets(root,entries,[shellPhoto,...photos]);
  assert.deepEqual(out.core,entries.slice(0,3).map(name=>root+'_expo/static/js/web/'+name));
  assert.deepEqual(out.optional,[gallery]);
  assert.deepEqual(out.shellPhotos,[shellPhoto]);
  assert.throws(()=>guideAssets(root,entries.slice(0,3),photos),/separate/);
  assert.throws(()=>guideAssets(root,entries,photos.slice(1)),/Missing/);
});

test('web card previews reuse the reviewed city and sight leads without downloading full images',async()=>{
  const paths=Object.keys(credits).map(id=>({path:root+'assets/assets/guides/'+id+'.1234.jpg'}));
  const index=guideCardIndex(root,paths);
  assert.equal(Object.keys(index).filter(k=>k.startsWith('city/')).length,41);
  assert.equal(Object.keys(index).filter(k=>k.startsWith('place/')).length,126);
  assert.equal(Object.keys(index).filter(k=>k.startsWith('theme/')).length,9);
  for(const [theme,id] of Object.entries(themePhotos)){
    const {captionEn,captionZh,focus}=credits[id];
    assert.deepEqual(index['theme/'+theme],{source:root+'assets/guide-cards/'+id+'.1234.jpg',captionEn,captionZh,focus},theme);
  }
  const seen=new Set();
  for(const [id,p] of Object.entries(credits)){
    for(const key of ['city/'+p.city,...(p.sightId?['place/'+p.sightId]:[])]){
      if(seen.has(key))continue;
      seen.add(key);
      if(['temple-heaven','wall','wulingyuan','nanjing-road','army','chen-clan'].includes(key.slice(6))){
        assert.equal(index[key],undefined);
      }else{
        assert.deepEqual(index[key],{source:root+'assets/guide-cards/'+id+'.1234.jpg',
          captionEn:p.captionEn,captionZh:p.captionZh,focus:p.focus},id);
      }
    }
  }
  assert.equal(index['place/hh-museum'],undefined);
  assert.equal(index['place/great-wall'],undefined);
  assert.equal(index['city/chengdu'],index['place/panda-base']);
  const original=readFileSync('assets/guides/chengdu-90.jpg');
  const preview=await guidePreview(original);
  assert.equal(preview.readUInt16BE(0),0xffd8);
  assert.ok(preview.length<original.length);
  assert.deepEqual(readFileSync('assets/guides/chengdu-90.jpg'),original);
});

test('card index and previews are optional, cached on sight and reuse full offline photos',async()=>{
  const card=root+'assets/guide-cards/beijing-07.1234.jpg',index=root+'guide-cards.json';
  const d=device(Response.json({}),art());
  assert.ok(!(await d.install()).some(path=>path.endsWith(index)||path.endsWith(card)));
  assert.deepEqual(await (await d.read(index)).json(),{});
  assert.deepEqual(await (await d.read(index)).json(),{});
  assert.equal(await (await d.read(card)).text(),'JPEG');
  assert.equal(await (await d.read(card)).text(),'JPEG');
  assert.equal(d.calls(),2);
  assert.ok(!d.media.has(guidePhoto));
  assert.equal(await d.read(root+'assets/guide-cards/unreviewed.1234.jpg'),undefined);
  const offline=device();
  offline.media.set(guidePhoto,art());
  assert.equal(await (await offline.read(card)).text(),'JPEG');
  assert.equal(offline.calls(),0);
});

test('the gallery is excluded from installation and repair, then cached on demand for offline use',async()=>{
  const d=device(new Response('<html>missing</html>'),new Response('gallery',{headers:{'Content-Type':'text/javascript'}}));
  assert.deepEqual(await d.install(),[root,help,fallback]);
  assert.equal((await d.report('atlas:repair')).total,3);
  assert.equal(d.calls(),0);
  assert.equal(await d.read(gallery+'?private'),undefined);
  await d.read(gallery);
  assert.ok(!d.core.has(gallery));
  assert.equal(await (await d.read(gallery)).text(),'gallery');
  assert.equal(await (await d.read(gallery)).text(),'gallery');
  assert.equal(d.calls(),2);
  assert.equal(d.media.size,0);
});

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

test('an unseen gallery photo can be retried without attributing placeholder art to the photographer',async()=>{
  const d=device(error(),error(),art());
  assert.equal((await d.read(guidePhoto)).type,'error');
  assert.ok(!d.media.has(guidePhoto));
  assert.equal(await (await d.read(guidePhoto)).text(),'JPEG');
  assert.equal(await (await d.read(guidePhoto)).text(),'JPEG');
  assert.equal(d.calls(),3);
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

test('the English request check rejects an early worker download even without a cache hit',async()=>{
  const d=device('bilingual'),probe=dictionaryProbe(dictionaries);
  for(const path of await d.install())probe.record(path);
  probe.checkEnglish([false,false]);
  assert.throws(()=>probe.checkEnglish([false,true]),/already be cached/);
  // Deliberately ask the worker for Chinese before the appinstalled event.
  const prior=d.installed.length;
  await d.report('atlas:languages');
  const [first,second]=d.installed.slice(prior);
  probe.record(first);
  assert.throws(()=>probe.checkEnglish([false,false]),/Ordinary English visits/);
  probe.record(first);
  assert.throws(()=>probe.checkInstalled(),/An installed app/);
  probe.record(second);
  probe.checkInstalled();
});

test('the dictionary wait returns booleans and retries empty and partial cache reads',async()=>{
  const cached=new Set(),probe={paths:dictionaries};
  let reads=0;
  const poll=runInNewContext('('+dictionariesCached.toString()+')',{
    caches:{async match(path){reads++;return cached.has(path)?new Response('Chinese'):undefined}},
  });
  for(const path of dictionaries){
    assert.equal(poll(probe),false);
    assert.equal(poll(probe),false); // No overlapping reads while the batch is pending.
    await new Promise(setImmediate);
    cached.add(path);
  }
  assert.equal(poll(probe),false);
  await new Promise(setImmediate);
  assert.equal(poll(probe),true);
  assert.equal(reads,6);
});

test('guest install defers both dictionaries until install or explicit offline access',async()=>{
  for(const message of ['atlas:languages','atlas:check']){
    const d=device('bilingual');
    assert.deepEqual(await d.install(),[root,help,fallback]);
    await d.report(message,'https://another.example'+root);
    assert.equal(d.installed.length,3);
    await d.report(message);
    assert.deepEqual(d.installed,[root,help,fallback,...dictionaries]);
    for(const path of dictionaries)assert.equal(await d.read(path),'CACHED');
    assert.equal((await d.report('atlas:check')).missing,0);
    assert.equal(d.installed.length,5);
    assert.equal(d.calls(),0);
  }
});

test('a requested Chinese script is cached only after a real JavaScript response',async()=>{
  const d=device('bilingual',error(),new Response('Chinese',{headers:{'Content-Type':'text/javascript'}}));
  assert.equal((await d.read(dictionaries[0])).status,503);
  assert.ok(!d.core.has(dictionaries[0]));
  assert.equal(await (await d.read(dictionaries[0])).text(),'Chinese');
  assert.equal(await (await d.read(dictionaries[0])).text(),'Chinese');
  assert.equal(d.calls(),2);
});

test('an update keeps Chinese offline only when the previous shell had it in this scope',async()=>{
  for(const name of ['atlas-previous','other-site-previous']){
    const d=device('bilingual');
    d.previous.set(name,new Map([[root+'_expo/static/js/web/zh-abcd.js','OLD']]));
    await d.install();
    for(const path of dictionaries)assert.equal(d.core.has(path),name==='atlas-previous');
  }
});
