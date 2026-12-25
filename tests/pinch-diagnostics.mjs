import {releaseWindowMs} from './smooth-trace.mjs';

const ms = us => Math.round(us / 10) / 100;
const range = values => values.length ? [Math.min(...values), Math.max(...values)] : null;
const overlaps = (e,a,b) => e.ts < b && e.ts + e.dur > a;

// Spans arrive sorted. Union nested tasks on each thread, then add the
// thread times. Parallel workers can exceed the elapsed time of a gap.
function work(spans, a, b) {
  const until = new Map();
  let us = 0;
  for (const e of spans) {
    if (e.ts >= b) break;
    const key = e.pid + '/' + e.tid;
    const end = Math.min(b, e.ts + e.dur), from = Math.max(e.ts, until.get(key) ?? a);
    if (end <= from) continue;
    us += end - from;
    until.set(key, end);
  }
  return ms(us);
}

function scale(layer) {
  const m = layer.transform;
  return m ? +Math.hypot(m[0], m[1], m[2]).toFixed(4) : 1;
}

function layerStats(trees, nodes, start, end) {
  const initial = trees.findLast(t => t.ts <= start);
  const samples = trees.filter(t => t.ts > start && t.ts < end);
  if (initial) samples.unshift(initial);
  const maps = [], markers = [], counts = [], markerCounts = [];
  for (const {layers} of samples) {
    counts.push(layers.length);
    const before = markers.length;
    for (const layer of layers) {
      const owner = nodes.get(layer.backendNodeId);
      if (owner?.includes('[data-map-layer]')) maps.push(layer);
      if (owner?.includes('[data-marker]')) markers.push(layer);
    }
    markerCounts.push(markers.length - before);
  }
  return {samples:samples.length, layerCount:range(counts), markerLayerCount:range(markerCounts),
    mapSizes:[...new Set(maps.map(l => l.width + 'x' + l.height))],
    mapPaintCounts:range(maps.map(l => l.paintCount).filter(Number.isFinite)),
    mapScale:range(maps.map(scale)), markerScale:range(markers.map(scale))};
}

function tileId(e) {
  const data = e.args?.tileData ?? e.args?.data;
  const id = data?.tileId ?? data?.tile_id;
  return id == null ? undefined : JSON.stringify([data.layerId, id]);
}

export const gapColumns = ['fromMs','toMs','dropped','mainTaskMs','compositorMs','rasterWorkerMs','rasterTasks',
  'newTileIds','gpuMainMs','drawMs','mapScale'];

// Preserve the gaps between the gate's actual frame markers. Never equate
// a BeginFrame, a JS callback or GPU-process CPU time with a presentation.
export function pinchDiagnostics({window:{pid,tid,start,end}, events, spans, timeline, source, trees, nodes, compositor}) {
  const render = spans.filter(e => e.pid === pid);
  const main = render.filter(e => e.tid === tid);
  const tasks = main.filter(e => /RunTask$/.test(e.name));
  const gpuMain = new Set(events.filter(e => e.name === 'thread_name' && e.args?.name === 'CrGpuMain')
    .map(e => e.pid + '/' + e.tid));
  const gpu = spans.filter(e => gpuMain.has(e.pid + '/' + e.tid) && e.dur > 0);
  const comp = render.filter(e => compositor.has(e.tid) && (/RunTask$/.test(e.name) || e.cat?.split(',').includes('cc')));
  const draws = spans.filter(e => e.name === 'DirectRenderer::DrawFrame');
  const raster = render.filter(e => e.name === 'RasterTask' || e.name === 'RasterizerTaskImpl::RunOnWorkerThread');
  const rasterTasks = raster.filter(e => e.name === 'RasterTask' && overlaps(e,start,end));
  const tiles = new Set(), firstSeen = [];
  for (const e of rasterTasks) {
    const id = tileId(e);
    if (id == null || tiles.has(id)) continue;
    tiles.add(id);
    firstSeen.push(e.ts);
  }
  const firstLift = main.find(e => e.ts >= start && e.ts < end && e.name === 'EventDispatch' && e.args?.data?.type === 'pointerup');
  const through = end + releaseWindowMs * 1000;
  const layouts = main.filter(e => e.name === 'Layout' && e.ts >= start && e.ts < through)
    .map(e => [ms(e.ts - start), ms(e.dur)]);
  const shown = timeline.filter(f => f.ok).map(f => f.ts);
  const gaps = [];
  for (let i = 1; i < shown.length; i++) {
    const a = shown[i-1], b = shown[i];
    const layer = trees.findLast(t => t.ts <= b)?.layers.find(l => nodes.get(l.backendNodeId)?.includes('[data-map-layer]'));
    gaps.push([ms(a-start), ms(b-start), timeline.filter(f => !f.ok && f.ts >= a && f.ts < b).length,
      tasks.length ? work(tasks,a,b) : null, compositor.size ? work(comp,a,b) : null,
      work(raster,a,b), rasterTasks.filter(e => e.ts >= a && e.ts < b).length,
      tiles.size ? firstSeen.filter(ts => ts >= a && ts < b).length : null,
      gpu.length ? work(gpu,a,b) : null, draws.length ? work(draws,a,b) : null, layer ? scale(layer) : null]);
  }
  return {source, firstLiftMs:firstLift ? ms(firstLift.ts-start) : null, layouts,
    mainTaskMs:tasks.length ? work(tasks,start,end) : null, gpuMainMs:gpu.length ? work(gpu,start,end) : null,
    drawMs:draws.length ? work(draws,start,end) : null, rasterTasks:rasterTasks.length,
    tileIds:tiles.size || null, rasterWorkerMs:work(raster,start,end),
    ...layerStats(trees,nodes,start,end), gapColumns, gaps};
}
