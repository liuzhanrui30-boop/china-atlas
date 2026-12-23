import assert from 'node:assert/strict';
import {test, type TestContext} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {mapMotion, transformBetween} from '../src/mapMotion';
import {fit, national, type Box} from '../src/mapLayout';

function viewport(t: TestContext, height = 300) {
  let id = 0, now = 0;
  const frames = new Map<number, (time: number) => void>();
  const paints: number[][] = [], commits: Box[] = [];
  t.mock.method(performance, 'now', () => now);
  const clock = {
    requestAnimationFrame(callback: (time: number) => void) { frames.set(++id, callback); return id; },
    cancelAnimationFrame(n: number) { frames.delete(n); },
  };
  for (const [name, value] of Object.entries(clock)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true});
    t.after(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
  }
  const motion = mapMotion(390, height, (...p) => paints.push(p), box => commits.push(box));
  t.after(motion.stop);
  motion.sync(fit(national, 390, height));
  paints.length = 0;
  function tick(ms: number) {
    now += ms;
    const queued = [...frames.values()];
    frames.clear();
    for (const callback of queued) callback(now);
  }
  return {motion, paints, commits, tick};
}

test('the benchmark drag follows the entire finger path at national and closer scales without hitting a camera limit', t => {
  // 844px less the search area and the part covered by the half-open panel.
  const {motion, commits, tick} = viewport(t, 304);
  for (const zoomed of [false, true]) {
    if (zoomed) {
      motion.sync(fit(national, 390, 304));
      motion.zoom(.4);
      motion.sync(commits.at(-1)!);
    }
    const before = commits.length, from = motion.current();
    motion.begin([{x: 112, y: 155 - 68}]);
    for (let i = 1; i <= 150; i++) {
      tick(10);
      const dx = 143 * i / 150, dy = 92 * i / 150;
      motion.move([{x: 112 + dx, y: 155 - 68 + dy}]);
      if (Math.hypot(dx, dy) <= 6) continue;
      const [x, y, scale] = transformBetween(from, motion.current(), 390);
      assert.ok(Math.abs(x - dx) < 1e-6 && Math.abs(y - dy) < 1e-6);
      assert.equal(scale, 1);
      assert.equal(commits.length, before);
    }
    motion.end(true);
    assert.equal(commits.length, before + 1);
  }
});

test('the camera leaves taps alone and coalesces drag samples without committing a view', t => {
  const {motion, paints, commits, tick} = viewport(t);
  motion.begin([{x: 100, y: 120}]);
  assert.equal(motion.move([{x: 102, y: 122}]), false);
  motion.end(false);
  assert.equal(commits.length, 0);
  motion.begin([{x: 100, y: 120}]);
  for (let x = 101; x <= 190; x++) motion.move([{x, y: 140}]);
  tick(16);
  assert.equal(paints.length, 1);
  assert.ok(Math.abs(paints[0]![0]! - 90) < 1e-6 && Math.abs(paints[0]![1]! - 20) < 1e-6);
  assert.equal(commits.length, 0);
  motion.end(true);
  assert.equal(commits.length, 1);
  motion.sync(commits[0]!);
  assert.deepEqual(paints.at(-1), [0, 0, 1]);
  tick(250);
  assert.equal(commits.length, 1);
});

test('a released flick coasts briefly, and a new touch can interrupt it without a stale commit', t => {
  const {motion, commits, tick} = viewport(t);
  motion.begin([{x: 100, y: 100}]);
  tick(30);
  motion.move([{x: 130, y: 100}]);
  const x = motion.current()[0];
  motion.end(false);
  tick(90);
  assert.ok(motion.current()[0] < x);
  assert.equal(commits.length, 0);
  motion.begin([{x: 130, y: 100}]);
  tick(300);
  assert.equal(commits.length, 0);
  motion.move([{x: 160, y: 100}]);
  motion.end(false);
  tick(250);
  assert.equal(commits.length, 1);
});

test('a pinch preserves the moving midpoint and commits only after the last finger lifts', t => {
  const {motion, commits, tick} = viewport(t);
  const start = motion.current();
  motion.begin([{x: 80, y: 100}]);
  motion.begin([{x: 80, y: 100}, {x: 180, y: 100}]);
  motion.move([{x: 60, y: 120}, {x: 260, y: 120}]);
  tick(16);
  const [x, y, scale] = transformBetween(start, motion.current(), 390);
  assert.equal(scale, 2);
  assert.ok(Math.abs(130 * scale + x - 160) < 1e-6 && Math.abs(100 * scale + y - 120) < 1e-6);
  motion.begin([{x: 60, y: 120}]);
  assert.equal(commits.length, 0);
  motion.end(false);
  assert.equal(commits.length, 1);
});

test('an interrupted focus rebases the next drag and disposing it cancels pending work', async t => {
  const {motion, commits, tick} = viewport(t);
  motion.glide([300, 100, 100, 90], 560);
  tick(160);
  const started = motion.current();
  motion.begin([{x: 150, y: 140}]);
  assert.equal(motion.move([{x: 150, y: 140}]), false);
  assert.equal(motion.move([{x: 110, y: 150}]), true);
  tick(16);
  const [x, y] = transformBetween(started, motion.current(), 390);
  assert.ok(Math.abs(x + 40) < 1e-6 && Math.abs(y - 10) < 1e-6);
  motion.end(true);
  assert.equal(commits.length, 1);
  motion.zoom(.7, {x: 90, y: 160}, true);
  motion.stop();
  tick(800);
  await delay(180);
  assert.equal(commits.length, 1);
  assert.equal(motion.busy(), false);
});

test('wheel samples share one idle commit, zoom limits hold and reset respects reduced motion', async t => {
  const {motion, commits, tick} = viewport(t);
  const base = motion.current();
  for (let i = 0; i < 20; i++) motion.zoom(.7, {x: 130, y: 140}, true);
  tick(16);
  assert.equal(commits.length, 0);
  assert.equal(motion.current()[2], base[2] / 16);
  await delay(190);
  assert.equal(commits.length, 1);
  motion.sync(commits[0]!);
  motion.glide(national, 0);
  assert.deepEqual(commits.at(-1), national);
  assert.equal(commits.length, 2);
  motion.zoom(.65);
  assert.equal(commits.length, 3);
  motion.zoom(1 / .65);
  assert.deepEqual(commits.at(-1), national);
});
