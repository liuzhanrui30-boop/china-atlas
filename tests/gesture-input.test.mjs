import assert from 'node:assert/strict';
import {test} from 'node:test';
import {replay, sendWheel} from './gesture-input.mjs';

test('trackpad input doubles the samples at the same zoom distance and duration without waiting for ACKs', async () => {
  let now = 0;
  const samples = [];
  const {promise, resolve} = Promise.withResolvers();
  const page = {mouse: {wheel(x, y) {
    samples.push([now, x, y]);
    if (samples.length === 72) resolve();
    return promise;
  }}};
  const sent = await sendWheel(page, () => now, async () => { now += .5; });
  assert.equal(sent.sentMoves, 72);
  assert.equal(sent.input, 'trackpad');
  assert.equal(samples.length, 72);
  assert.equal(samples.reduce((sum, [, , dy]) => sum + dy, 0), 180);
  assert.ok(samples.at(-1)[0] - samples[0][0] >= 1000);
  samples.forEach(([t,x,y], i) => {
    assert.ok(Math.abs(t - i * (35 * 1000 / 30) / 71) < 1);
    if (i) assert.ok(t - samples[i - 1][0] >= 16 && t - samples[i - 1][0] <= 17);
    assert.deepEqual([x,y], [0,2.5]);
  });
});

test('the shared sequence includes all setup paths, input counts and the same camera before wheel', async t => {
  // Fake only the Playwright boundary. Run every input sender and let the
  // same direction, ownership and zoom assertions run against the fixture.
  let now = 0, view = '0 0 390 300', preview = 'first';
  t.mock.method(performance, 'now', () => (now += 10));
  const points = [], order = [], device = [];
  const card = {boundingBox: () => ({x: 10, y: 200, width: 300, height: 100}), evaluate: () => true};
  const panel = {scrollTop: 300, clientHeight: 844, scrollHeight: 1500, evaluate(fn, arg) { fn(this, arg); }};
  const rail = {scrollLeft: 0}, cities = {scrollLeft: 0};
  const scene = {
    map: {evaluate: () => 390}, view: () => view, top: () => panel.scrollTop, left: el => el.scrollLeft,
    panel, rail, cities, city: card, route: card,
    page: {
      getByRole: () => ({count: () => 0, isVisible: () => true}),
      evaluate: () => preview, waitForTimeout() {},
      mouse: {move: (x,y) => device.push([x,y]), wheel: (x,y) => points.push([x,y])},
    },
    session: {send: (_, event) => points.push(event)},
  };
  const state = await replay(scene, assert.ok, async (name, send) => {
    points.length = 0;
    const result = await send();
    order.push([name, result.sentMoves]);
    if (name !== 'wheel') assert.equal(points.length, result.sentMoves + 2);
    switch (name) {
      case 'map drag': view = '-143 -92 390 300'; break;
      case 'Discover scroll': panel.scrollTop += 200; break;
      case 'city scroll': panel.scrollTop -= 96; break;
      case 'city rail': cities.scrollLeft += 110; break;
      case 'map across panel': view = '-33 -312 390 300'; break;
      case 'route rail': rail.scrollLeft += 250; preview = 'next'; break;
      case 'pinch':
        assert.deepEqual(points[0].touchPoints.map(p => p.x), [150, 240]);
        assert.deepEqual(points.at(-2).touchPoints.map(p => p.x), [95, 295]);
        view = '0 0 195 150'; break;
      case 'zoomed map drag': view = '-71.5 -46 195 150'; break;
      case 'zoomed mouse drag': view = '0 0 195 150'; break;
      case 'wheel':
        assert.equal(view, '0 0 195 150');
        assert.equal(points.length, 72);
        view = '0 0 280 210'; break;
    }
  });
  assert.deepEqual(order, [
    ['map drag', 150], ['Discover scroll', 105], ['city scroll', 65], ['city rail', 48],
    ['map across panel', 72], ['route rail', 85], ['pinch', 50], ['zoomed map drag', 150],
    ['zoomed mouse drag', 150], ['wheel', 72],
  ]);
  assert.deepEqual(device, [[255,247], [190,165]]);
  assert.equal(state.pans.length, 3);
});
