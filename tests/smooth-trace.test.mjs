import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisonRate, runBuilds, smoothOptions} from './smooth-browser.mjs';
import {frameGate, installCommitProbe, panelPaint, panPixels, repeatedLongTasks, smoothExitCode, summarizeTrace, taskWindow} from './smooth-trace.mjs';

test('a slowdown requires report-only and one finite CPU multiplier of at least one', () => {
  assert.throws(() => smoothOptions(['--slowdown','6']), /requires --report-only/);
  assert.throws(() => smoothOptions(['--report-only','--slowdown']), /slowdown/);
  for (const rate of ['', '0', '-2', '0.5', 'NaN', 'Infinity', '1e999', '6x', '6/old']) {
    assert.throws(() => smoothOptions(['--report-only','--slowdown='+rate]), /slowdown/);
  }
  assert.throws(() => smoothOptions(['--report-only','--slowdown','5','--slowdown','6']), /slowdown/);
  assert.equal(smoothOptions(['--','--slowdown=1','--report-only']).slowdown, 1);
});

test('comparison labels separate both exports, announce the rate first and preserve execution errors', async () => {
  const options = smoothOptions(['--report-only','--slowdown','6.5','--before','old','--build','new']);
  for (const result of [0,1,2]) {
    const output = [];
    const code = await runBuilds(options, async (...args) => { output.push(args); return result; }, s=>output.push(s));
    assert.equal(code,0);
    assert.match(output[0], /^comparison, not the gate .*6\.5×/);
    assert.deepEqual(output.slice(1), [['old','before-6.5x',true,6.5],['new','report-6.5x',true,6.5]]);
  }
  await assert.rejects(runBuilds(options, async () => { throw Error('Chrome disconnected'); }, ()=>{}), /disconnected/);
});

test('without slowdown the gate, before and regular reports retain their names and exit decisions', async () => {
  for (const result of [0,1,2]) {
    const runs = [];
    const measure = async (...args) => { runs.push(args); return result; };
    assert.equal(await runBuilds(smoothOptions(['--before','old']),measure,assert.fail),result);
    assert.equal(await runBuilds(smoothOptions(['--report-only']),measure,assert.fail),0);
    assert.deepEqual(runs,[['old','before',true,undefined],['dist/github-pages','after',false,undefined],
      ['dist/github-pages','report',true,undefined]]);
  }
});

test('the comparison rate survives each reference navigation without changing inputs or the gate session', async () => {
  const calls = [];
  const session = {send(method, params) { assert.equal(this,session); calls.push([method,params]); return 'ack'; }};
  const original = session.send;
  comparisonRate(session, smoothOptions([]).slowdown);
  assert.equal(session.send,original);
  comparisonRate(session, smoothOptions(['--report-only','--slowdown','8']).slowdown);
  const command = 'Emulation.setCPUThrottlingRate', gate = Object.freeze({rate:4});
  for (let i=0;i<4;i++) assert.equal(await session.send(command,gate),'ack');
  const input = {type:'touchStart',touchPoints:[]};
  await session.send('Input.dispatchTouchEvent',input);
  assert.deepEqual(calls.slice(0,4),Array.from({length:4},()=>[command,{rate:8}]));
  assert.equal(calls[4][1],input);
  assert.equal(gate.rate,4);
});

const start = {name: 'atlas:start', ts: 1000}, end = {name: 'atlas:end', ts: 1501000};
const frame = (frame_sequence, state) => ({name: 'PipelineReporter', ts: 2000, args: {chrome_frame_reporter: {frame_sequence, state}}});
test('the commit probe counts repeated alternating map renders and excludes child-only work', () => {
  const host = {performance};
  installCommitProbe(host);
  const {atlasTest: counts, __REACT_DEVTOOLS_GLOBAL_HOOK__: hook} = host;
  const memory = {}, handler = () => {};
  const props = {memory, camera: {}, full: {}, onRegion: handler, onCity: handler};
  const maps = [0, 1].map(() => ({flags: 1, memoizedProps: props}));
  const parent = {flags: 1, memoizedProps: {memory, onTemplate: handler, onGuide: handler, onFavorite: handler}};
  const commit = child => {
    parent.child = child;
    hook.onCommitFiberRoot(1, {current: {child: parent}});
  };
  for (let i = 0; i < 120; i++) {
    commit(maps[i % 2]);
    commit(maps[i % 2]); // Another part of the tree committed with this map reused.
  }
  assert.equal(counts.commits, 120);
  assert.equal(counts.explore, 1);
  maps[0].flags = 0;
  commit(maps[0]); // A child committed, but AtlasMap itself bailed out.
  assert.equal(counts.commits, 120);
  commit(maps[1]);
  assert.equal(counts.commits, 121);
});

test('panel paint orders count shared orders once and exclude map siblings and unpainted nodes', () => {
  const nodes = {parentIndex: [-1, 0, 0, 2, 3, 2, 0], attributes: [[], [0, 1], [1, 2], [], [], [], []]};
  const layout = {nodeIndex: [0, 1, 2, 3, 4, 5, 6], paintOrders: [1, 2, 3, 4, 4, 0, 5]};
  assert.deepEqual(panelPaint([{nodes, layout}], ['aria-label', 'data-detents', '']), {layoutNodes: 4, paintOrders: 2});
  assert.equal(panelPaint([{nodes, layout: {}}], []), null);
});

test('the gesture report counts each presentation once and measures compositor work in ms', () => {
  const report = summarizeTrace([start, frame(0, 'STATE_NO_UPDATE_DESIRED'), frame(1, 'STATE_PRESENTED_ALL'),
    frame(1, 'STATE_PRESENTED_ALL'), frame(2, 'STATE_PRESENTED_PARTIAL'), frame(3, 'STATE_DROPPED'),
    {name: 'DirectRenderer::DrawFrame', ph: 'X', ts: 2200, dur: 1200},
    {name: 'DirectRenderer::DrawFrame', ph: 'B', ts: 8100, tid: 7},
    {name: 'Other', ph: 'B', ts: 8200, tid: 6}, {ph: 'E', ts: 9900, tid: 7}, end,
    {name: 'DirectRenderer::DrawFrame', ph: 'X', ts: 1600000, dur: 90000}]);
  assert.equal(report.seconds, 1.5);
  assert.equal(report.presented, 2);
  assert.equal(report.dropped, 1);
  assert.equal(report.samples, 2);
  assert.equal(report.drawMs, 1.5);
});
test('older traces use DevTools frames and never substitute zero for missing draw measurements', () => {
  const report = summarizeTrace([start, {name: 'DrawFrame', ts: 0}, {name: 'DrawFrame', ts: 2000},
    {name: 'DroppedFrame', ts: 3000}, end]);
  assert.equal(report.presented, 1);
  assert.equal(report.dropped, 1);
  assert.equal(report.drawMs, null);
  assert.throws(() => summarizeTrace([]), /markers/);
});

test('Layerize and Commit counts and inclusive times belong to the gesture on the renderer main thread', () => {
  const main = {pid: 15, tid: 1};
  const report = summarizeTrace([{...start, ...main},
    {...main, ph: 'X', name: 'Layerize', ts: 2000, dur: 2250},
    {...main, ph: 'B', name: 'Layerize', ts: 5000},
    {...main, ph: 'X', name: 'Commit', ts: 5200, dur: 250},
    {...main, ph: 'E', ts: 8000},
    {...main, ph: 'B', name: 'Commit', ts: 8100},
    {...main, ph: 'E', ts: 9100},
    {...main, tid: 2, ph: 'X', name: 'Commit', ts: 10000, dur: 5555},
    {...main, pid: 18, ph: 'X', name: 'Layerize', ts: 3000, dur: 5555},
    end, {...main, ph: 'X', name: 'Commit', ts: end.ts, dur: 5555}]);
  assert.deepEqual(report.main.Layerize, {count: 2, ms: 5.25});
  assert.deepEqual(report.main.Commit, {count: 2, ms: 1.25});
  assert.deepEqual(report.afterRelease.Commit, {count: 1, ms: 5.555});
});

test('delivery counts distinguish pointer and touch events and include a late wheel delivery', () => {
  const event = (ts, type) => ({ph: 'X', name: 'EventDispatch', ts, dur: 200, args: {data: {type}}});
  const report = summarizeTrace([start, event(2600, 'pointermove'), event(2820, 'touchmove'),
    {ph: 'X', name: 'IntersectionObserverController::computeIntersections', ts: 3100, dur: 800},
    {...end, ts: 4000}, event(4300, 'wheel'), end, event(end.ts + 500, 'mousemove'),
    {ph: 'X', name: 'Layerize', ts: end.ts + 701000, dur: 600}]);
  assert.equal(report.seconds, 1.5);
  assert.deepEqual(report.dispatched, {pointermove: 1, touchmove: 1, mousemove: 0, wheel: 1});
  assert.deepEqual(report.main.computeIntersections, {count: 1, ms: .8});
  assert.deepEqual(report.afterRelease.EventDispatch, {count: 1, ms: .2});
  assert.equal(report.afterRelease.Layerize.count, 0);
});
test('a separate renderer or a graphics draw call cannot inflate the page frame rate', () => {
  const report = summarizeTrace([{...start, pid: 9}, {...frame(1, 'STATE_PRESENTED_ALL'), pid: 9},
    {...frame(2, 'STATE_PRESENTED_ALL'), pid: 8}, {...frame(3, 'STATE_DROPPED'), pid: 8}, end]);
  assert.equal(report.presented, 1);
  assert.equal(report.dropped, 0);
  const older = summarizeTrace([start, {name: 'DrawFrame', cat: 'viz', ts: 1200},
    {name: 'DrawFrame', cat: 'disabled-by-default-devtools.timeline.frame', ts: 1250}, end]);
  assert.equal(older.presented, 1);
});

test('an 81 ms task starting 699 ms after release counts even if still running when the window ends', () => {
  const tasks = [[0, 100], [19, 82], [100, 80], [275, 81], [300, 493], [700, 612], [999, 81], [1000, 120]];
  const {longTasks: seen, taskDurationsMs} = taskWindow(tasks, 100, 300);
  assert.deepEqual(taskDurationsMs, [82, 80, 81, 493, 612, 81]);
  assert.deepEqual(seen.map(task => task.ms), [82, 81, 493, 612, 81]);
  assert.deepEqual(seen.map(task => task.fromReleaseMs), [-281, -25, 0, 400, 699]);
  assert.throws(() => taskWindow([], 100, null), /interval/);
});

const newlyRequired = ['city scroll', 'city rail', 'pinch', 'wheel'];
const required = ['map drag', 'map across panel', 'zoomed map drag', 'zoomed mouse drag', 'Discover scroll', ...newlyRequired];
const recorded = ['route rail'];
const frameRuns = rates => rates.map((fps, i) => ({
  repeat: i + 1, reference: {fps: [60, 57, 59][i]},
  gestures: Object.fromEntries([...required, ...recorded].map(name =>
    [name, {fps: name === 'map drag' ? fps : 60, longTasks: []}])),
}));

test('three repeats pass at the exact median, minimum and plain-layer thresholds', () => {
  const result = frameGate(frameRuns([50, 60, 40]));
  assert.equal(result.status, 'pass');
  assert.equal(smoothExitCode(result, []), 0);
  assert.deepEqual(result.gestures[0],
    {name: 'map drag', medianFps: 50, lowestFps: 40, requirement: 'required', belowTarget: false});
  assert.deepEqual(result.gestures.filter(g => g.requirement === 'required').map(g => g.name), required);
});

test('a median below 50 fails even with a fast third run and another fast gesture', () => {
  const result = frameGate(frameRuns([49.999, 48, 100]));
  assert.equal(result.status, 'fail');
  assert.equal(result.gestures[0].medianFps, 49.999);
});

test('Discover scroll needs a median of 50 and a minimum of 40 even when all four drags pass', () => {
  for (const [rates, code] of [[[40, 50, 60], 0], [[49.999, 48, 60], 1], [[39.999, 55, 60], 1]]) {
    const runs = frameRuns([55, 55, 55]);
    runs.forEach((run, i) => { run.gestures['Discover scroll'].fps = rates[i]; });
    assert.equal(smoothExitCode(frameGate(runs), []), code);
  }
});

test('a single run below 40 fails even when the median passes', () => {
  for (const name of required) {
    const runs = frameRuns([55, 55, 55]);
    runs[1].gestures[name].fps = 39.999;
    const result = frameGate(runs);
    assert.equal(result.status, 'fail', name);
    assert.equal(smoothExitCode(result, []), 1, name);
  }
});

test('both city gestures, pinch and wheel require three measurements, median 50 and lowest 40', () => {
  for (const name of newlyRequired) {
    for (const [rates, code] of [[[40, 60, 50], 0], [[49, 49.99, 80], 1], [[60, 39.99, 55], 1]]) {
      const runs = frameRuns([60, 60, 60]);
      runs.forEach((run, i) => { run.gestures[name].fps = rates[i]; });
      assert.equal(smoothExitCode(frameGate(runs), []), code, name);
    }
    const missing = frameRuns([60, 60, 60]);
    for (const run of missing) delete run.gestures[name];
    assert.throws(() => frameGate(missing), new RegExp('run 1 of ' + name));
  }
});

test('one slow plain layer makes either outcome inconclusive, without discarding any readings', () => {
  for (const fps of [60, 30]) {
    const runs = frameRuns([60, fps, 51]);
    runs[2].reference.fps = 56.999;
    const result = frameGate(runs);
    assert.equal(result.status, 'inconclusive');
    assert.equal(smoothExitCode(result, []), 2);
    assert.deepEqual(result.lowBaselines, [{repeat: 3, fps: 56.999}]);
    assert.equal(result.gestures[0].lowestFps, Math.min(fps, 51));
  }
});

test('a slow baseline cannot override non-FPS failures, including long tasks on a recorded gesture', () => {
  const runs = frameRuns([30, 35, 50]);
  runs[0].reference.fps = 56;
  const frames = frameGate(runs);
  assert.equal(smoothExitCode(frames, []), 2);
  for (const message of ['layer', 'script size', 'pointer', 'missing compositor samples']) {
    assert.equal(smoothExitCode(frames, [message]), 1);
  }
  for (const i of [0, 2]) runs[i].gestures['route rail'].longTasks.push({ms: 81});
  assert.equal(smoothExitCode(frames, repeatedLongTasks(runs)), 1);
  delete runs[1].gestures.pinch;
  assert.throws(() => frameGate(runs), /run 2 of pinch/);
});

test('route rail is still reported without an FPS target', () => {
  const runs = frameRuns([54, 55, 56]);
  for (const name of recorded) runs.forEach((run, i) => { run.gestures[name].fps = [37.2, 39.3, 37.5][i]; });
  const result = frameGate(runs);
  assert.equal(result.status, 'pass');
  assert.equal(smoothExitCode(result, []), 0);
  assert.deepEqual(result.gestures.filter(g => g.requirement === 'recorded, not required'),
    recorded.map(name => ({name, medianFps: 37.5, lowestFps: 37.2, requirement: 'recorded, not required', belowTarget: null})));
});

test('missing runs, gestures or control readings cannot stand in for measured frames', () => {
  assert.throws(() => frameGate(frameRuns([55, 55])), /three/);
  const runs = frameRuns([55, 55, 55]);
  assert.throws(() => frameGate([runs[0], runs[0], runs[2]]), /Missing gesture run 2/);
  delete runs[1].gestures['city scroll'];
  assert.throws(() => frameGate(runs), /run 2 of city scroll/);
  for (const run of runs) delete run.gestures['map across panel'];
  assert.throws(() => frameGate(runs), /run 1 of map across panel/);
  for (const value of [0, -1, NaN, Infinity, undefined]) {
    const invalid = frameRuns([55, 55, 55]);
    invalid[0].reference.fps = value;
    assert.throws(() => frameGate(invalid), /plain layer frame rate/);
  }
});

test('the same gesture must exceed 80 ms in two distinct repeats, including the wheel release window', () => {
  const sample = (...durations) => taskWindow(durations.map((ms, i) => [450 + i * 100, ms]), 100, 300);
  const runs = [
    {gestures: {drag: sample(83, 142), scroll: sample(80), wheel: sample(61)}},
    {gestures: {drag: sample(), scroll: sample(81), wheel: sample(80)}},
    {gestures: {drag: sample(80), scroll: sample(76), wheel: sample(90)}},
  ];
  assert.deepEqual(repeatedLongTasks(runs), []);
  runs[2].gestures.drag = sample(81);
  runs[0].gestures.wheel = sample(110);
  assert.deepEqual(repeatedLongTasks(runs), [{name: 'drag', repeats: [1, 3]}, {name: 'wheel', repeats: [1, 3]}]);
  runs[1].gestures.drag = sample(90);
  assert.deepEqual(repeatedLongTasks(runs)[0], {name: 'drag', repeats: [1, 2, 3]});
  assert.throws(() => repeatedLongTasks(runs.slice(0, 2)), /three/);
  delete runs[1].gestures.drag;
  assert.throws(() => repeatedLongTasks(runs), /Missing repeat/);
});

test('only paints attributed to shadowed elements before the finger lifts count against a drag', () => {
  const paint = (ts, nodeId) => ({name: 'Paint', ts, args: {data: {nodeId}}});
  const report = summarizeTrace([start, paint(2800, 1), paint(3000, 2), {...paint(3200, 1), pid: 99},
    {name: 'atlas:lift', ts: 4500}, paint(4700, 1), end], new Set([1, 7]));
  assert.equal(report.shadowNodes, 2);
  assert.equal(report.shadowPaints, 1);
});

test('release layout and pointerup are reported without extending the frame interval', () => {
  const main = {pid: 2, tid: 3};
  const stats = summarizeTrace([{...start, ...main},
    {...main, name: 'EventDispatch', ph: 'X', args: {data: {type: 'pointerup'}}, ts: 1450000, dur: 60000},
    {...end, ...main}, {...main, name: 'DrawFrame', ts: 1600000},
    {...main, name: 'Layout', ts: 1600000, ph: 'B', args: {beginData: {dirtyObjects: 9, totalObjects: 40, partialLayout: true}}},
    {...main, ts: 1790000, ph: 'E'},
    {...main, tid: 4, name: 'Layout', ts: 1890000, dur: 209000, ph: 'X'},
    {...main, name: 'Layout', ts: 2201000, dur: 299000, ph: 'X'}]);
  assert.equal(stats.pointerUpMs, 60);
  assert.deepEqual(stats.largestLayout, {ms: 190, fromStartMs: 1599, dirtyObjects: 9, totalObjects: 40, partialLayout: true});
  assert.equal(stats.presented, 0);
});

test('drag distance is independent of SVG overscan and distinguishes a short move from a full pan', () => {
  const expected = {x: 143, y: 92};
  assert.deepEqual(panPixels('100 50 195 422', '28.5 4 195 422', 390), expected);
  assert.deepEqual(panPixels('-60 -110 515 742', '-131.5 -156 515 742', 1030), expected);
  assert.deepEqual(panPixels('100 50 195 422', '96 48 195 422', 390), {x: 8, y: 4});
  assert.equal(panPixels('100 50 195 422', '96 48 390 844', 390), null);
});
