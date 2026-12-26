// node tests/home-speed-browser.mjs [--build dist/github-pages] [--report-only]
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
import {hostingFor} from '../src/hosting.js';

const wall = browserClock(browserStart,import.meta.url);
const limits = {lcp:4000, cls:.05, usable:3000};
export function medians(samples) {
  assert.equal(samples.length, 3);
  return Object.fromEntries([...Object.keys(limits),'firstPhoto'].map(key => {
    const values = samples.map(row => row[key]);
    assert.ok(values.every(value => Number.isFinite(value) && (key === 'cls' ? value >= 0 : value > 0)), 'Missing ' + key);
    return [key, values.sort((a,b)=>a-b)[1]];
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

async function measure(browser, url) {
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
    await session.send('Network.enable');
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
    return await page.evaluate(()=>window.homeSpeed);
  } finally { await context.close(); }
}

export const firstStepLimits={tap:1500,plan:5000,city:5000};
export function stepMedian(samples){
  assert.equal(samples.length,3);
  const median=key=>{
    const values=samples.map(row=>row[key]);
    assert.ok(values.every(value=>Number.isFinite(value)&&value>0),'Missing '+key);
    return values.sort((a,b)=>a-b)[1];
  };
  return {ms:median('ms'),offline:median('offline')};
}

async function firstStep(browser,dir,base,kind,atlas){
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
    const start=performance.now();
    await page.goto(root+({tap:'',plan:'plan/',city:'city/beijing/'})[kind],{waitUntil:'domcontentloaded',timeout:60000});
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
    return {ms:end-action,offline,duplicates,files};
  }finally{
    try{await context?.close()}finally{line.close()}
  }
}

async function measureDestinations(dir,base){
  const source=readFileSync(resolve(dir,'offline-worker.js'),'utf8');
  const atlas=JSON.parse(source.match(/^const atlas = (.+);\n/)[1]);
  const browser=await chromium.launch({channel:'chrome',args:['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1']});
  const missed=[];
  try{
    console.log('Service worker allowed, one shared 1.6 Mbit/s line, 150 ms per request, CPU ×4. Offline ms from navigation.');
    for(const [kind,limit] of Object.entries(firstStepLimits)){
      const rows=[];
      for(let i=1;i<=3;i++){
        const row=await firstStep(browser,dir,base,kind,atlas);
        rows.push(row);
        console.log(kind,i,JSON.stringify(row));
      }
      const median=stepMedian(rows);
      if(median.ms>limit)missed.push(kind);
      if(rows.some(r=>r.duplicates.length))missed.push(kind+' duplicate transfers');
      console.log('Median',kind,median,'limit',limit);
    }
    console.log('Destination checks missed',missed);
    return missed;
  }finally{await browser.close()}
}

async function main() {
  const {values} = parseArgs({options:{build:{type:'string',default:'dist/github-pages'},'report-only':{type:'boolean'}}});
  const dir=resolve(values.build);
  const html=readFileSync(resolve(dir,'index.html'),'utf8');
  const endpoint=hostingFor(html.match(/name="atlas-host" content="(sites|staging|production)"/)?.[1] ?? 'sites');
  const base=new URL(endpoint.web+'/').pathname;
  const entry=html.match(/id="atlas-shell" src="([^"]+\.js)"/)?.[1];
  assert.ok(entry?.startsWith(base+'_expo/') && statSync(resolve(dir,entry.slice(base.length))).isFile(),
    'Use a processed Pages export matching src/publicConfig.json');
  const server=exportServer(dir,base);
  await new Promise((done,fail)=>server.once('error',fail).listen(0,'127.0.0.1',done));
  let browser;
  try {
    browser=await chromium.launch({channel:'chrome'});
    const url=new URL(base,'http://127.0.0.1:'+server.address().port);
    console.log('First script gzip bytes',gzipSync(readFileSync(resolve(dir,entry.slice(base.length)))).length);
    console.log('Chrome',browser.version(),dir,'390 × 844, cold, 1.6 Mbit/s, 150 ms, CPU ×4. Times in ms.');
    const samples=[];
    for(let i=1;i<=3;i++) {
      const row=await measure(browser,url);
      console.log('Run',i,row);
      samples.push(row);
    }
    const summary=medians(samples), missed=failures(summary);
    console.log('Median',summary,'limits',limits, 'missed',missed);
    if (!values['report-only'] && missed.length) process.exitCode=1;
  } finally {
    await browser?.close();
    server.close();
  }
  const issues=await measureDestinations(dir,base);
  if(!values['report-only']&&issues.length)process.exitCode=1;
}

if (wall) await main();
