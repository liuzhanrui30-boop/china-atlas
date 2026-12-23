import {test} from 'node:test';
import assert from 'node:assert/strict';
import {installCommitProbe, longTasks, panPixels, summarizeTrace} from './smooth-trace.mjs';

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
test('a separate renderer or a graphics draw call cannot inflate the page frame rate', () => {
  const report = summarizeTrace([{...start, pid: 9}, {...frame(1, 'STATE_PRESENTED_ALL'), pid: 9},
    {...frame(2, 'STATE_PRESENTED_ALL'), pid: 8}, {...frame(3, 'STATE_DROPPED'), pid: 8}, end]);
  assert.equal(report.presented, 1);
  assert.equal(report.dropped, 0);
  const older = summarizeTrace([start, {name: 'DrawFrame', cat: 'viz', ts: 1200},
    {name: 'DrawFrame', cat: 'disabled-by-default-devtools.timeline.frame', ts: 1250}, end]);
  assert.equal(older.presented, 1);
});

test('an 81 ms task starting 699 ms after release fails, including a task still running when the window ends', () => {
  const tasks = [[0, 100], [19, 82], [100, 80], [275, 81], [300, 493], [700, 612], [999, 81], [1000, 120]];
  const seen = longTasks(tasks, 100, 300);
  assert.deepEqual(seen.map(task => task.ms), [82, 81, 493, 612, 81]);
  assert.deepEqual(seen.map(task => task.fromReleaseMs), [-281, -25, 0, 400, 699]);
  assert.throws(() => longTasks([], 100, null), /interval/);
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
