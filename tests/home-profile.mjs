// Operator only. node tests/home-profile.mjs [--build dist/github-pages]
// Three cold loads for the waterfall, then one separate V8 + timeline capture.
// Only the local Pages export is served. No raw traces, headers, storage keys
// or values are written. The unchanged home-speed suite remains the gate.
import assert from 'node:assert/strict';
import {readFileSync, statSync} from 'node:fs';
import {basename, resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {browserClock,browserStart} from './browser-clock.mjs';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {hostingFor} from '../src/hosting.js';
import {exportServer, medians} from './home-speed-browser.mjs';
import {sourceIndex, topSelf} from './gesture-sources.mjs';

const wall = browserClock(browserStart,import.meta.url);

// Use the gate's actual page observer, including its visibility checks.
// It is private to that script. Fail if the two function boundaries change.
const gate = readFileSync(new URL('./home-speed-browser.mjs', import.meta.url),'utf8').replaceAll('\r\n','\n');
const observer = gate.match(/^function observe\(\) \{[\s\S]*?\n\}(?=\n\nasync function measure\()/m)?.[0];
assert.ok(observer, 'Could not locate the home-speed page observer');
const round = value => Number.isFinite(value) ? Math.round(value * 10) / 10 : null;

// No style or layout reads. Record the script load event (after execution),
// first React commit, the map commit and removal of the separate HTML screen.
export function milestones(detailed) {
  const data = window.atlasProfile = {longTasks:[],storage:[]};
  const now = () => performance.now();
  if (detailed) {
    data.anchor = performance.mark('atlas-profile-navigation').startTime;
    // Instrument only this disposable context. Opening a storage area can
    // itself cost time before the first getItem. Never inspect the arguments.
    const timed = (method,name) => function(...args) {
      const start = now();
      try { return Reflect.apply(method,this,args); }
      finally { data.storage.push([name,start,now()-start]); }
    };
    for (const name of ['localStorage','sessionStorage']) {
      const desc = Object.getOwnPropertyDescriptor(window,name);
      if (desc?.configurable && desc.get) Object.defineProperty(window,name,{...desc,get:timed(desc.get,name)});
    }
    Storage.prototype.getItem = timed(Storage.prototype.getItem,'getItem');
  }
  new PerformanceObserver(list => {
    for (const event of list.getEntries()) data.longTasks.push([event.startTime,event.duration]);
  }).observe({type:'longtask',buffered:true});
  document.addEventListener('readystatechange',()=>{
    if (document.readyState !== 'interactive') return;
    data.parsed = now();
    // The parser has installed the deferred script but has not run it yet.
    // A resource load event does not propagate to window in Chrome.
    document.getElementById('atlas-shell').addEventListener('load',()=>{
      data.scriptLoad = now();
    },{once:true});
    const root = document.getElementById('root');
    const commits = new MutationObserver(()=>{
      if (root.firstElementChild) data.firstCommit ??= now();
      if (root.querySelector('[data-testid="atlas-ready"]')) data.readyCommit ??= now();
      if (root.querySelector('[data-map-layer] [data-region]')) data.mapCommit ??= now();
      if (!document.getElementById('boot')) data.bootRemoved ??= now();
      if (data.mapCommit && data.bootRemoved) commits.disconnect();
    });
    commits.observe(document.body,{childList:true,subtree:true});
  });
}

function requests(session, url) {
  const rows = new Map();
  session.on('Network.requestWillBeSent',e=>{
    const location = new URL(e.request.url);
    if (location.origin !== url.origin) return;
    rows.set(e.requestId,{
      name:location.pathname === url.pathname ? 'document' : basename(location.pathname),
      type:e.type, via:e.request.isLinkPreload ? 'preload' : e.initiator.type,
      start:e.timestamp, priority:e.request.initialPriority, changes:[],
    });
  });
  session.on('Network.resourceChangedPriority',e=>rows.get(e.requestId)?.changes.push([e.timestamp,e.newPriority]));
  session.on('Network.responseReceived',e=>{
    const row = rows.get(e.requestId);
    if (row) Object.assign(row,{response:e.timestamp,status:e.response.status});
  });
  session.on('Network.loadingFinished',e=>{
    const row = rows.get(e.requestId);
    if (row) Object.assign(row,{end:e.timestamp,wireBytes:e.encodedDataLength});
  });
  session.on('Network.loadingFailed',e=>{
    const row = rows.get(e.requestId);
    if (row) row.failed = e.errorText;
  });
  return rows;
}

// Resource Timing gives precise first/last byte times and compressed body
// sizes. CDP also sees requests still in flight and any priority changes.
export function waterfall(rows, resources, origin, usable) {
  const stamp = time => round((time-origin)*1000);
  return [...rows.values()].filter(row=>stamp(row.start)<=usable).map(row=>{
    const name = row.name;
    const index = resources.findIndex(r=>r.name===name);
    const resource = index < 0 ? undefined : resources.splice(index,1)[0];
    const start = round(resource?.start ?? stamp(row.start));
    return {
      name, type:row.type, via:row.via, priority:[row.priority,...row.changes.map(([time,p])=>p+'@'+stamp(time))].join('>'),
      start, first:round(resource?.first ?? stamp(row.response)), end:round(resource?.end ?? stamp(row.end)),
      bodyBytes:resource?.bytes ?? null, wireBytes:row.wireBytes ?? null, status:row.failed ?? row.status ?? 'pending',
    };
  }).sort((a,b)=>a.start-b.start);
}

function snapshot() {
  const nav = performance.getEntriesByType('navigation')[0];
  const resources = [nav,...performance.getEntriesByType('resource')].map(r=>({
    name:r===nav ? 'document' : new URL(r.name).pathname.split('/').at(-1),
    start:r.startTime,first:r.responseStart,end:r.responseEnd,bytes:r.encodedBodySize,
  }));
  const counts = selector => document.querySelectorAll(selector).length;
  return {metrics:window.homeSpeed, ...window.atlasProfile, resources, domContentLoaded:nav.domContentLoadedEventStart,
    nodes:{root:counts('#root *'),map:counts('[data-map-layer] *'),markers:counts('[data-map-layer] [data-marker]'),
      regions:counts('[data-map-layer] [data-region]'),rail:counts('[data-rail] *')}};
}

async function beginProfile(session) {
  const events = [];
  session.on('Tracing.dataCollected',({value})=>{
    for (const event of value) {
      if (event.name === 'atlas-profile-navigation' || event.ph === 'X' && event.dur) events.push(event);
    }
  });
  await session.send('Profiler.enable');
  await session.send('Profiler.setSamplingInterval',{interval:1000});
  await session.send('Tracing.start',{categories:[
    'blink.user_timing','devtools.timeline','disabled-by-default-devtools.timeline','v8','v8.execute','toplevel',
  ].join(','),transferMode:'ReportEvents'});
  await session.send('Profiler.start');
  return async ()=>{
    const {profile} = await session.send('Profiler.stop');
    const done = new Promise(resolve=>session.once('Tracing.tracingComplete',resolve));
    await session.send('Tracing.end');
    assert.ok(!(await done).dataLossOccurred,'Chrome dropped timeline events');
    return {profile,events};
  };
}

// Nested events overlap. Union intervals within each category and clip at
// the phase boundaries. Do not add categories to estimate elapsed time.
export function occupied(events, pattern, from, to) {
  let cursor = from, busy = 0;
  for (const e of events.filter(e=>pattern.test(e.name)).sort((a,b)=>a.ts-b.ts)) {
    const left = Math.max(cursor,e.ts), right = Math.min(to,e.ts+e.dur);
    if (right>left) { busy += right-left; cursor = right; }
  }
  return round(busy/1000);
}

export function breakdown(run,{profile,events},sources) {
  const anchor = events.find(e=>e.name==='atlas-profile-navigation');
  const script = events.find(e=>e.name==='EvaluateScript' && e.args?.data?.url?.endsWith('/'+run.entry.name));
  const main = anchor ?? script;
  assert.ok(main,'Missing renderer thread in trace');
  const zero = anchor ? anchor.ts - run.anchor*1000 : run.origin*1e6;
  const thread = events.filter(e=>e.pid===main.pid && e.tid===main.tid && e.dur);
  const phase = (start,end) => {
    const from = zero+start*1000, to = zero+end*1000;
    const duration = pattern=>occupied(thread,pattern,from,to);
    return {
      elapsed:round(end-start), tasks:duration(/^(?:RunTask|ThreadControllerImpl::RunTask)$/),
      js:duration(/^(?:EvaluateScript|FunctionCall|RunMicrotasks|V8.Execute)$/),
      compile:duration(/compile|parseprogram|parsescript/i),
      styleLayout:duration(/^(?:UpdateLayoutTree|RecalculateStyles|Layout)$/),
      paint:duration(/^(?:Paint|PrePaint|CompositeLayers|Layerize)$/),
      gc:duration(/^(?:MajorGC|MinorGC|V8\.GC)/),
    };
  };
  const {entry,scriptLoad,metrics:{usable}} = run;
  const samples = (start,end) => topSelf(profile,zero+start*1000,zero+end*1000,sources,10)
    .map(([ms,site])=>[ms,site.replace(entry.name,'entry')]);
  const storage = {};
  for (const [name,start,ms] of run.storage) {
    if (start>usable) continue;
    const row = storage[name] ??= {calls:0,total:0,max:0};
    row.calls++;
    row.total+=ms;
    row.max=Math.max(row.max,ms);
  }
  for (const row of Object.values(storage)) { row.total=round(row.total); row.max=round(row.max); }
  return {
    entryEvaluation:script ? {start:round((script.ts-zero)/1000),duration:round(script.dur/1000)} : null,
    beforeEntryEnd:phase(0,entry.end),entryEndToLoad:phase(entry.end,scriptLoad),loadToUsable:phase(scriptLoad,usable),
    storage, nodes:run.nodes, longTasks:run.longTasks.filter(([start])=>start<usable).map(row=>row.map(round)),
    entrySelf:samples(entry.end,scriptLoad),mountSelf:samples(scriptLoad,usable),
  };
}

async function load(browser,url,file,detailed=false) {
  const context = await wall.context(browser,{viewport:{width:390,height:844},deviceScaleFactor:3,
    isMobile:true,hasTouch:true,locale:'en-US',colorScheme:'light',timezoneId:'Asia/Shanghai',serviceWorkers:'block'});
  try {
    const page = await context.newPage(), errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    await context.route(target=>target.origin!==url.origin,route=>route.abort());
    const session = await context.newCDPSession(page);
    const rows = requests(session,url);
    await session.send('Network.enable');
    await session.send('Network.emulateNetworkConditions',{offline:false,latency:150,
      downloadThroughput:1_600_000/8,uploadThroughput:1_600_000/8,connectionType:'cellular3g'});
    await session.send('Emulation.setCPUThrottlingRate',{rate:4});
    await session.send('Performance.enable');
    await page.addInitScript({content:'('+observer+')();'});
    await page.addInitScript(milestones,detailed);
    const finish = detailed ? await beginProfile(session) : undefined;
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:60_000});
    await page.waitForFunction(detailed=>{
      const {usable,firstPhoto,lcp}=window.homeSpeed;
      return usable && firstPhoto && lcp && performance.now() >= (detailed ? usable+500 :
        Math.max(12_000,usable+4000,firstPhoto+4000,lcp+2000));
    },detailed,{timeout:60_000,polling:200});
    const trace = await finish?.();
    const {metrics} = await session.send('Performance.getMetrics');
    const origin = metrics.find(m=>m.name==='NavigationStart')?.value;
    assert.ok(Number.isFinite(origin),'Missing navigation clock');
    const data = await page.evaluate(snapshot);
    assert.deepEqual(errors,[]);
    const network = waterfall(rows,data.resources,origin,data.metrics.usable);
    const entry = network.find(row=>row.name===file);
    assert.ok(entry?.end && data.scriptLoad && data.mapCommit && data.bootRemoved,'Incomplete entry or mount timings');
    return {data:{...data,origin,entry,network},trace};
  } finally { await context.close(); }
}

function timings(run) {
  const {entry,metrics} = run;
  return {
    htmlEnd:run.network.find(r=>r.name==='document')?.end, parsed:round(run.parsed),
    entryStart:entry.start, entryFirst:entry.first, entryEnd:entry.end, entryLoaded:round(run.scriptLoad),
    domContentLoaded:round(run.domContentLoaded), firstCommit:round(run.firstCommit),
    readyCommit:round(run.readyCommit), mapCommit:round(run.mapCommit), bootRemoved:round(run.bootRemoved),
    usable:round(metrics.usable), firstPhoto:round(metrics.firstPhoto), lcp:round(metrics.lcp), cls:metrics.cls,
  };
}

async function main() {
  const {values} = parseArgs({options:{build:{type:'string',default:'dist/github-pages'}}});
  const dir = resolve(values.build), html = readFileSync(resolve(dir,'index.html'),'utf8');
  const config = hostingFor(html.match(/name="atlas-host" content="(sites|staging|production)"/)?.[1] ?? 'sites');
  const base = new URL(config.web+'/').pathname;
  const src = html.match(/id="atlas-shell" src="([^"]+\.js)"/)?.[1];
  assert.ok(src?.startsWith(base+'_expo/'),'Use a processed Pages export matching src/publicConfig.json');
  const file = resolve(dir,src.slice(base.length));
  assert.ok(file.startsWith(dir+sep) && statSync(file).isFile());
  const server=exportServer(dir,base);
  await new Promise((done,fail)=>server.once('error',fail).listen(0,'127.0.0.1',done));
  let browser;
  try {
    browser=await chromium.launch({channel:'chrome'});
    const url=new URL(base,'http://127.0.0.1:'+server.address().port);
    const sources=sourceIndex(u=>u.origin===url.origin && u.pathname===src ? file : undefined);
    console.log('Chrome',browser.version(),basename(file),gzipSync(readFileSync(file)).length,'bytes gzip',
      sources.script(new URL(src,url).href)?.map ? 'with source map' : 'using generated lines');
    console.log('390 × 844, DPR 3, 1.6 Mbit/s, 150 ms, 4× CPU. Diagnostic only. Times in ms from navigation.');
    const runs=[];
    for (let i=1;i<=3;i++) {
      const {data}=await load(browser,url,basename(file));
      runs.push(data);
      console.log('Cold',i,JSON.stringify(timings(data)));
    }
    const median=medians(runs.map(run=>run.metrics));
    console.log('Independent medians',JSON.stringify(median));
    const middle=runs.find(run=>run.metrics.usable===median.usable);
    console.log('Requests started by usability in cold run',runs.indexOf(middle)+1,'(first/end are response times)');
    for (const row of middle.network) console.log(JSON.stringify(row));
    console.log('Separate instrumented run. Categories can overlap. Long tasks are [start, duration].');
    const {data,trace}=await load(browser,url,basename(file),true);
    console.log('Profile',JSON.stringify(timings(data)));
    for (const [name,value] of Object.entries(breakdown(data,trace,sources))) console.log(name,JSON.stringify(value));
  } finally {
    await browser?.close();
    server.close();
  }
}

if (wall) await main();
