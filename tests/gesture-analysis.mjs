import {inputType, topSelf} from './gesture-sources.mjs';
import {releaseWindowMs, summarizeTrace} from './smooth-trace.mjs';
import {pinchDiagnostics} from './pinch-diagnostics.mjs';

export const costs = ['event', 'script', 'style', 'layout', 'layerize', 'paint', 'raster', 'commit', 'compositor'];
const groups = {
  EventDispatch: 'event', FunctionCall: 'script', EvaluateScript: 'script', RunMicrotasks: 'script',
  FireAnimationFrame: 'script', TimerFire: 'script', 'v8.callFunction': 'script',
  UpdateLayoutTree: 'style', RecalculateStyles: 'style', Layout: 'layout', Layerize: 'layerize',
  PrePaint: 'paint', Paint: 'paint', PaintImage: 'paint', Commit: 'commit',
};
const ms = us => Math.round(us / 10) / 100;
const data = e => e.args?.data ?? e.args?.beginData ?? {};
const type = e => data(e).type;
const thread = e => e.pid + '/' + e.tid;

function spansOf(events) {
  const stacks = new Map(), spans = [];
  for (const e of events) {
    if (e.ph === 'X' && e.dur >= 0) spans.push(e);
    if (e.ph === 'B') {
      if (!stacks.has(thread(e))) stacks.set(thread(e), []);
      stacks.get(thread(e)).push(e);
    }
    if (e.ph === 'E') {
      const begin = stacks.get(thread(e))?.pop();
      if (begin) spans.push({...begin, dur: e.ts - begin.ts, args: {...begin.args, ...e.args}});
    }
  }
  return spans.sort((a, b) => a.ts - b.ts || b.dur - a.dur);
}

function inputWindow(spans, wheel) {
  const dispatch = spans.filter(e => e.name === 'EventDispatch');
  const first = dispatch.find(e => wheel ? type(e) === 'wheel' : /^(pointerdown|touchstart)$/.test(type(e)));
  const last = dispatch.findLast(e => first && thread(e) === thread(first) &&
    (wheel ? type(e) === 'wheel' : /^(pointerup|touchend)$/.test(type(e))));
  if (!first || !last || last.ts <= first.ts) throw Error('Chrome did not trace the full input stream');
  if (wheel && last.ts - first.ts < 1e6) throw Error('Wheel delivery shorter than one second');
  return {pid: first.pid, tid: first.tid, start: first.ts, end: last.ts + last.dur};
}

function frameCuts(events, {pid, start, end}) {
  const times = new Set(), draws = new Set(), pipeline = new Map();
  for (const e of events) {
    if (e.pid !== pid || e.ts < start || e.ts >= end || e.ph === 'E') continue;
    const info = e.args?.chrome_frame_reporter;
    if (info?.frame_sequence != null && /PRESENTED|DROPPED/.test(info.state)) {
      const key = [info.layer_tree_host_id, info.frame_source, info.frame_sequence].join('/');
      if (!pipeline.has(key)) pipeline.set(key, e.ts);
    }
    if (e.cat && !e.cat.includes('devtools.timeline.frame')) continue;
    if (e.name === 'BeginFrame') times.add(e.ts);
    if (e.name === 'DrawFrame' || e.name === 'DroppedFrame') draws.add(e.ts);
  }
  if (!times.size && !draws.size && !pipeline.size) throw Error('No renderer frame boundaries in input window');
  const cuts = [...new Set([start, ...(times.size ? times : draws.size ? draws : pipeline.values()), end])];
  return {cuts, clock: times.size ? 'BeginFrame' : draws.size ? 'DrawFrame/DroppedFrame' : 'PipelineReporter'};
}

function frameAt(cuts, ts) {
  let lo = 0, hi = cuts.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (cuts[mid] <= ts) lo = mid;
    else hi = mid;
  }
  return lo;
}

function distribute(frames, cuts, from, to, category) {
  const col = costs.indexOf(category);
  for (let i = frameAt(cuts, from); i < frames.length && cuts[i] < to; i++) {
    frames[i].time[col] += Math.min(to, cuts[i + 1]) - Math.max(from, cuts[i]);
  }
}

// On one thread count each microsecond once, charging nested rendering to
// its inner phase. Event includes its JS, script is JS outside dispatch.
// Parallel raster workers can legitimately sum to more than one frame.
function chargeThread(intervals, frames, cuts) {
  const stack = [];
  let cursor = cuts[0];
  function advance(to) {
    while (stack.length && cursor < to) {
      const {end, category} = stack.at(-1);
      const next = Math.min(to, end);
      if (next > cursor) distribute(frames, cuts, cursor, next, category);
      cursor = Math.max(cursor, next);
      if (cursor >= end) stack.pop();
    }
    cursor = to;
  }
  for (const interval of intervals) {
    advance(interval.start);
    stack.push(interval);
  }
  advance(cuts.at(-1));
}

function intern() {
  const values = [], indices = new Map();
  return {values, id(value) {
    const key = JSON.stringify(value);
    if (!indices.has(key)) { indices.set(key, values.length); values.push(value); }
    return indices.get(key);
  }};
}

function appendDispatch(series, callbackIds) {
  const prev = series.at(-1);
  if (prev && prev[1].length === callbackIds.length && callbackIds.every((id, i) => prev[1][i] === id)) prev[0]++;
  else series.push([1, callbackIds]);
}

// mainTaskMs in the gap table is a union of RunTask spans. Keep the
// individual tasks and what ran inside them before discarding the raw trace.
function taskDetails(main, start, end, diagnosis, timeline, listeners, profile, sources) {
  const tasks = [];
  for (const e of main) {
    if (!e.dur || !/RunTask$/.test(e.name)) continue;
    const parent = tasks.at(-1);
    if (parent && e.ts + e.dur <= parent.ts + parent.dur) continue;
    tasks.push(e);
  }
  const name = e => {
    const args = e.args ?? {};
    const site = args.src_func ?? args.task_queue_name ?? (typeof args.src_file === 'string' && args.src_file.split(/[\\/]/).at(-1));
    return site ? e.name + ' ' + site : e.name;
  };
  function describe(task, from, to) {
    const a = Math.max(from, task.ts), b = Math.min(to, task.ts + task.dur);
    const phases = new Map(), dispatch = [];
    let until = a;
    for (const e of main) {
      if (e.ts >= b) break;
      if (e.ts + e.dur <= a || !e.dur || e.ts < task.ts || e.ts + e.dur > task.ts + task.dur) continue;
      if (e.name === 'EventDispatch') {
        dispatch.push([type(e), ms(Math.min(b,e.ts+e.dur) - Math.max(a,e.ts)), listeners.get(e) ?? []]);
      }
      if (!groups[e.name] || e.ts + e.dur <= until) continue;
      // Charge an enclosing event once. Its listener, style and layout
      // descendants cannot add the same time again.
      const next = Math.min(b, e.ts + e.dur);
      phases.set(e.name, (phases.get(e.name) ?? 0) + next - Math.max(e.ts, until));
      until = next;
    }
    // Chrome can name every task simply RunTask. Keep the sampled leaf
    // sites within this overlap separately from observed dispatch nesting.
    return {name:name(task), atMs:ms(task.ts-start), durationMs:ms(task.dur), overlapMs:ms(b-a),
      phases:Object.fromEntries([...phases].map(([k,v]) => [k,ms(v)])), dispatch,
      selfMs:profile.endTime > a && profile.startTime < b ? topSelf(profile,a,b,sources,5) : []};
  }
  const ranked = (a,b) => tasks.filter(t => t.ts < b && t.ts+t.dur > a)
    .sort((x,y) => Math.min(b,y.ts+y.dur) - Math.max(a,y.ts) - (Math.min(b,x.ts+x.dur) - Math.max(a,x.ts)));
  const shown = timeline?.filter(f => f.ok) ?? [];
  const gaps = (diagnosis?.gaps ?? []).map((row,i) => ({row,i})).filter(x => x.row[3] > 0)
    .sort((a,b) => b.row[3] - a.row[3]).slice(0,3).map(({row,i}) => {
      const a = shown[i].ts, b = shown[i+1].ts, matches = ranked(a,b);
      return {fromMs:row[0], toMs:row[1], totalMs:row[3], count:matches.length,
        largest:matches.slice(0,3).map(task => describe(task,a,b))};
    });
  const through = end + releaseWindowMs * 1000;
  const release = ranked(end,through).slice(0,2).map(task => describe(task,end,through));
  const contact = tasks.find(t=>t.ts <= start && t.ts+t.dur > start);
  return {gaps, release, contact:contact && describe(contact,contact.ts,contact.ts+contact.dur)};
}

// Keep instant invalidation records too. They don't have a duration and
// disappear from the span and frame tables, especially before pointerdown.
function onset(events, spans, {pid,tid,start,end}, nodes, owners, changes, locate) {
  const move = spans.find(e=>e.pid===pid && e.tid===tid && e.ts>=start && e.ts<end &&
    e.name==='EventDispatch' && type(e)==='pointermove')?.ts ?? end;
  const phases = {before:new Map(),press:new Map(),moving:new Map()};
  const nodeName = id => id ? nodes.get(Number(id)) ?? '#'+id : '';
  const add = (e,kind,target='',reason='',site='') => {
    const phase = e.ts<start ? phases.before : e.ts<move ? phases.press : phases.moving;
    const key = JSON.stringify([kind,target,reason,site]);
    const at = ms(e.ts-start);
    if (!phase.has(key)) phase.set(key,{kind,target,reason,site,first:at,count:0});
    const row = phase.get(key);
    row.last = at;
    row.count++;
    if (e.name==='RasterTask') {
      const d = e.args?.tileData ?? data(e), id = d.tileId ?? d.tile_id;
      if (id != null) (row.tiles ??= new Set()).add(JSON.stringify(id));
    }
  };
  for (const e of events) {
    if (e.pid!==pid || e.tid!==tid || e.ts>=end || e.ph==='E') continue;
    const d = data(e);
    const target = nodeName(d.nodeId ?? d.backendNodeId ?? d.node_id ?? e.args?.endData?.rootNode);
    if (/InvalidationTracking$/.test(e.name)) {
      const stack = d.stackTrace, frame = stack?.[0] ?? stack?.callFrames?.[0];
      const reason = [d.reason,d.property,d.changedAttribute,d.changedPseudo].filter(v=>typeof v==='string').join(' ');
      add(e,e.name.replace(/Tracking$/,''),target,reason,frame ? locate(frame) : '');
    } else if (e.name==='Paint' || e.name==='Layout') add(e,e.name,target);
    else if (e.name==='Animation' && /line-draw/.test(d.name ?? d.displayName)) add(e,'line-draw',target,e.ph);
  }
  for (const e of spans) {
    if (e.pid!==pid || e.ts>=end) continue;
    if (e.name==='RasterTask') {
      const d = e.args?.tileData ?? data(e), id = d.layerId ?? d.layer_id;
      add(e,'RasterTask',id==null ? '' : (id+' '+nodeName(owners.get(String(id)))).trim());
    } else if (e.tid===tid && /^(MajorGC|MinorGC|V8\.GC_.*)$/.test(e.name) && e.dur>=5000) {
      add(e,e.name,'',ms(e.dur)+' ms');
    }
  }
  const result = {firstMoveMs:move===end ? null : ms(move-start)};
  // CDP paint rectangles identify which surface was damaged even when
  // Chrome omits the tile owner. Their *receipt* times are approximate.
  const damage = changes.filter(c=>c.clip && c.ts<end &&
    nodeName(owners.get(c.ids[0])).includes('[data-map-layer]'));
  result.mapPaints = [...damage.filter(c=>c.ts<start).slice(-3), ...damage.filter(c=>c.ts>=start).slice(0,3)]
    .map(({ts,ids,clip:{x,y,width,height}})=>({receivedMs:ms(ts-start),layer:ids[0],rect:[x,y,width,height]}));
  for (const [phase,rows] of Object.entries(phases)) {
    // Bound high-cardinality pre-rolls, preferring the last causes ahead
    // of contact. Keep the tile and SVG evidence even with many labels.
    const ordered = [...rows.values()].sort((a,b)=>b.last-a.last);
    const important = r=>/RasterTask|GC|line-draw/.test(r.kind) || /svg|path|route|map-layer/.test(r.target);
    const subset = [...ordered.filter(important), ...ordered.filter(r=>!important(r))].slice(0,24);
    result[phase] = {omitted:rows.size-subset.length,rows:subset.sort((a,b)=>a.first-b.first)
      .map(({tiles,...r})=>tiles ? {...r,tiles:tiles.size} : r)};
  }
  return result;
}

function changed(e, frame) {
  // Only explicit backend node/layer ids, never the id of an unrelated
  // task, animation or frame. Chrome can omit attribution on some paints.
  const d = data(e), a = e.args ?? {};
  if (/InvalidationTracking|^Paint$|^ScrollLayer$|^Layout$|^UpdateLayer$|^UpdateLayoutTree$/.test(e.name)) {
    for (const id of [d.nodeId, d.backendNodeId, d.node_id, a.endData?.rootNode]) {
      if (Number(id) > 0) frame.nodes.add(Number(id));
    }
    for (const root of a.endData?.layoutRoots ?? []) if (root.nodeId) frame.nodes.add(root.nodeId);
  }
  if (/Layer|Paint|RasterTask/.test(e.name)) {
    for (const id of [d.layerId, a.layerId, a.tileData?.layerId, d.layer_id]) {
      if (id && Number(id) !== 0) frame.layers.add(String(id));
    }
  }
}

export function analyze({name, events, profile, sources, nodes = new Map(), layerChanges = [], layerOwners = new Map(), trees = []}) {
  events.sort((a, b) => a.ts - b.ts);
  const spans = spansOf(events);
  const window = inputWindow(spans, name === 'wheel');
  const {pid, tid, start, end} = window;
  const {cuts, clock} = frameCuts(events, window);
  const frames = cuts.slice(1).map(() => ({time: costs.map(() => 0), nodes: new Set(), layers: new Set(), calls: 0}));
  const callbacks = intern(), nodeSets = intern(), layerSets = intern();
  const dispatches = {}, dispatchFrames = {}, forced = [], threads = new Map(), compositor = new Set(), totals = {};
  // Dispatch times can be uneven even when CDP sends both contacts together.
  // Chrome does not always expose pointer IDs. Never infer pairs by index.
  const pinch = name === 'pinch' ? {moveMs: [], pointerIds: [], callbackMs: []} : undefined;
  const inside = e => e.pid === pid && e.ts >= start && e.ts < end;
  const urls = new Map(profile.nodes.filter(n => n.callFrame.url).map(n => [String(n.callFrame.scriptId), n.callFrame.url]));
  const locate = d => sources.locate({...d, url: d.url || urls.get(String(d.scriptId))}, true);
  for (const e of events) {
    if (e.pid !== pid) continue;
    if (e.name === 'thread_name' && e.args?.name === 'Compositor' || e.name === 'LayerTreeHostImpl::DrawLayers') compositor.add(e.tid);
    if (inside(e)) changed(e, frames[frameAt(cuts, e.ts)]);
  }
  for (const {ts, ids} of layerChanges) {
    if (ts < start || ts >= end) continue;
    const frame = frames[frameAt(cuts, ts)];
    for (const id of ids) frame.layers.add(id);
  }
  const nesting = [], dispatched = [];
  for (const e of spans) {
    if (e.pid !== pid || e.ts >= end || e.ts + e.dur <= start) continue;
    let category;
    if (e.tid === tid) {
      while (nesting.length && nesting.at(-1).until <= e.ts) nesting.pop();
      const parent = nesting.at(-1);
      const dispatch = e.name === 'EventDispatch' ? {event:e, type: type(e), calls: []} : parent?.dispatch;
      const isCall = e.name === 'FunctionCall';
      const call = isCall ? e : parent?.call;
      if (inside(e)) {
        const index = frameAt(cuts, e.ts);
        if (dispatch && e.name === 'EventDispatch' && inputType.test(dispatch.type)) {
          dispatched.push(dispatch);
          (dispatchFrames[dispatch.type] ??= []).push(index);
          if (pinch && dispatch.type === 'pointermove') {
            pinch.moveMs.push(ms(e.ts - start));
            pinch.pointerIds.push(data(e).pointerId ?? null);
          }
        }
        if (pinch && e.name === 'FireAnimationFrame') pinch.callbackMs.push(ms(e.ts - start));
        if (isCall) {
          frames[index].calls++;
          // Count entry from the browser into each listener. Nested JS
          // callbacks aren't additional native listeners for this event.
          if (dispatch && inputType.test(dispatch.type) && (!parent?.call || parent.dispatch !== dispatch)) {
            dispatch.calls.push(callbacks.id(locate(data(e))));
          }
        }
        if (e.name === 'Layout' || e.name === 'UpdateLayoutTree') {
          const stack = e.args?.beginData?.stackTrace ?? e.args?.data?.stackTrace;
          const site = stack?.[0] ?? stack?.callFrames?.[0];
          if (site || call) forced.push([index, e.name, ms(e.dur), site ? locate(site) : 'in ' + locate(data(call))]);
        }
      }
      if (e.dur > 0) nesting.push({until: e.ts + e.dur, dispatch, call});
      category = groups[e.name];
      if (category === 'script' && dispatch) category = 'event';
      if (category && inside(e)) totals[e.name] = (totals[e.name] || 0) + 1;
    } else if (e.name === 'RasterTask' || e.name === 'RasterizerTaskImpl::RunOnWorkerThread') {
      category = 'raster';
    } else if (compositor.has(e.tid) && (e.cat?.split(',').includes('cc') || /RunTask$|^DrawFrame$|^LayerTreeHostImpl::/.test(e.name))) {
      category = 'compositor';
    }
    if (!category || !e.dur) continue;
    if (!threads.has(e.tid)) threads.set(e.tid, []);
    threads.get(e.tid).push({start: Math.max(start, e.ts), end: Math.min(end, e.ts + e.dur), category});
  }
  for (const {type, calls} of dispatched) appendDispatch(dispatches[type] ??= [], calls);
  for (const intervals of threads.values()) chargeThread(intervals, frames, cuts);
  const nodeNames = {}, layerNames = {};
  const rows = frames.map(({time, nodes: ids, layers, calls}, i) => {
    for (const id of layers) {
      const owner = layerOwners.get(id);
      if (owner) layerNames[id] = nodes.get(owner) ?? '#' + owner;
    }
    for (const id of ids) if (nodes.has(id)) nodeNames[id] = nodes.get(id);
    return [ms(cuts[i + 1] - cuts[i]), ...time.map(ms), calls,
      nodeSets.id([...ids].sort((a,b) => a-b)), layerSets.id([...layers].sort())];
  });
  // Use the gate's presentation counter without inserting marks in the page.
  const timeline = pinch ? [] : undefined;
  const stats = summarizeTrace([{name: 'atlas:start', pid, tid, ts: start}, ...events, {name: 'atlas:end', pid, tid, ts: end}], undefined, timeline);
  if (!stats.presented) throw Error('No frames presented for ' + name);
  const diagnosis = pinch && pinchDiagnostics({window, events, spans, timeline, source:stats.frameSource, trees, nodes, compositor});
  if (diagnosis) {
    diagnosis.afterRelease = stats.afterRelease;
    diagnosis.afterReleaseSelfMs = profile.endTime > end ? topSelf(profile, end, end + releaseWindowMs * 1000, sources, 5) : [];
  }
  const tasks = (pinch || name === 'map drag') ? taskDetails(
    spans.filter(e => e.pid === pid && e.tid === tid), start, end, diagnosis, timeline,
    new Map(dispatched.map(d => [d.event,d.calls.map(id => callbacks.values[id])])), profile, sources) : undefined;
  if (tasks) tasks.onset = onset(events,spans,window,nodes,layerOwners,layerChanges,locate);
  return {ms: ms(end - start), fps: +stats.fps.toFixed(2), presented: stats.presented, dropped: stats.dropped,
    diagnosis, tasks,
    clock, totals, pinch, frames: rows, nodeSets: nodeSets.values, layerSets: layerSets.values, nodeNames, layerNames,
    callbacks: callbacks.values, dispatches, dispatchFrames, forced, selfMs: topSelf(profile, start, end, sources)};
}
