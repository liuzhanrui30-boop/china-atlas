import assert from 'node:assert/strict';
import {test} from 'node:test';
import {auditLayout} from './review-layout.mjs';

const frame = {left: 16, right: 304, top: 10, bottom: 60, clipX: true, clipY: true, dx: 450, x: 0, dy: 0, y: 0};
const chip = {el: 1, name: 'One', ids: [0], left: 285, right: 360, top: 24, bottom: 42};
const audit = (frames, fragments, bars = []) => auditLayout({width: 320, height: 844, issues: [], frames, fragments, bars}).issues;

test('compact tab titles leave a 12px gap under the fixed bar', () => {
  const page = {width: 390, height: 844, issues: [], frames: [], fragments: [], bars: []};
  assert.deepEqual(auditLayout({...page, tabGap: 0}).issues, ['Less than 12px above the tab title']);
  assert.deepEqual(auditLayout({...page, tabGap: 12}).issues, []);
});

test('a sideways rail must have enough travel to show the whole chip at either end', () => {
  assert.deepEqual(audit([frame], [chip]), []);
  assert.deepEqual(audit([{...frame, x: 450}], [{...chip, left: -165, right: -90}]), []);
  const offscreen = ['Outside screen · One', 'Clipped · One'];
  assert.deepEqual(audit([{...frame, dx: 0}], [chip]), offscreen);
  assert.deepEqual(audit([{...frame, dx: 40}], [chip]), offscreen);
  assert.deepEqual(audit([{...frame, right: 60}], [chip]), offscreen);
  assert.deepEqual(audit([frame, {...frame, dx: 0, left: 280, right: 340}], [{...chip, ids: [1, 0]}]), offscreen);
  assert.deepEqual(audit([frame], [{...chip, top: 4}]), ['Clipped · One']);
});

test('the visible part of a rail and even offscreen siblings still participate in overlap checks', () => {
  const outside = {el: 2, name: 'Two', ids: [], left: 305, right: 319, top: 25, bottom: 45};
  assert.deepEqual(audit([frame], [chip, outside]), []);
  assert.deepEqual(audit([frame], [chip, {...outside, left: 298}]), ['Overlap · Two / One']);
  assert.deepEqual(audit([frame], [chip, {...outside, ids: [0]}]), ['Overlap · Two / One']);
});

test('map text must clear the full control even when its icon has no text', () => {
  const label = {...chip, ids: [], left: 50, right: 100, marker: true};
  const snapshot = {width: 320, height: 844, issues: [], frames: [], bars: [], fragments: [label]};
  const button = {left: 8, right: 54, top: 10, bottom: 56};
  assert.deepEqual(auditLayout({...snapshot, controls: [button]}).issues, ['Map control covers · One']);
  assert.deepEqual(auditLayout({...snapshot, controls: [{...button, right: 50}]}).issues, []);
});

const scroll = {...frame, left: 0, right: 320, top: 0, bottom: 844, end: 1110, dx: 0, dy: 400, y: 50};
const footer = {opaque: true, anchored: true, pinned: true, top: 770, bottom: 844};
const row = {...chip, left: 40, right: 200, top: 790, bottom: 814};
const action = {...row, el: 2, name: 'Two', ids: [], bar: 0};
const overlap = ['Overlap · Two / One'];

test('an opaque fixed header clears rows clipped by a separate scrolling body', () => {
  const body = {...scroll, top: 80, start: -36, y: 132};
  const header = {opaque: true, anchored: true, header: true, top: 0, bottom: 80};
  const title = {...action, top: 22, bottom: 50};
  const behind = {...row, top: 26, bottom: 46};
  assert.deepEqual(audit([body], [behind, title], [header]), []);
  assert.deepEqual(audit([body], [title, behind], [header]), []);
  const unsafe = ['Unsafe header · One'];
  assert.deepEqual(audit([body], [behind], [{...header, anchored: false}]), unsafe);
  for (const change of [{opaque: false}, {anchored: false}])
    assert.deepEqual(audit([body], [behind, title], [{...header, ...change}]), unsafe);
  assert.deepEqual(audit([{...body, dy: 0, y: 0}], [behind, title], [header]), ['Clipped · One', ...unsafe]);
  assert.deepEqual(audit([{...body, start: -60}], [behind, title], [header]), unsafe);
  for (const change of [{clipY: false}, {top: 40}])
    assert.deepEqual(audit([{...body, ...change}], [behind, title], [header]), overlap);
  // Overlapping rows or two labels in the header are still real collisions.
  assert.deepEqual(audit([body], [behind, {...title, ids: [0], bar: undefined}], [header]), overlap);
  assert.deepEqual(audit([body], [{...behind, ids: [], bar: 0}, title], [header]), overlap);
});

test('only an independent opaque footer with room to scroll the last row clear can cover a list', () => {
  assert.deepEqual(audit([scroll], [row, action], [footer]), []);
  assert.deepEqual(audit([{...scroll, bottom: 770}], [action, row], [{...footer, pinned: false}]), []);
  for (const change of [{pinned: false}, {opaque: false}, {anchored: false}]) {
    assert.deepEqual(audit([scroll], [row, action], [{...footer, ...change}]), overlap);
  }
  assert.deepEqual(audit([{...scroll, end: 1130}], [row, action], [footer]), overlap);
  assert.deepEqual(audit([{...scroll, dy: 0}], [row, action], [footer]), overlap);
  assert.deepEqual(audit([scroll], [row, {...action, bar: undefined}], [footer]), overlap);
  assert.deepEqual(audit([scroll], [row, {...action, bar: 0, ids: [0]}], [{...footer, anchored: false}]), overlap);
});

test('a scrolled reply cannot cover the trip label unless their painted parts intersect', () => {
  const body = {...scroll, top: 152, bottom: 665, y: 270};
  const reply = {...row, top: 128, bottom: 149};
  const label = {...action, bar: undefined, top: 122, bottom: 145};
  assert.deepEqual(audit([body], [reply, label]), []);
  assert.deepEqual(audit([body], [label, reply]), []);
  // Two visible texts outside, two inside, and one on each side of the boundary.
  assert.deepEqual(audit([body], [{...reply, ids: []}, label]), overlap);
  const inside = {...reply, top: 157, bottom: 180};
  assert.deepEqual(audit([body], [inside, {...inside, el: 2, name: 'Two'}]), overlap);
  const partial = {...reply, top: 135, bottom: 160};
  assert.deepEqual(audit([body], [partial, {...label, bottom: 151}]), []);
  assert.deepEqual(audit([body], [partial, {...label, top: 155, bottom: 175}]), overlap);
  assert.deepEqual(audit([body], [{...reply, top: 638, bottom: 678}, {...label, top: 666, bottom: 687}]), []);
});

test('the window, nested vertical clips and horizontal clips all trim the collision area', () => {
  const inner = {...scroll, top: 50, bottom: 350, y: 140};
  const outer = {...scroll, top: 110, bottom: 250, y: 90, clipX: false};
  const item = {...row, ids: [0, 1], top: 95, bottom: 120};
  const floating = {...action, bar: undefined, top: 90, bottom: 108};
  assert.deepEqual(audit([inner, outer], [item, floating]), []);
  assert.deepEqual(audit([inner, outer], [item, {...floating, bottom: 118}]), overlap);
  const clipped = {...frame, dx: 0, clipY: false, right: 170};
  // The hidden overflow is still a clipping defect, not a text collision.
  assert.deepEqual(audit([clipped, outer], [{...item, top: 115, bottom: 135},
    {...floating, left: 174, top: 115, bottom: 135}]), ['Clipped · One']);
  const page = {width: 320, height: 1800, viewportHeight: 108, issues: [], frames: [], bars: []};
  const fragments = [{...item, ids: []}, {...floating, top: 109, bottom: 123}];
  assert.deepEqual(auditLayout({...page, fragments}).issues, []);
  assert.deepEqual(auditLayout({...page, viewportHeight: 120, fragments}).issues, overlap);
  assert.deepEqual(audit([], [{...item, ids: [], top: -25, bottom: 4},
    {...floating, top: -28, bottom: 0}]), []);
});
