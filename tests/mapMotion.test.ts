import assert from 'node:assert/strict';
import {test, type TestContext} from 'node:test';
import {setTimeout as delay} from 'node:timers/promises';
import {mapMotion, mapSnapshot, transformBetween} from '../src/mapMotion';
import {detailCoverage, fit, national, type Box} from '../src/mapLayout';
import {bindMapDrag} from '../src/mapInput';

function viewport(t: TestContext, height = 300, web = false, install?: Parameters<typeof mapMotion>[3]) {
  let id = 0, now = 0, cancelled = 0;
  if (web) t.mock.timers.enable({apis:['setTimeout']});
  const frames = new Map<number, (time: number) => void>();
  const paints: number[][] = [], commits: Box[] = [];
  const clockReads = t.mock.method(performance, 'now', () => now);
  const clock = {
    requestAnimationFrame(callback: (time: number) => void) { frames.set(++id, callback); return id; },
    cancelAnimationFrame(n: number) { cancelled++; frames.delete(n); },
  };
  // Dispose the camera before restoring its clock, including tests that
  // deliberately end with fingers still down.
  t.after(() => motion.stop());
  for (const [name, value] of Object.entries(clock)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {value, configurable: true});
    t.after(() => { if (previous) Object.defineProperty(globalThis, name, previous); else Reflect.deleteProperty(globalThis, name); });
  }
  const motion = mapMotion(390, height, (...p) => paints.push(p), (box, release) => {
    commits.push(box);
    return install?.(box, release);
  }, web);
  motion.sync(fit(national, 390, height));
  paints.length = 0;
  // Browser callbacks for a frame are selected before they run. A request
  // made by the input delivered after this snapshot waits for the next one.
  function tick(ms: number, afterSnapshot?: () => void) {
    now += ms;
    if (web) t.mock.timers.tick(ms);
    const queued = [...frames.keys()];
    afterSnapshot?.();
    for (const key of queued) {
      const callback = frames.get(key);
      frames.delete(key);
      callback?.(now);
    }
  }
  return {motion, paints, commits, tick, clockReads: () => clockReads.mock.callCount(),
    calls: () => ({scheduled:id, cancelled, pending:frames.size})};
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

test('pushing past a map edge does not keep repainting a stationary camera or animating a blocked flick', t => {
  const {motion, paints, commits, tick} = viewport(t);
  motion.begin([{x: 100, y: 100}]);
  motion.move([{x: 900, y: 900}]);
  tick(16);
  motion.move([{x: 950, y: 960}]);
  tick(16);
  assert.equal(paints.length, 1);
  motion.end(false);
  assert.equal(commits.length, 1);
  assert.equal(motion.busy(), false);
});

test('nearby zoomed camera views keep the same detail geometry until the guard band runs out', () => {
  const first = detailCoverage([440, 172, 135, 194]);
  const pinch = detailCoverage([462, 195, 85, 122], first);
  assert.equal(pinch, first);
  assert.equal(detailCoverage([450, 187, 85, 122], pinch), first);
  for (const next of [[190, 20, 85, 122], [458, 180, 25, 38], [100, 0, 510, 400]] as Box[]) {
    const cover = detailCoverage(next, first);
    assert.notEqual(cover, first);
    assert.ok(cover[0] <= next[0] && cover[1] <= next[1]);
    assert.ok(cover[0] + cover[2] >= next[0] + next[2] && cover[1] + cover[3] >= next[1] + next[3]);
  }
});

function input(t: TestContext, panTouch = true, direct = false, web = false) {
  const {motion, paints, commits, tick, calls} = viewport(t, 300, web);
  const host = new EventTarget(), captured = new Set<number>();
  const node = Object.assign(new EventTarget(), {
    ownerDocument: {defaultView: host}, getBoundingClientRect: () => ({left: 0, top: 68}),
    contains: (target: unknown) => target === node,
    hasPointerCapture: (id: number) => captured.has(id),
    setPointerCapture: (id: number) => captured.add(id),
  }) as unknown as HTMLElement;
  const claims: boolean[] = [], starts: boolean[] = [];
  const detach = bindMapDrag(node, node, motion, {panTouch, reduced: true, direct,
    start: multiple => starts.push(multiple), claim: () => claims.push(true)});
  t.after(detach);
  const last = new Map<number,{clientX:number;clientY:number}>();
  function send(type: string, fields: {pointerId?:number;[key:string]:unknown} = {}) {
    let stopped = false;
    const id = fields.pointerId ?? 1;
    const event = Object.assign(new Event(type), {button: 0, buttons: 1, pointerType: 'touch', pointerId: 1,
      clientX: 100, clientY: 150, ...(type === 'pointerdown' ? undefined : last.get(id)),
      stopPropagation() { stopped = true; }, ...fields});
    if (type === 'pointerdown' || type === 'pointermove') last.set(id,{clientX:event.clientX,clientY:event.clientY});
    if (type === 'pointerup') last.delete(id);
    (type.endsWith('move') ? host : node).dispatchEvent(event);
    return stopped;
  }
  return {node, host, send, detach, tick, claims, starts, paints, commits, captured, motion, calls};
}

test('only claimed map moves bypass delegation, with one paint per frame and normal press and release events', t => {
  const {node, send, tick, claims, paints, commits, captured} = input(t);
  assert.equal(send('pointerdown'), false);
  tick(650);
  assert.equal(send('pointermove', {clientX: 103}), false);
  assert.equal(send('pointerup'), false);
  assert.equal(claims.length, 0);
  assert.equal(commits.length, 0);
  send('pointerdown');
  for (let x = 107; x < 180; x++) assert.ok(send('pointermove', {clientX: x}));
  assert.equal(claims.length, 1);
  assert.ok(captured.has(1));
  assert.ok(send('touchmove', {changedTouches: [{target: node}]}));
  assert.equal(send('touchmove', {changedTouches: [{target: node}, {target: new EventTarget()}]}), false);
  assert.equal(send('pointermove', {pointerId: 4}), false);
  assert.equal(send('mousemove'), false);
  tick(16);
  assert.equal(paints.length, 1);
  assert.equal(commits.length, 0);
  assert.equal(send('pointerup'), false);
  assert.equal(commits.length, 1);
  assert.equal(send('touchmove', {changedTouches: [{target: node}]}), false);
});

test('an inline map lets one finger scroll the parent and takes a pinch through the last release', t => {
  const {send, starts, claims, commits} = input(t, false);
  assert.equal(send('touchstart'), false);
  send('pointerdown');
  assert.equal(send('pointermove', {clientY: 90}), false);
  send('pointerdown', {pointerId: 2, clientX: 180});
  assert.deepEqual(starts, [false, true]);
  assert.ok(send('pointermove', {pointerId: 2, clientX: 230}));
  assert.equal(claims.length, 1);
  send('pointerup', {pointerId: 2});
  assert.equal(commits.length, 0);
  send('pointerup');
  assert.equal(commits.length, 1);
});

test('the preselected frame takes the newest pair once, including moves after callback selection', t => {
  const {send, tick, paints, claims, commits, calls} = input(t, true, true, true);
  send('pointerdown', {pointerId: 9, clientX: 150});
  assert.deepEqual(calls(), {scheduled:1, cancelled:0, pending:1});
  send('pointerdown', {pointerId: 4, clientX: 240});
  const move = (pointerId: number, clientX: number) => send('pointermove', {pointerId, clientX});
  assert.deepEqual(calls(), {scheduled:1, cancelled:0, pending:1});
  for (let i = 1; i <= 5; i++) {
    tick(16, () => {
      const before = calls();
      for (let j = 10; j > 0; j--) {
        move(9, 150 - i * 11 + j);
        move(4, 240 + i * 11 - j);
      }
      // Reverse which finger arrives first. A half-pair must not be shown here.
      const left = () => move(9, 150 - i * 11), right = () => move(4, 240 + i * 11);
      (i % 2 ? left : right)();
      assert.equal(paints.length, i - 1);
      (i % 2 ? right : left)();
      assert.equal(paints.length, i - 1);
      assert.deepEqual(calls(), before);
    });
    assert.equal(paints.length, i);
    assert.deepEqual(calls(), {scheduled:i+1, cancelled:0, pending:1});
    const [x, , k] = paints.at(-1)!;
    assert.ok(Math.abs(k! - (90 + i * 22) / 90) < 1e-6);
    assert.ok(Math.abs(x! + k! * 195 - 195) < 1e-6);
  }
  tick(16);
  assert.equal(paints.length, 5);
  assert.equal(claims.length, 1);
  assert.equal(commits.length, 0);
  send('pointerup', {pointerId: 4});
  send('pointerup', {pointerId: 9});
  assert.equal(commits.length, 0);
  // There is no per-frame polling during the quiet interval. Only the
  // final handoff frame can install the new view.
  assert.deepEqual(calls(), {scheduled:7, cancelled:1, pending:0});
  tick(199);
  assert.equal(commits.length, 0);
  tick(1);
  assert.equal(commits.length, 1);
  assert.deepEqual(calls(), {scheduled:8, cancelled:1, pending:0});
  tick(300);
  assert.equal(paints.length, 5);
});

test('a stationary finger never stalls a pinch and a late unpaired move survives rebasing and lift', t => {
  const {send, tick, paints, commits} = input(t, true, true, true);
  send('pointerdown', {clientX: 150});
  send('pointerdown', {pointerId: 2, clientX: 240});
  const right = (clientX: number) => send('pointermove', {pointerId: 2, clientX});
  right(250);
  right(260);
  tick(16);
  assert.equal(paints.length, 1);
  assert.ok(Math.abs(paints[0]![2]! - 110 / 90) < 1e-6);
  right(270);
  send('pointermove', {clientX: 140});
  assert.equal(paints.length, 1);
  tick(16);
  assert.equal(paints.length, 2);
  right(290);
  send('pointerup', {pointerId: 2});
  send('pointerup');
  tick(200);
  assert.equal(paints.length, 2);
  assert.equal(commits.length, 1);
  assert.ok(Math.abs(commits[0]![2] / fit(national, 390, 300)[2] - 90 / 150) < 1e-6);
});

test('pinch to pan to pinch keeps the camera anchored and consumes an unpainted last sample at lift', t => {
  const {motion, commits, tick, calls, paints} = viewport(t, 304, true);
  const base = motion.current();
  const pair = (x:number, y:number) => [{x, y:100}, {x:y, y:100}];
  motion.begin(pair(150,240));
  motion.move(pair(130,260));
  tick(16);
  const first = motion.current();
  motion.begin([{x:130,y:100}]);
  assert.deepEqual(motion.current(), first);
  motion.move([{x:150,y:115}]);
  // The second contact arrives before the pan's next frame.
  const second = motion.current();
  assert.deepEqual(transformBetween(first,second,390).map(Math.round), [20,15,1]);
  motion.begin(pair(150,250));
  assert.deepEqual(motion.current(), second);
  tick(16);
  assert.equal(paints.length, 2);
  motion.move(pair(140,260));
  motion.move(pair(135,265));
  tick(16);
  assert.equal(paints.length, 3);
  const [dx,dy,k] = transformBetween(second, motion.current(), 390);
  assert.ok(Math.abs(k-1.3)<1e-6 && Math.abs(dx+k*200-200)<1e-6 && Math.abs(dy+k*100-100)<1e-6);
  motion.move(pair(130,270));
  motion.begin([{x:130,y:100}]);
  motion.end(false);
  assert.equal(paints.length, 3);
  tick(16);
  tick(700);
  assert.equal(paints.length, 3);
  assert.equal(commits.length, 1);
  assert.ok(Math.abs(base[2] / commits[0]![2] - 130 / 90 * 1.4)<1e-6);
  assert.equal(calls().pending, 0);
});

test('zoomed drag reuses its pointer list, paints only the latest position and stays at the same scale', t => {
  const {send, motion, tick, paints, commits} = input(t, true, true);
  motion.zoom(.45);
  motion.sync(commits[0]!);
  paints.length = 0;
  const moves = t.mock.method(motion, 'move');
  send('pointerdown');
  for (let i = 1; i <= 150; i++) {
    send('pointermove', {clientX: 100 + i, clientY: 150 + i / 2});
    if (i % 10 === 0) {
      tick(16);
      const [x, y, k] = paints.at(-1)!;
      assert.ok(Math.abs(x! - i) < 1e-6 && Math.abs(y! - i / 2) < 1e-6);
      assert.equal(k, 1);
    }
  }
  assert.equal(new Set(moves.mock.calls.map(c => c.arguments[0])).size, 1);
  assert.equal(paints.length, 15);
  assert.equal(commits.length, 1);
  send('pointerup');
  assert.equal(commits.length, 2);
});

test('the full map keeps compatibility touches local without swallowing pointer release or click', t => {
  const {send, node, detach} = input(t, true, true);
  assert.equal(send('pointerdown'), false);
  assert.equal(send('touchstart'), true);
  assert.equal(send('touchmove', {changedTouches: [{target: node}]}), true);
  assert.equal(send('touchmove', {changedTouches: [{target: new EventTarget()}]}), false);
  assert.equal(send('pointerup'), false);
  assert.equal(send('touchend'), true);
  assert.equal(send('click'), false);
  detach();
  assert.equal(send('touchstart'), false);
  assert.equal(send('touchcancel'), false);
});

test('only map pointer positions reach the camera, once, with passive contact-specific capture and an exact lift', t => {
  const {send, node, host, motion, captured, tick, paints, commits} = input(t, true, true, true);
  const add = t.mock.method(host, 'addEventListener');
  const remove = t.mock.method(host, 'removeEventListener');
  const moves = t.mock.method(motion, 'move');
  const base = motion.current();
  assert.equal(send('pointermove', {clientX:160}), false);
  send('pointerdown', {clientX:150});
  assert.equal(send('pointermove', {clientX:151}), true);
  send('pointerdown', {pointerId:2,clientX:241});
  assert.deepEqual([...captured],[1,2]);
  assert.deepEqual(add.mock.calls.map(c=>c.arguments[0]), ['pointermove','touchmove']);
  for (const call of add.mock.calls) assert.deepEqual(call.arguments[2], {passive:true,capture:true});
  for (let i=1;i<=25;i++) {
    assert.equal(send('pointermove',{clientX:151-i}),true);
    assert.equal(send('touchmove',{changedTouches:[{target:node}]}),true);
    assert.equal(send('pointermove',{pointerId:2,clientX:241+i}),true);
    assert.equal(send('touchmove',{changedTouches:[{target:node}]}),true);
    assert.equal(send('pointermove',{pointerId:8}),false);
  }
  assert.equal(moves.mock.callCount(), 51);
  tick(16);
  assert.equal(paints.length, 1);
  send('pointerup',{pointerId:2,clientX:276});
  send('pointerup');
  tick(200);
  assert.equal(moves.mock.callCount(), 52);
  assert.equal(paints.length, 1);
  assert.equal(commits.length, 1);
  assert.ok(Math.abs(base[2]/commits[0]![2] - 150/90)<1e-6);
  assert.deepEqual(remove.mock.calls.map(c=>c.arguments[0]), ['pointermove','touchmove']);
  assert.equal(send('pointermove'), false);
});

test('mouse compatibility events stay local only during the drag and cleanup releases the listeners', t => {
  const {send, detach} = input(t);
  send('pointerdown', {pointerType: 'mouse'});
  assert.equal(send('mousemove'), false);
  assert.ok(send('pointermove', {pointerType: 'mouse', clientX: 122}));
  assert.ok(send('mousemove'));
  assert.equal(send('mousemove', {buttons: 0}), false);
  detach();
  assert.equal(send('mousemove'), false);
  assert.equal(send('pointermove', {pointerType: 'mouse', clientX: 144}), false);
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

test('paired pointer bursts use the latest pair once and preserve a final sample before lift', t => {
  const {motion, paints, commits, tick} = viewport(t);
  const base = motion.current();
  const span = t.mock.method(Math, 'hypot');
  motion.begin([{x: 150, y: 90}, {x: 240, y: 90}]);
  for (let i = 1; i <= 10; i++) {
    motion.move([{x: 150 - i, y: 90}, {x: 239 + i, y: 90}]);
    motion.move([{x: 150 - i, y: 90}, {x: 240 + i, y: 90}]);
  }
  assert.equal(span.mock.callCount(), 1);
  tick(16);
  assert.equal(span.mock.callCount(), 2);
  assert.equal(paints.length, 1);
  assert.ok(Math.abs(paints[0]![2]! - 110 / 90) < 1e-6);
  motion.move([{x: 95, y: 90}, {x: 295, y: 90}]);
  motion.begin([{x: 95, y: 90}]);
  motion.end(false);
  tick(16);
  assert.equal(paints.length, 1);
  assert.equal(commits.length, 1);
  assert.ok(Math.abs(commits[0]![2] / base[2] - 90 / 200) < 1e-6);
});

test('a pending pinch can be read, interrupted or cancelled before its first frame', t => {
  const {motion, paints, commits, tick} = viewport(t);
  const base = motion.current();
  motion.begin([{x: 100, y: 120}, {x: 200, y: 120}]);
  motion.move([{x: 50, y: 120}, {x: 250, y: 120}]);
  assert.equal(motion.current()[2], base[2] / 2);
  motion.move([{x: 10, y: 120}, {x: 310, y: 120}]);
  motion.stop();
  tick(16);
  assert.equal(paints.length, 0);
  assert.equal(commits.length, 0);
  assert.equal(motion.current()[2], base[2] / 2);
});

test('pinch skips velocity sampling through the last release and the next pan can coast', t => {
  const {motion, commits, tick, clockReads} = viewport(t);
  motion.begin([{x: 80, y: 100}]);
  const before = clockReads();
  motion.begin([{x: 80, y: 100}, {x: 180, y: 100}]);
  motion.move([{x: 60, y: 100}, {x: 260, y: 100}]);
  tick(16);
  motion.begin([{x: 60, y: 100}]);
  motion.move([{x: 85, y: 100}]);
  motion.end(false);
  assert.equal(clockReads(), before);
  assert.equal(commits.length, 1);
  motion.sync(commits[0]!);
  motion.begin([{x: 120, y: 100}]);
  tick(16);
  motion.move([{x: 160, y: 100}]);
  motion.end(false);
  assert.ok(clockReads() > before);
  assert.equal(commits.length, 1);
  tick(250);
  assert.equal(commits.length, 2);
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

test('a concurrent release keeps the old view until layout and loses to a newer pinch or Reset', t => {
  const base = fit(national, 390, 304);
  const store = mapSnapshot(base);
  const tasks: ReturnType<typeof store.prepare>[] = [];
  const {motion, tick, paints} = viewport(t, 304, true, (box, release) => {
    if (!release) return store.publish(box);
    const task = store.prepare(box);
    tasks.push(task);
    return task.cancel;
  });
  const pan = () => {
    motion.begin([{x:100,y:100}]);
    motion.move([{x:160,y:140}]);
    tick(16);
    motion.end(true);
    tick(200);
  };
  pan();
  const first = tasks[0]!;
  const candidate = first.read();
  assert.notDeepEqual(candidate, base);
  assert.deepEqual(store.read(), base);
  assert.equal(motion.busy(), true);
  let detail = 0;
  motion.whenStill(() => detail++);
  motion.begin([{x:150,y:100},{x:240,y:100}]);
  // Simulate React checking the snapshot again after yielding to input.
  assert.equal(first.read(), base);
  first.accept();
  assert.equal(store.read(), base);
  assert.deepEqual(motion.current(), candidate);
  motion.move([{x:130,y:100},{x:260,y:100}]);
  tick(16);
  motion.end(false);
  tick(200);
  const second = tasks[1]!;
  assert.equal(detail, 0);
  assert.equal(paints.length, 2);
  const accepted = second.read();
  second.accept();
  motion.sync(accepted);
  assert.equal(store.read(), accepted);
  assert.deepEqual(paints.at(-1), [0,0,1]);
  assert.equal(motion.busy(), false);
  assert.equal(detail, 1);
  pan();
  const third = tasks[2]!;
  motion.glide(national, 560);
  tick(570);
  third.accept();
  assert.deepEqual(third.read(), national);
  assert.deepEqual(store.read(), national);
});

test('a second pinch takes over a queued web settle and late detail waits for the last lift', t => {
  const {motion, commits, tick} = viewport(t, 304, true);
  const fingers = [{x:150,y:100}, {x:240,y:100}];
  motion.begin(fingers);
  motion.move([{x:130,y:100}, {x:260,y:100}]);
  motion.end(false);
  // A new pointer can arrive after the browser selected the release callback.
  tick(200, () => motion.begin(fingers));
  assert.equal(commits.length, 0);
  const first = motion.current();
  let installed = 0;
  motion.whenStill(() => installed++);
  motion.move([{x:120,y:100}, {x:270,y:100}]);
  tick(330);
  motion.begin([fingers[0]!]);
  tick(124);
  assert.equal(installed, 0);
  assert.equal(commits.length, 0);
  motion.end(false);
  motion.end(true);
  tick(16);
  tick(1000);
  assert.equal(installed, 1);
  assert.equal(commits.length, 1);
  assert.ok(Math.abs(commits[0]![2] / first[2] - 90 / 150) < 1e-6);
});

test('a second contact holds the exact camera and late artwork through a pause, a tap and a renewed pinch', t => {
  const {motion, tick, commits, paints} = viewport(t, 304, true);
  const pair = [{x:150,y:100},{x:240,y:100}];
  motion.begin(pair);
  motion.move([{x:130,y:100},{x:260,y:100}]);
  tick(16);
  const first = motion.current();
  motion.end(false);
  const installed: string[] = [];
  tick(140);
  motion.whenStill(()=>installed.push('water'));
  motion.begin([pair[0]!]);
  tick(900);
  assert.deepEqual(motion.current(),first);
  assert.equal(paints.length,1);
  motion.end(false);
  tick(199);
  assert.deepEqual(commits,[]);
  motion.begin(pair);
  motion.whenStill(()=>installed.push('detail'));
  tick(350);
  assert.equal(paints.length,1);
  assert.deepEqual(installed,[]);
  motion.move([{x:140,y:100},{x:250,y:100}]);
  tick(16);
  const last = motion.current();
  motion.end(false);
  tick(199);
  assert.deepEqual(commits,[]);
  tick(1);
  assert.deepEqual(commits,[last]);
  assert.deepEqual(installed,['water','detail']);
  assert.equal(paints.length,2);
  tick(500);
  assert.equal(commits.length,1);
});

test('pressing again before the last sample is installed never writes a transform or starts a late focus',t=>{
  const {motion,tick,commits,paints} = viewport(t,304,true);
  const pair = [{x:150,y:100},{x:240,y:100}];
  motion.begin(pair);
  motion.move([{x:130,y:100},{x:260,y:100}]);
  motion.end(false);
  const last = motion.current();
  tick(120);
  motion.begin(pair);
  motion.glide(national,560);
  tick(800);
  assert.equal(motion.dragging(),true);
  assert.deepEqual(paints,[]);
  assert.deepEqual(commits,[]);
  motion.end(false);
  tick(200);
  assert.deepEqual(commits,[last]);
  assert.deepEqual(paints,[]);
});

test('a late detail load after focus or an unmoved tap waits for quiet and can be disposed', t => {
  const {motion, tick, commits, paints} = viewport(t,304,true);
  const route: Box = [260,120,105,90];
  motion.glide(route,560);
  tick(560);
  assert.deepEqual(commits,[route]);
  motion.sync(fit(route,390,304));
  const count = paints.length;
  let detail = 0;
  motion.whenStill(()=>detail++);
  tick(170);
  motion.begin([{x:130,y:90}]);
  tick(900);
  assert.equal(detail,0);
  assert.equal(paints.length,count);
  motion.end(false);
  const cancel = motion.whenStill(()=>assert.fail('unmounted artwork'));
  tick(199);
  cancel();
  assert.equal(detail,0);
  tick(1);
  assert.equal(detail,1);
  assert.deepEqual(commits,[route]);
  assert.equal(paints.length,count);
});

test('web wheel bursts wait for the final sample, and a press or disposal cancels the queued redraw', t => {
  const {motion,tick,commits} = viewport(t,304,true);
  motion.zoom(.9,undefined,true);
  tick(110);
  motion.zoom(.9,undefined,true);
  tick(199);
  assert.deepEqual(commits,[]);
  tick(1);
  assert.equal(commits.length,1);
  motion.zoom(.9,undefined,true);
  tick(180);
  motion.begin([{x:100,y:100}]);
  tick(500);
  assert.equal(commits.length,1);
  motion.end(false);
  tick(100);
  motion.stop();
  tick(500);
  assert.equal(commits.length,1);
});

test('Reset owns its deadline even across a queued release, a repeated tap and a late frame', t => {
  const {motion, tick, paints, commits} = viewport(t, 304, true);
  const old: Box = [260, 120, 105, 105 * 304 / 390];
  motion.sync(old);
  motion.begin([{x:140,y:100}]);
  motion.move([{x:170,y:100}]);
  motion.end(true);
  motion.glide(national, 560);
  tick(480);
  assert.equal(commits.length, 0);
  motion.glide(national, 560);
  tick(160);
  assert.deepEqual(commits, [national]);
  assert.deepEqual(paints.at(-1), transformBetween(old, fit(national, 390, 304), 390));
  motion.sync(fit(commits[0]!, 390, 304));
  tick(800);
  assert.deepEqual(paints.at(-1), [0, 0, 1]);
  assert.deepEqual(commits, [national]);
});

test('one Reset after wheel publishes the national view and hides Reset before another input can start', t => {
  const old: Box = [260, 120, 105, 105 * 304 / 390];
  const view = mapSnapshot(old), away = mapSnapshot(true);
  const {motion, tick, commits, paints} = viewport(t, 304, true, view.publish);
  const changes: boolean[] = [];
  const unsubscribe = away.subscribe(() => changes.push(away.read()));
  view.subscribe(() => {
    motion.sync(fit(view.read(), 390, 304));
    away.publish(view.read()[2] !== national[2]);
  });
  motion.sync(old);
  motion.zoom(1.2, undefined, true);
  tick(64);
  motion.glide(national, 560);
  // The earlier wheel deadline falls in the middle of Reset.
  tick(300);
  assert.deepEqual(commits, []);
  tick(265);
  assert.deepEqual(view.read(), national);
  assert.deepEqual(changes, [false]);
  assert.deepEqual(paints.at(-1), [0,0,1]);
  motion.begin([{x:150,y:100}, {x:240,y:100}]);
  tick(900);
  assert.equal(motion.dragging(), true);
  assert.deepEqual(motion.current(), fit(national, 390, 304));
  assert.deepEqual(commits, [national]);
  unsubscribe();
  away.publish(true);
  assert.deepEqual(changes, [false]);
});

test('a late route focus cannot settle over a pinch and disposed detail never installs', t => {
  const {motion, tick, commits} = viewport(t, 304, true);
  motion.glide([260,120,105,90], 560);
  tick(530);
  tick(80, () => motion.begin([{x:150,y:100}, {x:240,y:100}]));
  const cancel = motion.whenStill(() => assert.fail('unmounted detail'));
  motion.move([{x:110,y:100}, {x:280,y:100}]);
  tick(500);
  assert.equal(commits.length, 0);
  cancel();
  motion.end(false);
  tick(200);
  assert.equal(commits.length, 1);
  assert.deepEqual(commits[0], motion.current());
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

test('sparse wheel ticks ease toward the exact anchored zoom without overshooting or repainting at rest', t => {
  const {motion, paints, commits, tick} = viewport(t);
  const base = motion.current(), at = {x: 150, y: 130};
  motion.zoom(.8, at, true);
  tick(12);
  tick(16);
  motion.zoom(.75, at, true);
  tick(12);
  tick(16);
  tick(36);
  tick(100);
  assert.equal(paints.length, 5);
  let previous = 1;
  for (const p of paints) {
    const [x, y, k] = p as [number, number, number];
    assert.ok(k > previous && k <= 1 / .6 + 1e-6);
    assert.ok(Math.abs(x + k * at.x - at.x) < 1e-6);
    assert.ok(Math.abs(y + k * at.y - at.y) < 1e-6);
    previous = k;
  }
  assert.ok(Math.abs(previous - 1 / .6) < 1e-6);
  assert.ok(Math.abs(motion.current()[2] - base[2] * .6) < 1e-6);
  assert.equal(commits.length, 0);
});

test('reduced motion uses one direct wheel frame and a pan takes over at the displayed scale', t => {
  const {motion, paints, tick, commits} = viewport(t);
  motion.zoom(.5, undefined, true, true);
  tick(8);
  tick(8);
  assert.equal(paints.length, 1);
  assert.equal(paints[0]![2], 2);
  motion.zoom(.5, undefined, true);
  tick(16);
  const displayed = paints.at(-1)![2]!;
  assert.ok(displayed > 2 && displayed < 4);
  motion.begin([{x: 150, y: 100}]);
  motion.move([{x: 170, y: 110}]);
  tick(16);
  assert.ok(Math.abs(paints.at(-1)![2]! - displayed) < 1e-6);
  motion.end(true);
  assert.equal(commits.length, 1);
});

test('one wheel timer follows a sustained burst, settles from the final tick and cannot outlive stop', t => {
  t.mock.timers.enable({apis: ['setTimeout']});
  const {motion, tick, commits} = viewport(t);
  const timers = t.mock.method(globalThis, 'setTimeout');
  const base = motion.current();
  const advance = (ms: number) => { tick(ms); t.mock.timers.tick(ms); };
  for (let i = 0; i < 72; i++) {
    if (i) advance(16);
    motion.zoom(Math.exp(-2.5 * .002), undefined, true);
  }
  assert.ok(timers.mock.callCount() < 10);
  advance(149);
  assert.equal(commits.length, 0);
  advance(1);
  assert.equal(commits.length, 1);
  assert.ok(Math.abs(commits[0]![2] / base[2] - Math.exp(-.36)) < 1e-6);
  motion.zoom(.9, undefined, true);
  motion.stop();
  advance(300);
  assert.equal(commits.length, 1);
});
