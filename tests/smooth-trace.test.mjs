import {test} from 'node:test';
import assert from 'node:assert/strict';
import {summarizeTrace} from './smooth-trace.mjs';

const start = {name: 'atlas:start', ts: 1000}, end = {name: 'atlas:end', ts: 1501000};
const frame = (frame_sequence, state) => ({name: 'PipelineReporter', ts: 2000, args: {chrome_frame_reporter: {frame_sequence, state}}});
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
