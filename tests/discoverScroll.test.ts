import assert from 'node:assert/strict';
import {test, type TestContext} from 'node:test';
import {bindDiscoverScroll} from '../src/discoverScroll';

function setup(t: TestContext, compact = true) {
  const host = new EventTarget(), card = new EventTarget(), route = new EventTarget(), outside = new EventTarget();
  const sheet = Object.assign(new EventTarget(), {
    scrollTop: 122, contains: (node: EventTarget) => node === card || node === route,
  });
  const cities = Object.assign(new EventTarget(), {
    ownerDocument: {defaultView: host}, scrollLeft: 94, contains: (node: EventTarget) => node === card,
    closest: () => compact ? sheet : null,
  });
  const x: number[] = [], y: number[] = [];
  const detach = bindDiscoverScroll(cities as unknown as HTMLElement, v => x.push(v), v => y.push(v));
  t.after(detach);
  const send = (type: string, target: EventTarget, fields = {}) => {
    const event = Object.assign(new Event(type, {cancelable: true}), {
      pointerType: 'touch', isPrimary: true, touches: [{}], ...fields,
    });
    Object.defineProperty(event, 'target', {value: target});
    (type === 'pointercancel' ? compact ? sheet : cities : host).dispatchEvent(event);
    assert.equal(event.defaultPrevented, false);
    return event.cancelBubble;
  };
  return {sheet, cities, card, route, outside, x, y, send, detach};
}

test('the city rail preserves presses, the first native scroll and independent route and panel movement', t => {
  const {cities, sheet, card, route, outside, send, x, y} = setup(t);
  assert.equal(send('scroll', cities), false);
  assert.equal(send('pointercancel', card), false);
  assert.equal(send('touchmove', card), false);
  assert.equal(send('scroll', cities), false);
  assert.equal(send('scroll', cities), true);
  assert.equal(send('touchmove', card), true);
  assert.equal(send('touchmove', outside), false);
  assert.equal(send('scroll', sheet), false);
  assert.equal(send('scroll', route), false);
  cities.scrollLeft = 121;
  assert.equal(send('scroll', cities), true);
  assert.deepEqual(x, [94, 121]);
  assert.deepEqual(y, []);
  assert.equal(send('touchend', card), false);
  assert.equal(send('scroll', cities), false);
  assert.equal(send('touchmove', card), false);
});

test('vertical swipes from either rail update only the panel and leave the next gesture alone', t => {
  const {sheet, cities, card, route, outside, x, y, send} = setup(t);
  for (const target of [card, route]) {
    send('pointercancel', target);
    assert.equal(send('scroll', outside), false);
    assert.equal(send('scroll', sheet), false);
    assert.equal(send('touchmove', target), true);
    assert.equal(send('scroll', sheet), true);
    assert.equal(send('scroll', cities), false);
    assert.equal(send('touchcancel', target), false);
    assert.equal(send('scroll', sheet), false);
  }
  assert.deepEqual(x, []);
  assert.deepEqual(y, [122, 122]);
});

test('route snaps and other pointers cannot arm the shortcut for city scrolls', t => {
  const {cities, card, route, send, x} = setup(t);
  for (const fields of [{pointerType:'mouse'}, {pointerType:'pen'}, {isPrimary:false}]) {
    send('pointercancel', card, fields);
    assert.equal(send('scroll', cities), false);
    assert.equal(send('scroll', cities), false);
  }
  send('pointercancel', route);
  assert.equal(send('scroll', route), false);
  assert.equal(send('scroll', cities), false);
  assert.equal(send('scroll', cities), false);
  assert.equal(send('touchmove', route), false);
  assert.deepEqual(x, []);
});

test('another finger, blur and unmount restore normal event delivery on a wide screen', t => {
  const {cities, card, send, detach} = setup(t, false);
  for (const end of ['touchstart', 'touchmove', 'blur', 'detach']) {
    send('pointercancel', card);
    send('scroll', cities);
    assert.equal(send('touchmove', card), true);
    if (end === 'detach') detach();
    else assert.equal(send(end, card, {touches: [{}, {}]}), false);
    assert.equal(send('touchmove', card), false);
    assert.equal(send('scroll', cities), false);
  }
  send('pointercancel', card);
  send('scroll', cities);
  assert.equal(send('touchmove', card), false);
});
