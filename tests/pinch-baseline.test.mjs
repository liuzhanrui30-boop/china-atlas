import assert from 'node:assert/strict';
import {test} from 'node:test';
import {drivePinch, pinchReferences, summarizePinches} from './pinch-baseline.mjs';
import {frameGate, repeatedLongTasks, summarizeTrace} from './smooth-trace.mjs';

const bounds = {x:0, y:68, width:390, height:304};
const artwork = {html:'<div data-map-layer></div>', transform:''};

function controls() {
  const host = new EventTarget(), marks = [], layer = {style:{}};
  const fire = (name, touches) => host.dispatchEvent(Object.assign(new Event(name), {touches}));
  const clock = {mark: label => marks.push(label)};
  return {host, marks, layer, fire, clock};
}

test('the pinch control only scales the layer around the fingers and ends at the last lift', () => {
  const {host, layer, marks, clock, fire} = controls();
  layer.style.transform = 'scale(1.2)';
  const state = drivePinch({...bounds, layer, host, clock});
  const pair = (a,b) => [a,b].map(clientX => ({clientX, clientY:160}));
  fire('pointerdown');
  fire('pointerdown');
  fire('touchstart', pair(150,240));
  fire('touchmove', pair(105,285));
  assert.deepEqual(layer.style, {transform:'translate3d(-195px,-92px,0) scale(2) scale(1.2)'});
  fire('touchend', pair(105,285).slice(0,1));
  assert.deepEqual(marks, ['atlas:start']);
  fire('touchend', []);
  assert.deepEqual(marks, ['atlas:start','atlas:end']);
  assert.deepEqual(state, {updates:1, scale:2, initialTransform:'scale(1.2)', finished:true});
});

test('both references replay all 50 pairs on the same 4x target with a fresh document each time', async t => {
  let now = 0, current, data;
  t.mock.method(performance, 'now', () => (now += 10));
  const snapshots = [], traces = [], urls = [];
  const session = {send(method, event) {
    if (method === 'Emulation.setCPUThrottlingRate') return assert.equal(event.rate, 4);
    assert.equal(method, 'Input.dispatchTouchEvent');
    const {type, touchPoints} = event;
    if (type === 'touchStart') current.fire('pointerdown');
    traces.at(-1).push(event);
    current.fire(type.toLowerCase(), touchPoints.map(p => ({clientX:p.x, clientY:p.y})));
  }};
  const page = {
    route() {},
    goto(url) { urls.push(url); current = controls(); },
    evaluate(_, initial) { snapshots.push(initial); },
    waitForFunction(fn, handle) { assert.equal(fn(handle.jsonValue()), true); },
    locator: () => ({elementHandle:() => current.layer}),
    evaluateHandle(fn, args) {
      data = fn({...args, host:current.host, clock:current.clock});
      return {jsonValue:() => data};
    },
  };
  const start = async cdp => {
    assert.equal(cdp, session);
    traces.push([]);
    return () => {
      assert.deepEqual(current.marks, ['atlas:start','atlas:end']);
      return {fps:30, samples:15, presented:15};
    };
  };
  for (const repeat of [1,2]) {
    const results = await pinchReferences(page, session, bounds, artwork, start, repeat);
    for (const ref of [results.plain,results.map]) {
      assert.equal(ref.error, undefined);
      assert.equal(ref.updates, 50);
      assert.equal(ref.scale, 200/90);
      assert.deepEqual(ref.pairTimesMs, Array.from({length:50}, (_, i) => (i+1)*10));
      assert.equal(ref.cpuRate, 4);
    }
  }
  assert.equal(urls.length, 4);
  assert.deepEqual(snapshots.map(s => s.artwork), [null,artwork,artwork,null]);
  assert.ok(snapshots.every(s => s.bounds === bounds));
  assert.equal(traces[0].length, 52);
  for (const events of traces) assert.deepEqual(events, traces[0]);
});

test('slow or incomplete pinch references stay separate from the strict app and machine gates', () => {
  const names = ['map drag','map across panel','zoomed map drag','zoomed mouse drag','Discover scroll',
    'city scroll','city rail','route rail','wheel','pinch'];
  const runs = [1,2,3].map(repeat => ({repeat, reference:{fps:60},
    gestures:Object.fromEntries(names.map(n => [n,{fps:60,longTasks:[]}])),
    pinchReferences:{plain:{fps:repeat+30}, map:{fps:repeat+40, longTasks:[{ms:200}]}}}));
  assert.equal(frameGate(runs).status, 'pass');
  assert.deepEqual(repeatedLongTasks(runs), []);
  assert.deepEqual(summarizePinches(runs).map(s => [s.name,s.medianFps,s.lowestFps]),
    [['plain',32,31],['map',42,41],['app',60,60]]);
  runs[1].pinchReferences.map.error = 'Incomplete pinch';
  assert.equal(summarizePinches(runs)[1].medianFps, null);
  assert.equal(frameGate(runs).status, 'pass');
  runs[0].gestures.pinch.fps = 39;
  assert.equal(frameGate(runs).status, 'fail');
});

test('the gate counts raster workers for the measured page only and clips their time at lift', () => {
  const task = (pid, tid, ts, dur) => ({name:'RasterTask', ph:'X', pid, tid, ts, dur});
  const sample = summarizeTrace([{name:'atlas:start',pid:5,tid:1,ts:1000},
    task(5,2,2000,3500), task(5,3,3000,4000), task(22,2,2000,2000), task(5,2,8000,5000),
    {name:'atlas:end',pid:5,tid:1,ts:6000}]);
  assert.equal(sample.rasterTasks, 2);
  assert.equal(sample.rasterMs, 6.5);
});
