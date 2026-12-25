import assert from 'node:assert/strict';
import test, {type TestContext} from 'node:test';
import {scrollCovers, waitForCover} from '../src/railPhotos';

function railFixture(t: TestContext) {
  const frames = new Map<number, FrameRequestCallback>();
  const distant = new Set<number>();
  const host = new EventTarget();
  let id = 0, reads = 0;
  const globals = {
    window: host,
    requestAnimationFrame: (fn: FrameRequestCallback) => { frames.set(++id, fn); return id; },
    cancelAnimationFrame: (key: number) => frames.delete(key),
  };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, {configurable: true, value});
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, name, previous);
      else Reflect.deleteProperty(globalThis, name);
    });
  }
  const rail = Object.assign(new EventTarget(), {
    scrollLeft: 0, clientWidth: 390, getBoundingClientRect: () => ({left: 10}),
  });
  function photo(offset: number) {
    const card = {
      setAttribute: (key: string) => { assert.equal(key, 'data-offrail'); distant.add(offset); },
      removeAttribute: (key: string) => { assert.equal(key, 'data-offrail'); distant.delete(offset); },
      getBoundingClientRect: () => {
        reads++;
        const left = offset + 10 - rail.scrollLeft;
        return {left, right: left + 150};
      },
    };
    return {closest: (selector: string) => selector === '[data-rail]' ? rail : card} as unknown as HTMLElement;
  }
  function flush() {
    assert.equal(frames.size, 1);
    const callbacks = [...frames.values()];
    frames.clear();
    for (const fn of callbacks) fn(0);
  }
  return {rail, frames, host, photo, flush, distant, reads: () => reads};
}

test('photos share one rail frame and use cached positions only on horizontal scroll', t => {
  const {rail, frames, host, photo, flush, distant, reads} = railFixture(t);
  const loaded: number[] = [];
  waitForCover(photo(16), () => loaded.push(16));
  waitForCover(photo(1000), () => loaded.push(1000));
  flush();
  assert.deepEqual(loaded, [16]);
  assert.deepEqual([...distant], [1000]);
  assert.equal(reads(), 2);
  host.dispatchEvent(new Event('scroll'));
  host.dispatchEvent(new Event('pointermove'));
  assert.equal(frames.size, 0);
  rail.scrollLeft = 400;
  rail.dispatchEvent(new Event('scroll'));
  rail.dispatchEvent(new Event('scroll'));
  flush();
  assert.deepEqual(loaded, [16, 1000]);
  assert.equal(distant.size, 0);
  assert.equal(reads(), 2);
  rail.dispatchEvent(new Event('scroll'));
  assert.equal(frames.size, 0);
});

test('resize refreshes the rail bounds and disposing the last photo cancels pending work', t => {
  const {rail, frames, host, photo, flush, reads} = railFixture(t);
  let loaded = 0;
  waitForCover(photo(900), () => loaded++);
  flush();
  assert.equal(loaded, 0);
  rail.clientWidth = 700;
  host.dispatchEvent(new Event('resize'));
  flush();
  assert.equal(reads(), 2);
  assert.equal(loaded, 1);
  const cancel = waitForCover(photo(2000), () => loaded++);
  cancel?.();
  host.dispatchEvent(new Event('resize'));
  rail.dispatchEvent(new Event('scroll'));
  assert.equal(frames.size, 0);
  assert.equal(loaded, 1);
});

test('standalone covers load without a rail', () => {
  let loaded = false;
  waitForCover({closest: () => null} as unknown as HTMLElement, () => { loaded = true; });
  assert.equal(loaded, true);
});

test('the city rail skips frame callbacks inside the cached band and loads at both boundaries', t => {
  const {rail, frames, photo, flush, reads} = railFixture(t);
  const loaded: number[] = [];
  rail.scrollLeft = 500;
  waitForCover(photo(0), () => loaded.push(0));
  waitForCover(photo(1300), () => loaded.push(1300));
  flush();
  for (let x = 500; x < 610; x++) {
    rail.scrollLeft = x;
    rail.dispatchEvent(new Event('scroll'));
  }
  assert.equal(frames.size, 0);
  rail.scrollLeft = 610;
  scrollCovers(rail as unknown as HTMLElement, rail.scrollLeft);
  flush();
  assert.deepEqual(loaded, [1300]);
  rail.scrollLeft = 451;
  scrollCovers(rail as unknown as HTMLElement, rail.scrollLeft);
  assert.equal(frames.size, 0);
  rail.scrollLeft = 450;
  rail.dispatchEvent(new Event('scroll'));
  flush();
  assert.deepEqual(loaded, [1300, 0]);
  assert.equal(reads(), 2);
  scrollCovers(rail as unknown as HTMLElement, 0);
  assert.equal(frames.size, 0);
});
