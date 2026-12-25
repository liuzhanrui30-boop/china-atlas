import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import type {CityId} from '../src/catalogTypes';
import {classicCities, previewCities, templates} from '../src/homeRoutes';
import {toChinese} from '../src/language';
import {fit, markerLayout, national, phoneMapReservations} from '../src/mapLayout';
import {markerBounds} from '../src/mapMarkers';

// Blink lays out each inset in 1/64 CSS pixels. RN Web measures the plane
// with integer offsetWidth/offsetHeight, even beside a fractional panel.
const css = (n: number) => Math.trunc(n * 64) / 64;
function home(width: number, height: number, route: readonly CityId[], zh = false, scale = 1, safe = false) {
  const phone = width < 945 || width / scale < 930;
  const safeTop = safe ? 47 : 0, tabs = 58 + (safe ? 34 : 0);
  const half = Math.round(Math.max(300, Math.min(440, height / 2)) * Math.min(1.25, scale));
  const top = phone ? 68 + safeTop : 92;
  const left = phone ? 0 : css(Math.min(420, Math.max(360, width * .3)) + 24);
  const bottom = phone ? tabs + Math.min(half, height - tabs - safeTop - 190) - 8 : 24;
  const w = Math.round(width - left), h = height - top - bottom;
  const reserved = phone ? phoneMapReservations(w, h, zh ? 125 : 150, false) : [
    {x:w-330, y:h-bottom-31, w:240, h:65}, {x:w-62, y:h-108, w:68, h:150}, {x:w-62, y:0, w:70, h:62},
  ];
  const pins = markerLayout(fit(national, w, h), w, h, route, zh ? toChinese : s => s, reserved, scale, [], phone);
  function button(name: string, x: number, y: number, w = 0, h = 0) {
    const bounds = markerBounds(x, y, w, h);
    const [dy,,,dx] = bounds.inset.split(' ').map(parseFloat);
    assert.ok(bounds.width >= 44 && bounds.height >= 44, name);
    return {name, x:left + css(dx!) + bounds.width / 2, y:top + css(dy!) + bounds.height / 2,
      width:bounds.width, height:bounds.height};
  }
  // AtlasMap paints the pins first, then the labels. Hidden city slots
  // have no box. All centred ::after squares share the higher z-index.
  const buttons = [...pins.map(p => button(p.id, p.target.x, p.target.y)), ...pins.flatMap(p => {
    const r = p.label;
    return r ? [button(p.id + ' label', r.x, r.y, r.w, r.h)] : [];
  })];
  return {buttons, pins, phone, top, left, w, h, reserved};
}

type Buttons = ReturnType<typeof home>['buttons'];
test('the web hit layer centres a raised 24px square inside each marker button', () => {
  const styles = readFileSync('src/motion.ts', 'utf8');
  const after = styles.match(/button\[data-marker\]::after\s*\{([^}]+)\}/)?.[1];
  assert.ok(after);
  const rules = Object.fromEntries(after.split(';').map(rule => rule.trim().split(/\s*:\s*/)));
  assert.equal(rules.position, 'absolute');
  assert.equal(rules.inset, '0');
  assert.equal(rules.margin, 'auto');
  assert.equal(rules.width, '24px');
  assert.equal(rules.height, '24px');
  assert.equal(rules['z-index'], '1');
});

function lostPoints(buttons: Buttons) {
  const errors = [];
  const front = [...buttons].reverse();
  const layers = [...front.map(b => ({owner:b, w:24, h:24})), ...front.map(b => ({owner:b, w:b.width, h:b.height}))];
  for (const b of buttons) for (const dx of [-11.5, 0, 11.5]) for (const dy of [-11.5, 0, 11.5]) {
    const x = b.x + dx, y = b.y + dy;
    // A point hit can intersect the next box within the same 1px probe.
    const hit = layers.find(({owner:c, w, h}) =>
      x + 1 > c.x - w/2 && x < c.x + w/2 && y + 1 > c.y - h/2 && y < c.y + h/2);
    if (hit?.owner !== b) errors.push({name:b.name, x, y, owner:hit?.owner.name});
  }
  return errors;
}

for (const [width, height, city] of [[320,680,'shanghai'], [1366,900,'chongqing']] as const) {
  test(city + ' keeps the bottom edge of its pin beside its label at ' + width + 'px', () => {
    const {buttons} = home(width, height, classicCities);
    const pin = buttons.find(b => b.name === city), label = buttons.find(b => b.name === city + ' label');
    assert.ok(pin && label);
    assert.deepEqual(lostPoints(buttons), []);
    assert.equal(pin.x, label.x);
    assert.ok(label.y - pin.y >= 25 && label.y - pin.y <= 25 + 1/64, 'use the nearest clear edge');
  });
}

test('home pin and label centres stay clear in both languages, with and without a route, including large text', () => {
  const screens = [[320,680], [375,812], [390,844], [430,932], [768,1024], [1024,768], [1366,900], [1440,900]] as const;
  for (const [width, height] of screens) for (const safe of width <= 768 ? [false,true] : [false])
    for (const scale of [1, 1.4]) for (const zh of [false,true]) for (const route of [[], ...templates.map(previewCities)]) {
      const context = [width, height, safe, scale, zh ? 'zh' : 'en', route.join('/')].join(' ');
      const {buttons, pins, phone, top, left, w, h, reserved} = home(width, height, route, zh, scale, safe);
      assert.ok(buttons.length, context);
      assert.equal(pins.filter(p => p.rank).length, new Set(route).size, context);
      assert.ok(pins.every(p => !p.rank || p.label), context + ' missing route label');
      assert.deepEqual(lostPoints(buttons), [], context);
      for (const [i, b] of buttons.entries()) {
        const x = b.x - left, y = b.y - top, name = context + ' ' + b.name;
        assert.ok(x >= 12 && x <= w-12 && y >= 12 && y <= h-12, name);
        if (phone && Math.abs(x-w/2) < 320+12) assert.ok(y+12 <= h-8, name + ' under sheet');
        for (const r of reserved)
          assert.ok(x+12 <= r.x || x-12 >= r.x+r.w || y+12 <= r.y || y-12 >= r.y+r.h, name + ' under control');
        // Also protect the whole square between the nine browser probes.
        for (const other of buttons.slice(i+1))
          assert.ok(Math.max(Math.abs(b.x-other.x), Math.abs(b.y-other.y)) >= 25, name + ' touches ' + other.name);
      }
    }
});
