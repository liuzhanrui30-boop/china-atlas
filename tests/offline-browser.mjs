import {assertWorkerDate,browserClock} from './browser-clock.mjs';
import {helperBuild} from '../src/helperTab.js';
import {dictionariesCached,dictionaryProbe} from './offline-dictionaries-fixture.mjs';
// Offline tests need a real service worker. Serve only the Pages export on loopback.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import {chromium} from 'playwright';
import {createCityTrip} from './plan-fixture.mjs';
import {closeHotelCard} from './day-fixture.mjs';
import {guidePhoto,openCredit} from './guide-gallery-browser.mjs';
import credits from '../src/guidePhotos.json' with {type:'json'};
import {themePhotos} from '../src/guideCovers.ts';
import {createServer} from 'node:http';
import {readFileSync,existsSync,statSync} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import config from '../src/publicConfig.json' with {type:'json'};
import notices from '../src/notices.json' with {type:'json'};
import macao from '../src/cityGuides/macao.json' with {type:'json'};
import taipa from '../src/sightGuides/macao.json' with {type:'json'};
import chengdu from '../src/cityGuides/chengdu.json' with {type:'json'};
import walks from '../src/sightGuides/chengdu.json' with {type:'json'};

const wall=browserClock('2026-12-24T02:14:00Z');
const root=new URL(config.web).pathname+'/',dir=resolve('dist/github-pages');
const types={'.ico':'image/x-icon','.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.json':'application/json',
  '.webmanifest':'application/manifest+json','.webp':'image/webp','.jpg':'image/jpeg','.svg':'image/svg+xml','.png':'image/png','.mp4':'video/mp4'};
const manifest=JSON.parse(readFileSync(resolve(dir,'offline-photos.json'),'utf8'));
const area=id=>manifest.photos.filter(x=>x.stop?.startsWith(id));
assert.equal(new Set(manifest.photos.map(x=>x.stop).filter(Boolean)).size,135);
assert.deepEqual(area('nm').map(p=>p.stop).sort(),['nm0','nm1','nm2']);
const shell=readFileSync(resolve(dir,'index.html'),'utf8');
const entry=new URL(shell.match(/id="atlas-shell" src="([^"]+)"/)[1],'https://example.org');
const first=readFileSync(resolve(dir,entry.pathname.slice(root.length)));
assert.ok(first.length<4_000_000&&gzipSync(first).length<1_100_000,'Keep the initial JS bundle lean. Check icon and geography imports.');
const worker=readFileSync(resolve(dir,'offline-worker.js'),'utf8');
const {core,languages,optional,photos}=JSON.parse(worker.match(/^const atlas = (.+);\n/)[1]);
assert.equal(languages.length,2);
assert.ok(languages.every(path=>/\/(?:zh|venueZh)-[a-f0-9]+\.js$/.test(path)&&!core.includes(path)));
assert.ok(core.includes(root+'trips/'));
for(const lang of ['','zh/'])assert.ok(core.includes(root+'terms/'+lang));
assert.deepEqual(readFileSync(resolve(dir,'trips/index.html')),readFileSync(resolve(dir,'404.html')));
for(const path of [...shell.matchAll(/data-home-cover src="([^"]+)"/g)])assert.ok(core.includes(path[1]));
const galleryPaths=photos.filter(path=>path.startsWith(root+'assets/assets/guides/'));
assert.equal(galleryPaths.length,Object.keys(credits).length);
assert.equal(optional.length,1);
assert.match(optional[0],/\/GuideGallery-[\da-f]+\.js$/i);
const gallery=Object.entries(credits).map(([id,p])=>{
  const path=galleryPaths.find(path=>path.includes('/'+id+'.'));
  assert.ok(path,id);
  assert.equal(statSync(resolve(dir,path.slice(root.length))).size,p.bytes);
  return {path,bytes:p.bytes,guides:['city/'+p.city,...(p.sightId?['place/'+p.sightId]:[])]};
});
const allPhotos=[...manifest.photos,...gallery];
const packBytes=allPhotos.reduce((n,item)=>n+item.bytes,0);
assert.equal(gallery.reduce((n,item)=>n+item.bytes,0),Object.values(credits).reduce((n,p)=>n+p.bytes,0));
assert.ok(!core.includes(root+'guide-cards.json'));
assert.ok(![...core,...photos].some(path=>path.includes('/guide-cards/')));
const cards=readFileSync(resolve(dir,'guide-cards.json'));
const previews=JSON.parse(cards);
assert.equal(Object.keys(previews).length,167+Object.keys(themePhotos).length);
for(const [theme,id] of Object.entries(themePhotos)){
  const path=previews['theme/'+theme].source;
  assert.ok(path.startsWith(root+'assets/guide-cards/'+id+'.')&&existsSync(resolve(dir,path.slice(root.length))),theme);
}
console.log('Web photo parts gzip',gzipSync(readFileSync(resolve(dir,optional[0].slice(root.length)))).length,
  'gallery bytes,',gzipSync(cards).length,'card index bytes. All optional photos',packBytes,'bytes');
const onDemand=new Set([...optional,...galleryPaths]);
assert.ok(!core.some(path=>onDemand.has(path)));
assert.ok(!manifest.photos.some(p=>onDemand.has(p.path)));
assert.ok(!shell.includes('assets/guides/')&&!shell.includes(optional[0]));
assert.ok(gzipSync(first).length <= firstScriptLimit);
for(const path of [...core,...languages].filter(path=>path.endsWith('.js'))){
  const script=readFileSync(resolve(dir,path.slice(root.length)));
  assert.ok(!script.includes('assets/guides/')&&!script.includes('Painted eaves in the Forbidden City')&&!script.includes('A giant panda eating bamboo at Chengdu Panda Base'),path);
}
assert.ok(!first.includes('GuideGallery-')&&!first.includes('assets/guides/'));
console.log('First script gzip',gzipSync(first).length,'bytes, gallery files in precache: 0');
const outingPreviews=new Set(Object.values(credits).filter(p=>p.license==='Unsplash').map(p=>previews['place/'+p.sightId].source));
assert.equal(outingPreviews.size,4);
const galleryRequests=new Set(),earlyPreviews=new Set();
const dictionaries=dictionaryProbe(languages);
let requests=0,missing=false,slow=false,stalls=0,breakScript=false;
const server=createServer((req,res)=>{
  const {pathname}=new URL(req.url,'http://127.0.0.1');
  if(onDemand.has(pathname))galleryRequests.add(pathname);
  if(outingPreviews.has(pathname))earlyPreviews.add(pathname);
  dictionaries.record(pathname);
  if(breakScript&&pathname===entry.pathname){res.writeHead(503);return res.end()}
  let file=resolve(dir,decodeURIComponent(pathname.slice(root.length)));
  if(!pathname.startsWith(root)||(!file.startsWith(dir+sep)&&file!==dir)||!existsSync(file)){res.writeHead(404);return res.end()}
  if(statSync(file).isDirectory())file=resolve(file,'index.html');
  if(slow&&pathname===root+'journey/yn/'){
    stalls++;
    const timer=setTimeout(()=>res.end('Delayed page'),9000);
    res.on('close',()=>clearTimeout(timer));return;
  }
  if(missing&&pathname===root+'journey/yn/'){res.writeHead(503);return res.end()}
  if(pathname===area('ah')[0].path&&requests++===0){res.writeHead(503);return res.end()}
  const bytes=readFileSync(file);
  const buf=pathname===root+'offline-worker.js'?wall.worker(bytes):bytes;
  res.setHeader('Date',new Date().toUTCString());
  res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream','Content-Length':buf.length,'Cache-Control':'no-store'});
  res.end(buf);
});
await new Promise(done=>server.listen(0,'127.0.0.1',done));
const base='http://127.0.0.1:'+server.address().port+root;
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  const context=await wall.context(browser,{viewport:{width:375,height:740},hasTouch:true,timezoneId:'Australia/Sydney'});
  const p=await context.newPage();
  p.setDefaultTimeout(10000);
  await p.context().route('https://**/*',r=>r.abort());
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const open=async rel=>{await p.goto(base+rel,{waitUntil:'load'});await p.getByTestId('atlas-ready').waitFor()};
  const role=(role,name)=>p.getByRole(role,{name,exact:typeof name==='string'}).first();
  const click=name=>role('button',name).click();
  const tab=name=>role('tab',name).click();
  const has=t=>p.getByText(t,{exact:typeof t==='string'}).first().waitFor();
  const checkGallery=async()=>{
    await open('city/beijing/');
    await guidePhoto(p,'beijing-52',false);
    await click('Next photo');
    await guidePhoto(p,'beijing-07',false);
    await openCredit(p,'beijing-07',false);
    await open('place/palace/');
    await guidePhoto(p,'beijing-07',false);
    await openCredit(p,'beijing-07',false);
    await open('city/qingdao/');await guidePhoto(p,'qingdao-91',false);
    await open('place/qd-may-fourth/');await guidePhoto(p,'qingdao-91',false);
    await open('place/tp-beitou/');await guidePhoto(p,'taipei-60',false);
    await openCredit(p,'taipei-60',false);
  };
  // Reload guide routes in fresh documents to require the lazy data in the service worker cache.
  const checkGuides=async()=>{
    await open('city/chengdu/');
    await click('Read more');await has(chengdu.intro[0]);await click('Show less');
    await click('When to go');
    await has(chengdu.months[6].note[0]);
    await click('Close');
    await role('button','When to go').waitFor();
    await open('place/panda-base/');
    await click('What to see');
    const panda=walks.find(walk=>walk.id==='panda-base');
    await has(panda.access[0]);
    await has(panda.children[0]);
    await open('city/macao/');
    await click('Read more');await has(macao.intro[0]);
    await click('Good to know');await has(macao.mistakes[1][0]);await click('Close');
    await open('place/mo-taipa/');
    await click('What to see');await has(taipa.find(w=>w.id==='mo-taipa').access[0]);
    await open('region/nm/');
    await p.getByTestId('illustration-hh-museum').locator('svg').waitFor();
    await click(/Inner Mongolia Museum/);
    await has('Travel illustration · not a site photo');
    await has(/赛罕区新华东街76号/);
    await open('place/hh-museum/');
    await p.getByTestId('illustration-hh-museum').first().locator('svg').waitFor();
    await click('What to see');
    await has('Travel illustration · not a site photo');
    await open('place/tianmen/');
    await has(notices.find(n=>n.id==='tianmen').text[0]);
    await has('Since Oct 13, 2026, no end date announced');
    await click(/^Details · Since Oct 13, 2026/);
    await has(notices.find(n=>n.id==='tianmen').detail[0]);
    await has('Checked Dec 25, 2026');
    await role('link',/^View source · /).waitFor();
    await click('What to see');
    await has('3 · Summit paths and a cliff walk if open · 1 hr 35 min');
  };
  const cached=()=>p.evaluate(async()=>{
    const name=(await caches.keys()).find(n=>n.endsWith('-photos'));
    return (await (await caches.open(name)).keys()).map(r=>new URL(r.url).pathname);
  });
  const count=async id=>{const list=await cached();return area(id).filter(x=>list.includes(x.path)).length};
  const save=async id=>{
    await open('journey/'+id+'/');
    await role('button','Trip options').waitFor();
    if(await role('button','View trips').count()){await click('Trip options');await click('Prepare');}
    const expected=id==='nm'?3:4;
    await tab('Prepare');await click(/^Offline photos/);await has(new RegExp('/ '+expected+' ·'));
    if(await role('button',/^Save remaining/).count())await click(/^Save remaining/);
    await has('Photo pack complete.');
    assert.equal(await count(id),expected);
    await click('Close');
  };
  breakScript=true;
  await p.goto(base);
  await has('Couldn’t load the guide. Check your connection.');
  await has('请问，哪里有 Wi-Fi？');
  assert.equal((await p.locator('#boot').boundingBox()).width,375,'Startup fallback fills the entire viewport');
  assert.equal(await role('link','Open help').getAttribute('href'),root+'support/');
  breakScript=false;
  await click('Try again');await p.getByTestId('atlas-ready').waitFor();
  await p.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated');
  await assertWorkerDate(p);
  assert.equal(galleryRequests.size,0,'Discover and worker install must leave the gallery alone');
  assert.deepEqual([...earlyPreviews],[],'Discover must not fetch the four new sight cards');
  const beforeInstall=await p.evaluate(async paths=>(await Promise.all(paths.map(path=>caches.match(path)))).map(Boolean),languages);
  dictionaries.checkEnglish(beforeInstall);
  await p.evaluate(()=>window.dispatchEvent(new Event('appinstalled')));
  const probe=await p.evaluateHandle(paths=>({paths}),languages);
  try{await p.waitForFunction(dictionariesCached,probe)}
  finally{await probe.dispose()}
  dictionaries.checkInstalled();
  await checkGallery();
  assert.equal(galleryRequests.size,5,'One deferred script and four distinct viewed JPEGs');
  assert.equal((await cached()).filter(path=>onDemand.has(path)).length,4);
  const parallel=await p.evaluate(async path=>Promise.all([1,2,3].map(async()=>{const res=await fetch(path);return (await res.blob()).size})),area('ah')[0].path);
  assert.ok(parallel.every(n=>n===area('ah')[0].bytes));assert.equal(requests,2);
  await checkGuides();
  await save('nm');await save('js');await save('yn');
  await p.getByRole('checkbox').first().click();
  await click('Save to Trips');await has('View trips');
  await tab('Stays');await click('Add hotel address');
  const local='示例酒店 · Test 512';
  await p.getByLabel('Hotel name and address in Chinese').fill(local);
  await click('Save hotel address');await has(local);
  slow=true;const before=performance.now();
  await open('journey/yn/');await has('View trips');
  assert.ok(stalls>0&&performance.now()-before<6500,'Slow network must not block a cached trip');
  slow=false;
  missing=true;await open('journey/yn/');await has('View trips');
  await p.context().setOffline(true);
  const guideTab=await context.newPage();
  try{
    for(const zh of [false,true]){
      const url=base+'guides/city/beijing/'+(zh?'zh/':'');
      const response=await guideTab.goto(url);
      assert.ok(response.fromServiceWorker());
      await guideTab.getByText(zh?'请联网后再打开这篇攻略。':'Connect to the internet to open this guide.',{exact:true}).waitFor();
      assert.equal(await guideTab.getByTestId('atlas-ready').count(),0);
      assert.equal(await guideTab.getByRole('link',{name:zh?'打开 China Atlas':'Open China Atlas'}).getAttribute('href'),root);
      await guideTab.getByRole('link',{name:zh?'重试':'Try again'}).click();
      assert.equal(guideTab.url(),url);
    }
    await guideTab.goto(base+'guides/place/jiuzhaigou/');
    await guideTab.getByRole('link',{name:'Open China Atlas'}).click();
    await guideTab.getByTestId('atlas-ready').waitFor();
    await guideTab.getByTestId('illustration-jiuzhaigou').first().waitFor();
    assert.equal(await guideTab.getByTestId('guide-caption').count(),0,'No photo caption on the offline drawing');
    await guideTab.getByText('Jiuzhaigou',{exact:true}).first().waitFor();
  }finally{await guideTab.close()}
  // Start with a fresh document and the exact Home Screen URL, without a tab's in-memory bundle.
  const installed=JSON.parse(readFileSync(resolve(dir,'manifest.webmanifest'),'utf8'));
  const cold=await context.newPage();
  cold.on('pageerror',e=>errors.push(e.message));
  try{
    const navigation=await cold.goto(new URL(installed.start_url,base).href);
    assert.equal(navigation.fromServiceWorker(),true);
    await cold.getByTestId('atlas-ready').waitFor();
    await cold.getByText('Explore China',{exact:true}).first().waitFor();
    const build=helperBuild(shell.match(/data-helper-build="(open|closed)"/)[1]);
    const initial=build.setting==='open'?'Helper':'Translate';
    await cold.getByRole('tab',{name:initial,exact:true}).waitFor();
    if(build.setting==='open'){
      await cold.getByRole('tab',{name:'Helper',exact:true}).click();
      await cold.getByRole('button',{name:'Offline phrases',exact:true}).click();
      await cold.getByText('Quick phrases · offline',{exact:true}).first().waitFor();
      // A separate returning traveller last confirmed the closed word.
      await cold.evaluate(hint=>localStorage.setItem('china-atlas:helper-tab-v1',hint),build.translate);
      await cold.goto(new URL(installed.start_url,base).href);
      await cold.getByTestId('atlas-ready').waitFor();
    }
    const phrases=async zh=>{
      const tab=cold.getByRole('tab',{name:zh?'翻译':'Translate',exact:true});
      await tab.click();
      await cold.getByText(zh?'常用语 · 离线':'Quick phrases · offline',{exact:true}).first().waitFor();
      assert.equal(await tab.getAttribute('aria-selected'),'true');
      await cold.getByRole('textbox',{name:zh?'要翻译的内容':'Text to translate',exact:true}).fill('Where is the restroom?');
      await cold.getByText(zh?'离线短语':'Offline phrase',{exact:true}).waitFor();
      await cold.goBack();
      await cold.getByRole('tab',{name:zh?'发现':'Discover',selected:true}).waitFor();
    };
    await phrases(false);
    await cold.evaluate(()=>localStorage.setItem('china-atlas:language','zh'));
    await cold.reload();
    await cold.getByTestId('atlas-ready').waitFor();
    await cold.getByText('探索中国',{exact:true}).first().waitFor();
    await phrases(true);
    await cold.evaluate(()=>localStorage.setItem('china-atlas:language','en'));
    await cold.reload();
    await cold.getByTestId('atlas-ready').waitFor();
    assert.equal(await cold.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'),installed.name);
    assert.equal(await cold.locator('link[rel="apple-touch-icon"]').getAttribute('href'),root+'pwa-192.png');
    assert.equal(await cold.evaluate(async()=> (await fetch(document.querySelector('link[rel="apple-touch-icon"]').href)).ok),true);
  }finally{await cold.close()}
  await checkGallery();
  await open('city/beijing/');await guidePhoto(p,'beijing-52',false);
  await click('Previous photo');await role('button','Retry photo').waitFor();
  await click('Next photo');await guidePhoto(p,'beijing-52',false);
  await checkGuides();
  await open('journey/yn/');await click('Trip options');await click('Prepare');await p.getByRole('checkbox',{checked:true}).waitFor();
  await tab('Map');await click('Fit stops');
  await p.locator('path[fill="var(--map-land)"]').first().waitFor({state:'attached'});
  await click(/^Map stop 2/);await click('Show in Chinese');await has(/洱海/);await click('Close');
  await tab('Days');await click(/^Day 1 /);await click('Before you go');await click('Show to driver');
  await closeHotelCard(p,/Test 512/);
  const download=async name=>{
    await click('Trip options');await click('Take your trip offline');
    const [file]=await Promise.all([p.waitForEvent('download'),click(name)]);
    return readFileSync(await file.path(),'utf8');
  };
  const guide=await download('Download route'),calendar=await download('Add to calendar');
  assert.match(guide,/Kunming/);assert.match(guide,/丽江/);assert.match(calendar,/BEGIN:VEVENT/);
  for(const data of [guide,calendar])assert.doesNotMatch(data,/Test 512|#journey=|<script|entry-20/);
  await click('Trip options');await click('Prepare');await click(/^Offline photos/);await has('Photo pack complete.');
  await click('Remove region photos');await click('Confirm removal for this region');
  await has('Saved photos removed.');
  assert.equal(await count('js'),4);assert.equal(await count('yn'),0);
  await click('Close');await open('journey/yn/');await click('Trip options');await click('Map');await has('Route map');
  await p.context().setOffline(false);missing=false;
  await save('yn');assert.equal(await count('js'),4);
  await open('plan/');
  await createCityTrip(p);await has('Day by day');
  const saved=await p.evaluate(()=>localStorage.getItem('china-atlas:trips-v2'));
  const trip=JSON.parse(saved).items[0].trip;
  const required=new Set(trip.days.flatMap(d=>['city/'+d.city,...d.stops.map(id=>'place/'+id)]));
  const targets=allPhotos.filter(photo=>photo.guides?.some(id=>required.has(id)));
  assert.ok(targets.some(p=>onDemand.has(p.path)));
  const all=manifest.photos.flatMap(photo=>photo.guides??[]);
  assert.equal(new Set(all).size,243);
  assert.ok(!all.includes('place/hh-museum'));
  assert.ok(targets.length>2&&targets.length<manifest.photos.length);
  const lost=await p.evaluate(async()=>{
    const name=(await caches.keys()).find(n=>/atlas-pages-.*-[0-9a-f]{16}$/.test(n));
    const core=await caches.open(name);
    const req=(await core.keys()).find(r=>r.url.includes('mapDetail-'));
    await core.delete(req);
    return req.url;
  });
  const offline=async()=>{
    await click('Trip options');await click('Take your trip offline');
    await click('Check offline maps & photos');
    await has(/Shared photos count once/);
  };
  await offline();
  await has('Download incomplete');await click('Repair offline guide');await has('Guides available offline');
  assert.ok(await p.evaluate(async url=>!!(await caches.match(url)),lost));
  assert.equal(await p.evaluate(()=>localStorage.getItem('china-atlas:trips-v2')),saved);
  await has(new RegExp('/ '+targets.length+' · photos$'));
  if(await role('button',/^Save remaining/).count())await click(/^Save remaining/);
  await has('Photo pack complete.');
  const paths=await cached();
  for(const item of targets)assert.ok(paths.includes(item.path),item.path);
  await tab('All photos');await has(new RegExp('/ '+allPhotos.length+' · photos$'));
  await has(new RegExp('/ '+(packBytes/1_000_000).toFixed(1).replace('.','\\.')+' MB$'));
  await click('Choose a city');await click('Taipei');
  const cityPack=allPhotos.filter(p=>p.guides?.includes('city/taipei'));
  assert.equal(cityPack.filter(p=>onDemand.has(p.path)).length,5);
  await has(new RegExp('/ '+cityPack.length+' · photos$'));
  const cityBytes=cityPack.reduce((n,p)=>n+p.bytes,0);
  const citySize=cityBytes<1_000_000?Math.ceil(cityBytes/1000)+' KB':(cityBytes/1_000_000).toFixed(1)+' MB';
  await has(new RegExp('/ '+citySize.replace('.','\\.')+'$'));
  await click(/^Save remaining/);await has('Photo pack complete.');
  const withCity=await cached();
  for(const item of cityPack)assert.ok(withCity.includes(item.path),item.path);
  await click('Show all photos');await has(new RegExp('/ '+allPhotos.length+' · photos$'));
  await tab('This trip');await has('Photo pack complete.');
  await click('Close');
  await p.context().setOffline(true);
  for(const [id,photo] of Object.entries(credits).filter(([,p])=>p.city==='beijing'&&p.license==='Unsplash')){
    await open('place/'+photo.sightId+'/');
    await guidePhoto(p,id,false);
  }
  await open('trips/');await click(/^Beijing → Xi’an → Shanghai/);await offline();await has('Photo pack complete.');await has('Guides available offline');
  await click('Remove trip photos');await has(/Photos used by another trip/);await click('Confirm removal for this trip');
  await has('Saved photos removed.');
  assert.equal((await cached()).filter(path=>targets.some(item=>item.path===path)).length,0);
  assert.equal(await p.evaluate(()=>localStorage.getItem('china-atlas:trips-v2')),saved);
  assert.deepEqual(errors,[]);
  console.log('PASS · 243 city and sight references + 135 regional photos and the museum illustration, trip-only pack, missing chunk detection and repair, merged retries, regional cache, stalled network, 503 and offline recovery, private hotel, directions card, HTML + calendar, selective cleanup');
}finally{
  await browser.close();server.closeAllConnections();server.close();
}
