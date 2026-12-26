// node tests/home-speed-browser.mjs [--build dist/github-pages] [--report-only] [--compare dist/previous-export]
// Use a real gzip HTTP response. Fulfilling a Playwright route bypasses Chrome's
// network throttle. Each sample gets a cold cache and a new browser context.
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';
import {createServer} from 'node:http';
import {extname, resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {browserClock,browserStart} from './browser-clock.mjs';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {dwell,sharedLine} from './shared-line.mjs';
import {milestones, requests, round, snapshot, timings, waterfall} from './home-timing.mjs';
import {hostingFor} from '../src/hosting.js';

const wall = browserClock(browserStart,import.meta.url);
const limits = {lcp:4000, cls:.05, usable:3000};
export function medians(samples,count=3) {
  assert.ok(count===3||count===5);
  assert.equal(samples.length, count);
  return Object.fromEntries([...Object.keys(limits),'firstPhoto'].map(key => {
    const values = samples.map(row => row[key]);
    assert.ok(values.every(value => Number.isFinite(value) && (key === 'cls' ? value >= 0 : value > 0)), 'Missing ' + key);
    return [key, values.sort((a,b)=>a-b)[Math.floor(count/2)]];
  }));
}
export function failures(summary) {
  return Object.keys(limits).filter(key => summary[key] > limits[key]);
}

const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript','.json':'application/json',
  '.webmanifest':'application/manifest+json','.css':'text/css','.jpg':'image/jpeg','.png':'image/png',
  '.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon'};
export function exportServer(dir,base) {
  const files = new Map();
  return createServer((request,response) => {
    try {
      const {pathname} = new URL(request.url,'http://127.0.0.1');
      if (request.method !== 'GET' || !pathname.startsWith(base)) throw Error();
      const path = resolve(dir, decodeURIComponent(pathname.slice(base.length)) || 'index.html');
      const type = types[extname(path)];
      if (!type || !path.startsWith(dir + sep)) throw Error();
      const compress = /^(text|application)\/|svg/.test(type);
      if (!files.has(path)) {
        const body = readFileSync(path);
        files.set(path,compress ? gzipSync(body) : body);
      }
      const body = files.get(path);
      response.writeHead(200,{'Content-Type':type,'Content-Length':body.length,'Cache-Control':'public,max-age=3600',
        ...compress ? {'Content-Encoding':'gzip'} : {}});
      response.end(body);
    } catch {
      response.writeHead(404);
      response.end();
    }
  });
}

// Optional passive diagnostics use the same Network and Performance clocks
// as home-profile. Do not start a tracing session in the speed gate.
async function diagnostic(page,session,url){
  const rows=requests(session,url,true);
  await session.send('Network.enable');
  await session.send('Performance.enable');
  await page.addInitScript(milestones,false);
  return async (home,cutoff)=>{
    const {metrics}=await session.send('Performance.getMetrics');
    const origin=metrics.find(m=>m.name==='NavigationStart')?.value;
    assert.ok(Number.isFinite(origin),'Missing navigation clock');
    const data=await page.evaluate(snapshot);
    const all=waterfall(rows,data.resources,origin,Infinity);
    const entry=all.find(r=>/^index-[a-f0-9]+\.js$/.test(r.name));
    assert.ok(entry?.end && data.scriptLoad,'Missing entry timings');
    const until=home?.usable??cutoff;
    const network=all.filter(r=>r.start<=until);
    const longTasks=data.longTasks.filter(([start])=>start<until).map(row=>row.map(round));
    // Include the work after usability too, so an idle start can be
    // distinguished from a transfer or a long task during the takeover.
    const later=all.filter(r=>r.start>until&&(/^(?:water-|mapDetail-|__|App-|guide-cards|discoverMedia-|offline-worker)/.test(r.name)||r.type==='Image'));
    return {...timings({...data,metrics:home??{},entry,network}),longTasks,network,later};
  };
}

// A real tap ends the home sample. The six-second wait and destination
// stopwatch do not include a round trip to take a performance snapshot.
function freezeHome(){
  window.addEventListener('pointerdown',()=>{
    window.beforePlan={...window.homeSpeed};
  },{once:true,capture:true});
}

// Runs before any page code, including on older builds. Never use marks
// emitted by the new implementation to decide when a visitor can use it.
function observe() {
  const metrics = window.homeSpeed = {cls:0};
  let start, last, score = 0;
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      metrics.lcp = entry.startTime;
      metrics.element = entry.element?.tagName;
    }
  }).observe({type:'largest-contentful-paint', buffered:true});
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) {
      if (entry.hadRecentInput) continue;
      if (last === undefined || entry.startTime-last >= 1000 || entry.startTime-start >= 5000) {
        start=entry.startTime;
        score=0;
      }
      last=entry.startTime;
      metrics.cls=Math.max(metrics.cls,score+=entry.value);
    }
  }).observe({type:'layout-shift', buffered:true});
  const visible = element => {
    const r = element?.getBoundingClientRect();
    return r?.width && r.height && r.bottom>0 && r.right>0 && r.left<innerWidth && r.top<innerHeight &&
      getComputedStyle(element).visibility !== 'hidden';
  };
  function sample() {
    const boot = document.getElementById('boot');
    const first = document.querySelector('[data-home-cover]') ||
      document.querySelector('[data-testid="card-photo-route-palace-default"] img');
    if (!metrics.firstPhoto && first?.complete && first.naturalWidth && visible(first)) {
      metrics.firstPhoto=performance.now();
      metrics.photo=first.currentSrc.split('/').at(-1);
    }
    if (!metrics.usable && !boot && document.querySelector('[data-testid="atlas-ready"]') &&
        !!document.querySelector('[data-map-layer] [data-region]') &&
        visible(document.querySelector('[data-map-layer] [data-marker]:not([hidden])')) &&
        visible(document.querySelector('[data-search] [role="button"]')) &&
        visible(document.querySelector('[data-shortcuts] [role="button"]'))) {
      metrics.usable=performance.now();
    }
    if (!metrics.usable || !metrics.firstPhoto) requestAnimationFrame(sample);
  }
  requestAnimationFrame(sample);
}

async function measure(browser, url, report) {
  const context = await wall.context(browser,{viewport:{width:390,height:844}, deviceScaleFactor:3,
    isMobile:true,hasTouch:true,locale:'en-US',colorScheme:'light',timezoneId:'Asia/Shanghai',
    serviceWorkers:'block'});
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror',error=>errors.push(error.message));
    // All exported assets use the loopback origin. Block outside calls without
    // intercepting any local response or supplying synthetic page content.
    await context.route(target => target.origin !== url.origin, route => route.abort());
    const session = await context.newCDPSession(page);
    const detail=report?await diagnostic(page,session,url):undefined;
    if(!detail)await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions',{offline:false,latency:150,
      downloadThroughput:1_600_000/8, uploadThroughput:1_600_000/8, connectionType:'cellular3g'});
    await session.send('Emulation.setCPUThrottlingRate',{rate:4});
    await page.addInitScript(observe);
    await page.goto(url.href,{waitUntil:'domcontentloaded', timeout:60_000});
    // Keep listening for late LCP candidates and shifts even on a slow baseline.
    await page.waitForFunction(() => {
      const {usable,firstPhoto,lcp}=window.homeSpeed;
      return usable && firstPhoto && lcp && performance.now() >= Math.max(12_000, usable+4000,firstPhoto+4000,lcp+2000);
    },undefined,{timeout:60_000,polling:200});
    assert.deepEqual(errors,[]);
    const home=await page.evaluate(()=>window.homeSpeed);
    return {...home,detail:await detail?.(home)};
  } finally { await context.close(); }
}

export const firstStepLimits={tap:1500,plan:5000,city:5000};
export function stepMedian(samples,count=3){
  assert.ok(count===3||count===5);
  assert.equal(samples.length,count);
  const median=key=>{
    const values=samples.map(row=>row[key]);
    assert.ok(values.every(value=>Number.isFinite(value)&&value>0),'Missing '+key);
    return values.sort((a,b)=>a-b)[Math.floor(count/2)];
  };
  return {ms:median('ms'),offline:median('offline')};
}

async function firstStep(browser,dir,base,kind,atlas,report){
  const line=sharedLine(dir,base,types,source=>wall.worker(source));
  let context;
  try{
    await new Promise((done,fail)=>line.server.once('error',fail).listen(0,'127.0.0.1',done));
    const root='http://127.0.0.1:'+line.server.address().port+base;
    // No request interception in this context. It would disable the HTTP
    // cache, defeating reuse between the page and the installing worker.
    const device=await wall.context(browser,{viewport:{width:390,height:844},deviceScaleFactor:3,
      isMobile:true,hasTouch:true,locale:'en-US',colorScheme:'light',timezoneId:'Asia/Shanghai',serviceWorkers:'allow'});
    context=device;
    const page=await device.newPage(),errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const session=await device.newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate',{rate:4});
    const target=kind==='city'?page.getByRole('button',{name:'Plan a trip here',exact:true}):page.getByTestId('plan-step-1');
    const url=new URL(root+({tap:'',plan:'plan/',city:'city/beijing/'})[kind]);
    const detail=report?await diagnostic(page,session,url):undefined;
    if(kind==='tap'){
      await page.addInitScript(observe);
      await page.addInitScript(freezeHome);
    }
    const start=performance.now();
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60000});
    let action=start;
    if(kind==='tap'){
      const button=page.getByRole('button',{name:'Plan a trip',exact:true}).first();
      await button.waitFor({timeout:60000});
      await dwell(6000);
      action=performance.now();
      await button.click();
    }
    await target.first().waitFor({timeout:60000});
    const end=performance.now();
    // The sticky action can render before the city panel. Keep the reviewer's
    // endpoint, and also require a working city guide before passing.
    if(kind==='city')await page.getByRole('button',{name:'Top sights',exact:true}).first().waitFor({timeout:60000});
    // Installation time is from navigation. Do not request repair or
    // languages here. An ordinary English tab must finish its own shell.
    await page.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated',undefined,{timeout:120000});
    const offline=performance.now()-start;
    const missing=await page.evaluate(async ({prefix,version,root,core})=>{
      const cache=await caches.open(prefix+version);
      const have=new Set((await cache.keys()).map(request=>new URL(request.url).pathname));
      return [root,...core].filter(path=>!have.has(path));
    },{prefix:atlas.prefix,version:atlas.version,root:atlas.root,core:atlas.core});
    assert.deepEqual(missing,[],'Incomplete automatic offline shell');
    assert.deepEqual(errors,[]);
    const seen=new Set(),duplicates=[];
    for(const {path} of line.log){
      if(seen.has(path)&&(/\b[a-f0-9]{16,}\./.test(path)||['index.html','atlas.png','offline-register.js'].includes(path)))duplicates.push(path);
      seen.add(path);
    }
    const files=line.log.filter(row=>row.end<=end).map(row=>[row.path.split('/').at(-1),row.bytes]);
    const home=kind==='tap'?await page.evaluate(()=>window.beforePlan):undefined;
    if(kind==='tap')assert.ok(home?.usable&&home.firstPhoto&&home.lcp,'Missing home before the tap');
    // Worker traffic is outside the page's CDP target. Report server times
    // from goto for registration and the first transfers that follow it.
    const install=line.log.find(r=>r.path==='offline-worker.js');
    const sharedLineStarts=report&&install?line.log.filter(r=>r.start>=install.start)
      .sort((a,b)=>a.start-b.start).slice(0,6)
      .map(r=>({file:r.path.split('/').at(-1),start:round(r.start-start),end:round(r.end-start)})):undefined;
    return {ms:end-action,offline,duplicates,files,home,detail:await detail?.(home,end-start),sharedLineStarts};
  }finally{
    try{await context?.close()}finally{line.close()}
  }
}

function build(folder){
  const dir=resolve(folder), html=readFileSync(resolve(dir,'index.html'),'utf8');
  const endpoint=hostingFor(html.match(/name="atlas-host" content="(sites|staging|production)"/)?.[1] ?? 'sites');
  const base=new URL(endpoint.web+'/').pathname;
  const entry=html.match(/id="atlas-shell" src="([^"]+\.js)"/)?.[1];
  assert.ok(entry?.startsWith(base+'_expo/') && statSync(resolve(dir,entry.slice(base.length))).isFile(),
    'Use a processed Pages export matching src/publicConfig.json');
  const source=readFileSync(resolve(dir,'offline-worker.js'),'utf8');
  const atlas=JSON.parse(source.match(/^const atlas = (.+);\n/)[1]);
  const bytes=gzipSync(readFileSync(resolve(dir,entry.slice(base.length)))).length;
  return {dir,base,entry,atlas,bytes};
}

// The original single-build gate keeps its three independent cold samples.
// --compare alternates the two exports on the same browser, five pairs.
export async function alternating(builds,run){
  const results=builds.map(()=>[]),count=builds.length===2?5:3;
  for(let i=1;i<=count;i++){
    for(const [index,b] of builds.entries())results[index].push(await run(b,i));
  }
  return results;
}

async function measureDestinations(builds,report){
  const browser=await chromium.launch({channel:'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']});
  const missed=[];
  try{
    console.log('Service worker allowed, one shared 1.6 Mbit/s line, 150 ms per request, CPU ×4. Offline ms from navigation.');
    for(const [kind,limit] of Object.entries(firstStepLimits)){
      const runs=await alternating(builds,async({dir,base,atlas},i)=>{
        const row=await firstStep(browser,dir,base,kind,atlas,report);
        console.log(dir,kind,i,JSON.stringify(row));
        return row;
      });
      for(const [index,rows] of runs.entries()){
        const {dir}=builds[index];
        const median=stepMedian(rows,builds.length===2?5:3);
        if(kind==='tap'){
          const home=medians(rows.map(row=>row.home),builds.length===2?5:3);
          const issues=failures(home);
          console.log(dir,'Median home with worker',home,'limits',limits,'missed',issues);
          for(const issue of issues)missed.push(dir+' worker home '+issue);
        }
        if(median.ms>limit)missed.push(dir+' '+kind);
        if(rows.some(r=>r.duplicates.length))missed.push(dir+' '+kind+' duplicate transfers');
        console.log(dir,'Median',kind,median,'limit',limit);
      }
    }
    console.log('Destination checks missed',missed);
    return missed;
  }finally{await browser.close()}
}

async function main() {
  const {values}=parseArgs({options:{build:{type:'string',default:'dist/github-pages'},
    compare:{type:'string'},'report-only':{type:'boolean'}}});
  const report=!!values['report-only'];
  const builds=[...(values.compare?[build(values.compare)]:[]),build(values.build)];
  const servers=new Map();
  let browser;
  try {
    browser=await chromium.launch({channel:'chrome'});
    console.log('Chrome',browser.version(),'390 × 844, cold, 1.6 Mbit/s, 150 ms, CPU ×4. Times in ms.');
    for(const b of builds){
      const server=exportServer(b.dir,b.base);
      await new Promise((done,fail)=>server.once('error',fail).listen(0,'127.0.0.1',done));
      servers.set(b,server);
      console.log(b.dir,'First script gzip bytes',b.bytes);
    }
    const runs=await alternating(builds,async(b,i)=>{
      const url=new URL(b.base,'http://127.0.0.1:'+servers.get(b).address().port);
      const row=await measure(browser,url,report);
      console.log(b.dir,'Run',i,JSON.stringify(row));
      return row;
    });
    for(const [index,samples] of runs.entries()){
      const summary=medians(samples,builds.length===2?5:3), missed=failures(summary);
      console.log(builds[index].dir,'Median',summary,'limits',limits,'missed',missed);
      if(!report&&missed.length)process.exitCode=1;
    }
  } finally {
    await browser?.close();
    for(const server of servers.values())server.close();
  }
  const issues=await measureDestinations(builds,report);
  if(!report&&issues.length)process.exitCode=1;
}

if (wall) await main();
