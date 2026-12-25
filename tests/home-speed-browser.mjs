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
}

if (wall) await main();
