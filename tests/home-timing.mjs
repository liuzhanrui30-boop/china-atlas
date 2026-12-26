// Shared by the cold speed gate and the separate CPU profiler. All timestamps
// use navigation as zero. Keep query strings and response contents out of reports.
import {basename} from 'node:path';

export const round = value => Number.isFinite(value) ? Math.round(value * 10) / 10 : null;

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

export function requests(session, url, includeExternal=false) {
  const rows = new Map();
  session.on('Network.requestWillBeSent',e=>{
    const location = new URL(e.request.url);
    const external=location.origin!==url.origin;
    if (!/^https?:$/.test(location.protocol) || external&&!includeExternal) return;
    rows.set(e.requestId,{
      name:external?'external':location.pathname === url.pathname ? 'document' : basename(location.pathname),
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
    if (row) Object.assign(row,{failed:e.errorText,end:e.timestamp});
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

export function snapshot() {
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

export function timings(run) {
  const {entry,metrics} = run;
  return {
    htmlEnd:run.network.find(r=>r.name==='document')?.end, parsed:round(run.parsed),
    entryStart:entry.start, entryFirst:entry.first, entryEnd:entry.end, entryLoaded:round(run.scriptLoad),
    domContentLoaded:round(run.domContentLoaded), firstCommit:round(run.firstCommit),
    readyCommit:round(run.readyCommit), mapCommit:round(run.mapCommit), bootRemoved:round(run.bootRemoved),
    usable:round(metrics.usable), firstPhoto:round(metrics.firstPhoto), lcp:round(metrics.lcp), cls:metrics.cls,
  };
}
