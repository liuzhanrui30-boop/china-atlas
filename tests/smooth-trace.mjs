// Trace timestamps and durations are in microseconds. Only count events inside
// the touch interval. A requestAnimationFrame callback isn't a presented frame.
function median(values) {
  const sorted = values.slice().sort((a, b) => a - b), mid = sorted.length >> 1;
  return sorted.length ? (sorted[mid] + sorted[(sorted.length - 1) >> 1]) / 2 : null;
}

export function summarizeTrace(events) {
  const marker = events.find(e => e.name === 'atlas:start');
  const start = marker?.ts;
  const end = events.find(e => e.name === 'atlas:end')?.ts;
  if (!(end > start)) throw Error('Touch markers missing from Chrome trace');
  const inGesture = e => e.ts >= start && e.ts < end;
  const seconds = (end - start) / 1e6;
  // Chrome emits both complete events and begin/end pairs depending on the tracing backend.
  const draws = new Map(), stacks = new Map();
  const presentations = new Map(), drawn = new Set(), missed = new Set();
  for (const e of events) {
    const thread = e.pid + '/' + e.tid;
    if (e.ph === 'B') {
      if (!stacks.has(thread)) stacks.set(thread, []);
      stacks.get(thread).push(e);
    }
    const begin = e.ph === 'E' ? stacks.get(thread)?.pop() : e;
    if (begin && inGesture(begin) && (e.ph === 'X' || e.ph === 'E')) {
      const duration = e.ph === 'X' ? e.dur : e.ts - begin.ts;
      if (duration > 0 && ['DirectRenderer::DrawFrame', 'Display::DrawAndSwap', 'LayerTreeHostImpl::DrawLayers'].includes(begin.name)) {
        if (!draws.has(begin.name)) draws.set(begin.name, []);
        draws.get(begin.name).push(duration / 1000);
      }
    }
    // Other tabs and the browser UI can submit their own frames to Viz.
    if (!inGesture(e) || (marker.pid != null && e.pid !== marker.pid)) continue;
    // PipelineReporter records the final presentation outcome of each BeginFrame.
    const info = e.args?.chrome_frame_reporter;
    if (info && info.frame_sequence != null && /PRESENTED|DROPPED/.test(info.state)) {
      const key = [info.layer_tree_host_id, info.frame_source, info.frame_sequence].join('/');
      if (/PRESENTED/.test(info.state) || !presentations.has(key)) presentations.set(key, /PRESENTED/.test(info.state));
    }
    if ((e.name === 'DrawFrame' || e.name === 'DroppedFrame') && (!e.cat || e.cat.includes('devtools.timeline.frame'))) {
      const key = e.args?.frameSeqId ?? e.args?.data?.frameSeqId ?? e.ts;
      (e.name === 'DrawFrame' ? drawn : missed).add(key);
    }
  }
  const frames = [...presentations.values()];
  const presented = frames.length ? frames.filter(Boolean).length : drawn.size;
  const dropped = frames.length ? frames.length - presented : missed.size;
  const drawEvent = ['DirectRenderer::DrawFrame', 'Display::DrawAndSwap', 'LayerTreeHostImpl::DrawLayers'].find(name => draws.has(name));
  return {seconds, presented, dropped, fps: presented / seconds,
    frameSource: frames.length ? 'PipelineReporter' : 'DevTools DrawFrame/DroppedFrame',
    drawEvent, drawMs: median(draws.get(drawEvent) ?? []), samples: draws.get(drawEvent)?.length ?? 0};
}
