// Installed before React starts. Metro minifies names, so match props. A
// subtree can be reused with a stale PerformedWork bit, or cloned with no
// work on the component itself. Count only a new current fiber with the bit.
export function installCommitProbe(host = window) {
  const state = host.atlasTest ??= {};
  state.commits = state.explore = 0;
  let previousMap, previousExplore;
  host.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {},
    onCommitFiberRoot(_renderer, root) {
      const stack = [root.current];
      while (stack.length) {
        const fiber = stack.pop(), props = fiber.memoizedProps;
        if (props?.memory && props.onTemplate && props.onGuide && props.onFavorite) {
          if (fiber !== previousExplore && (fiber.flags & 1)) {
            state.explore++;
            state.lastExplore = host.performance.now();
          }
          previousExplore = fiber;
        }
        if (props?.camera && props.memory && props.onRegion && props.onCity && props.full) {
          if (fiber !== previousMap && (fiber.flags & 1)) state.commits++;
          previousMap = fiber;
          return;
        }
        if (fiber.sibling) stack.push(fiber.sibling);
        if (fiber.child) stack.push(fiber.child);
      }
    },
  };
}

// PerformanceObserver uses milliseconds. Keep the full task duration, even
// when only part of a task overlaps the gesture or the release window.
export const releaseWindowMs = 700;
export const repeatCount = 3;

export function taskWindow(tasks, start, end) {
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) throw Error('Missing gesture interval');
  const observed = tasks.filter(([t, ms]) => t < end + releaseWindowMs && t + ms > start);
  return {
    taskDurationsMs: observed.map(([, ms]) => ms),
    longTasks: observed.filter(([, ms]) => ms > 80)
      .map(([t, ms]) => ({ms, fromStartMs: t - start, fromReleaseMs: t - end})),
  };
}

// A burst in one repeat counts once. Different gestures and builds never
// share strikes. A missing observation cannot stand in for a clean repeat.
export function repeatedLongTasks(runs) {
  if (runs.length !== repeatCount) throw Error('Expected three gesture runs');
  const names = new Set(runs.flatMap(run => Object.keys(run.gestures)));
  if (!names.size) throw Error('Missing gesture measurements');
  const failures = [];
  for (const name of names) {
    const repeats = [];
    runs.forEach(({gestures}, index) => {
      const tasks = gestures[name]?.longTasks;
      if (!Array.isArray(tasks)) throw Error('Missing repeat ' + (index + 1) + ' of ' + name);
      if (tasks.length) repeats.push(index + 1);
    });
    if (repeats.length >= 2) failures.push({name, repeats});
  }
  return failures;
}

// Require complete measurements even for gestures without an FPS target.
const requiredGestures = new Set(['map drag', 'map across panel', 'zoomed map drag', 'zoomed mouse drag',
  'Discover scroll', 'city scroll', 'city rail', 'pinch', 'wheel']);
export function frameGate(runs) {
  if (runs.length !== repeatCount) throw Error('Expected three gesture runs');
  const lowBaselines = [];
  for (let i = 0; i < repeatCount; i++) {
    if (runs[i]?.repeat !== i + 1) throw Error('Missing gesture run ' + (i + 1));
    const fps = runs[i].reference?.fps;
    if (!Number.isFinite(fps) || fps <= 0) throw Error('Missing plain layer frame rate in run ' + (i + 1));
    if (fps < 57) lowBaselines.push({repeat: i + 1, fps});
  }
  const names = new Set([...requiredGestures, ...runs.flatMap(run => Object.keys(run.gestures))]);
  const gestures = [];
  for (const name of names) {
    const rates = runs.map(({gestures}, index) => {
      const fps = gestures[name]?.fps;
      if (!Number.isFinite(fps) || fps < 0) throw Error('Missing frame rate in run ' + (index + 1) + ' of ' + name);
      return fps;
    });
    const medianFps = median(rates), lowestFps = Math.min(...rates);
    const required = requiredGestures.has(name);
    gestures.push({name, medianFps, lowestFps, requirement: required ? 'required' : 'recorded, not required',
      belowTarget: required ? medianFps < 50 || lowestFps < 40 : null});
  }
  const status = lowBaselines.length ? 'inconclusive' : gestures.some(g => g.belowTarget) ? 'fail' : 'pass';
  return {status, lowBaselines, gestures};
}

export function smoothExitCode(frames, failures) {
  if (failures.length || frames.status === 'fail') return 1;
  return frames.status === 'inconclusive' ? 2 : 0;
}

// The new SVG has an overscan margin. Convert viewBox displacement back to
// CSS pixels using its actual width, so the same test works on both builds.
export function panPixels(before, after, width) {
  const [x, y, w] = before.split(/[,\s]+/).map(Number);
  const [nextX, nextY, nextW] = after.split(/[,\s]+/).map(Number);
  if (!(w > 0 && width > 0 && Math.abs(w - nextW) < .001)) return null;
  return {x: (x - nextX) * width / w, y: (y - nextY) * width / w};
}

// DOMSnapshot groups nodes painted together under one paint order. This is
// a panel-specific measure of paint complexity, not a Blink paint chunk count.
export function panelPaint(documents, strings) {
  for (const {nodes, layout} of documents) {
    if (!layout.paintOrders || !nodes.attributes || !nodes.parentIndex) continue;
    const root = nodes.attributes.findIndex(attrs => attrs.some((key, i) => !(i % 2) && strings[key] === 'data-detents'));
    if (root < 0) continue;
    const descendants = new Set([root]), orders = new Set();
    for (let i = root + 1; i < nodes.parentIndex.length; i++) {
      if (descendants.has(nodes.parentIndex[i])) descendants.add(i);
    }
    let layoutNodes = 0;
    layout.nodeIndex.forEach((index, i) => {
      if (!descendants.has(index)) return;
      layoutNodes++;
      if (layout.paintOrders[i] > 0) orders.add(layout.paintOrders[i]);
    });
    return {layoutNodes, paintOrders: orders.size};
  }
  return null;
}

// Trace timestamps and durations are in microseconds. Only count frames
// inside the gesture. A requestAnimationFrame callback isn't a presented frame.
function median(values) {
  const sorted = values.slice().sort((a, b) => a - b), mid = sorted.length >> 1;
  return sorted.length ? (sorted[mid] + sorted[(sorted.length - 1) >> 1]) / 2 : null;
}

export function summarizeTrace(events, shadowNodes, timeline) {
  const marker = events.find(e => e.name === 'atlas:start');
  const start = marker?.ts;
  // Wheel acknowledgements and actual delivery can arrive in either order.
  // Both are marked on the same renderer thread. Use the later boundary.
  const end = events.findLast(e => e.name === 'atlas:end')?.ts;
  if (!(end > start)) throw Error('Gesture markers missing from Chrome trace');
  const lift = events.find(e => e.name === 'atlas:lift')?.ts ?? end;
  let shadowPaints = 0, rasterTasks = 0, rasterMs = 0;
  const inGesture = e => e.ts >= start && e.ts < end;
  const seconds = (end - start) / 1e6;
  // Chrome emits both complete events and begin/end pairs depending on the tracing backend.
  const draws = new Map(), stacks = new Map();
  const presentations = new Map(), drawn = new Map(), missed = new Map();
  const totals = () => Object.fromEntries(['Layerize', 'Commit', 'Paint', 'Layout', 'FunctionCall', 'EventDispatch', 'computeIntersections']
    .map(name => [name, {count: 0, ms: 0}]));
  const main = totals(), afterRelease = totals();
  const dispatched = {pointermove: 0, touchmove: 0, mousemove: 0, wheel: 0};
  let largestLayout = null, pointerUpMs = null;
  for (const e of events) {
    // Label layout can change at pointerup, before the touchend marker.
    if (shadowNodes && e.name === 'Paint' && e.pid === marker.pid && e.tid === marker.tid &&
      e.ts >= start && e.ts < lift && shadowNodes.has(e.args?.data?.nodeId)) shadowPaints++;
    const thread = e.pid + '/' + e.tid;
    if (e.ph === 'B') {
      if (!stacks.has(thread)) stacks.set(thread, []);
      stacks.get(thread).push(e);
    }
    const begin = e.ph === 'E' ? stacks.get(thread)?.pop() : e;
    if (begin && begin.ts >= start && begin.ts < end + releaseWindowMs * 1000 && (e.ph === 'X' || e.ph === 'E')) {
      const duration = e.ph === 'X' ? e.dur : e.ts - begin.ts;
      if (begin.pid === marker.pid && inGesture(begin) && begin.name === 'RasterTask' && duration > 0) {
        rasterTasks++;
        rasterMs += (Math.min(end, begin.ts + duration) - begin.ts) / 1000;
      }
      // Count renderer main-thread spans only. The compositor and GPU can
      // both emit a Commit on different threads. Keep release work separate.
      if (begin.pid === marker.pid && begin.tid === marker.tid && Number.isFinite(duration) && duration >= 0) {
        const key = /computeIntersections$/i.test(begin.name) ? 'computeIntersections' : begin.name;
        if (Object.hasOwn(main, key)) {
          const total = (inGesture(begin) ? main : afterRelease)[key];
          total.count++;
          total.ms += duration / 1000;
        }
        const type = begin.args?.data?.type;
        if (inGesture(begin) && key === 'EventDispatch' && Object.hasOwn(dispatched, type)) dispatched[type]++;
      }
      if (begin.pid === marker.pid && begin.tid === marker.tid && duration > 0) {
        if (begin.name === 'Layout' && duration / 1000 > (largestLayout?.ms ?? 0)) {
          const {dirtyObjects, totalObjects, partialLayout} = begin.args?.beginData ?? {};
          largestLayout = {ms: duration / 1000, fromStartMs: (begin.ts - start) / 1000, dirtyObjects, totalObjects, partialLayout};
        }
        if (begin.name === 'EventDispatch' && begin.args?.data?.type === 'pointerup') {
          pointerUpMs = Math.max(pointerUpMs ?? 0, duration / 1000);
        }
      }
      if (inGesture(begin) && duration > 0 && ['DirectRenderer::DrawFrame', 'Display::DrawAndSwap', 'LayerTreeHostImpl::DrawLayers'].includes(begin.name)) {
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
      const ok = /PRESENTED/.test(info.state);
      if (ok || !presentations.has(key)) presentations.set(key, {ts:e.ts, ok});
    }
    if ((e.name === 'DrawFrame' || e.name === 'DroppedFrame') && (!e.cat || e.cat.includes('devtools.timeline.frame'))) {
      const key = e.args?.frameSeqId ?? e.args?.data?.frameSeqId ?? e.ts;
      const seen = e.name === 'DrawFrame' ? drawn : missed;
      if (!seen.has(key)) seen.set(key, {ts:e.ts, ok:seen === drawn});
    }
  }
  const frames = [...presentations.values()];
  // Optional diagnostic timestamps use the same renderer, deduplication
  // and source as the gate. These are trace markers, not display scanout.
  if (timeline) timeline.push(...(frames.length ? frames : [...drawn.values(), ...missed.values()]).sort((a,b) => a.ts - b.ts));
  const presented = frames.length ? frames.filter(f => f.ok).length : drawn.size;
  const dropped = frames.length ? frames.length - presented : missed.size;
  const drawEvent = ['DirectRenderer::DrawFrame', 'Display::DrawAndSwap', 'LayerTreeHostImpl::DrawLayers'].find(name => draws.has(name));
  return {seconds, presented, dropped, fps: presented / seconds, rasterTasks, rasterMs, main, afterRelease, dispatched, largestLayout, pointerUpMs,
    shadowNodes: shadowNodes?.size, shadowPaints: shadowNodes ? shadowPaints : undefined,
    frameSource: frames.length ? 'PipelineReporter' : 'DevTools DrawFrame/DroppedFrame',
    drawEvent, drawMs: median(draws.get(drawEvent) ?? []), samples: draws.get(drawEvent)?.length ?? 0};
}
