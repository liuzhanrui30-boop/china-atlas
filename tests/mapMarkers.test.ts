import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {citySlots, markerBounds, type CitySlot} from '../src/mapMarkers';
import {fit, markerLayout, markerNames, national, phoneMapReservations, type Box} from '../src/mapLayout';
import {templates, templatePreferences, tripRoute} from '../src/planner';

const width = 390, height = 304;
function layout(box: Box, routeIndex = 0, reset = true) {
  return markerLayout(box, width, height, tripRoute(templatePreferences(templates[routeIndex]!)),
    x => x, phoneMapReservations(width, height, 132, reset), 1, [], true);
}
function visible(slots: CitySlot[]) {
  return slots.filter(s => s.visible).map(s => s.pin);
}

test('first pan keeps all 16 existing buttons mounted and exposes exactly the six new hit boxes', () => {
  const base = fit(national, width, height);
  const start = layout(base, 0, false);
  const moved = layout([base[0]-143*base[2]/width, base[1]-92*base[2]/width, base[2], base[3]]);
  assert.equal(start.length, 8);
  assert.equal(moved.length, 3);
  const original = citySlots([], start);
  const next = citySlots(original, moved);
  assert.deepEqual(visible(next), moved);
  assert.deepEqual(next.map(s=>s.pin.id), original.map(s=>s.pin.id));
  assert.ok(next.every(s => s.label?.label));
  assert.equal(next.filter(s=>!s.visible).length, 5);
  assert.deepEqual(visible(original), start, 'aborted work cannot hide the live map');
  assert.deepEqual(citySlots(next, start), original);
  const css = readFileSync('src/motion.ts','utf8');
  assert.match(css, /button\[data-marker\]\[hidden\]\{display:none\}/);
});

test('the recorded east China pinch keeps both controls for Nanjing, even when they leave the view', () => {
  // Recover the plane from R9b5's SVG viewBox and overscan.
  const unit = 134.17105263157893 / 1030;
  const x = 437.81447368421055 + 320*unit, y = 175.7578947368421 + 388*unit;
  const zoom = fit(national,width,height)[2]/16/width;
  const before = layout([x,y,width*unit,height*unit], 1);
  const after = layout([x + 195*(unit-zoom),y + 92*(unit-zoom),width*zoom,height*zoom], 1);
  const slots = citySlots(citySlots([],before),after);
  assert.deepEqual(visible(slots),after);
  assert.deepEqual(slots.filter(s=>!s.visible && s.label).map(s=>s.pin.id),['nanjing']);
  assert.equal(slots.length,4);
  assert.equal(after.length,3);
  // Reorder the route and drop just one name. Its dot remains reachable.
  const dot = {...after[0]!,label:undefined};
  const partial = citySlots(slots,[dot]);
  assert.deepEqual(visible(partial),[dot]);
  assert.equal(partial.find(s=>s.visible)!.label,after[0]);
  assert.deepEqual(visible(citySlots(partial,before)),before);
});

test('the retained set stays bounded and preserves painting and hit order through every route change', () => {
  let slots: CitySlot[] = [];
  for (let repeat=0;repeat<3;repeat++) for (let i=0;i<6;i++) {
    const pins = layout(fit(national,width,height),i);
    slots = citySlots(slots,pins);
    assert.deepEqual(visible(slots),pins);
    assert.equal(new Set(slots.map(s=>s.pin.id)).size,slots.length);
    assert.ok(slots.length<=Object.keys(markerNames).length);
  }
});

test('one inset declaration preserves odd, fractional and oversize hit targets without a transform', () => {
  for (const [x,y,w,h] of [[-3.5,77,0,0],[100,80,21,19],[41.75,22.5,66,55]] as const) {
    const bounds = markerBounds(x,y,w,h);
    const [top,, ,left] = bounds.inset.split(' ').map(parseFloat);
    assert.equal(left! + bounds.width/2,x+w/2);
    assert.equal(top! + bounds.height/2,y+h/2);
    assert.ok(bounds.width>=44 && bounds.height>=44);
    const shifted = markerBounds(x+13,y+22,w,h);
    assert.deepEqual((Object.keys(bounds) as (keyof typeof bounds)[]).filter(k=>bounds[k]!==shifted[k]),['inset']);
  }
});

test('each map dot and label has a clear 24px square even on dense short routes', () => {
  for(const [w,h] of [[320,150],[320,214],[375,304],[390,304],[430,304],[768,445]] as const){
    const box=fit(national,w,h);
    const routes=[...templates.map(entry=>tripRoute(templatePreferences(entry))),
      ['shanghai','suzhou','hangzhou','nanjing','huangshan','jingdezhen'] as const,
      ['guangzhou','shenzhen','hongkong','macao'] as const];
    for(const route of routes)for(const quiet of [true,false]){
      const blocked=phoneMapReservations(w,h,132,false);
      const pins=markerLayout(box,w,h,route,name=>name,blocked,1,[],quiet);
      const targets:{x:number;y:number;name:string}[]=[];
      for(const p of pins){
        targets.push({...p.target,name:p.id});
        assert.ok(Math.hypot(p.x-(p.point[0]!-box[0])*(w/box[2]),p.y-(p.point[1]!-box[1])*(w/box[2]))<=6,p.id);
        if(!p.rank)assert.deepEqual(p.target,{x:p.x,y:p.y});
        const r=p.label;
        if(r)targets.push({x:r.x+r.w/2,y:r.y+r.h/2,name:p.id+' label'});
      }
      for(const [i,{x,y,name}] of targets.entries()){
        const context=[w,h,route.join('/'),name].join(' ');
        assert.ok(x>=12&&x<=w-12&&y>=12&&y<=h-12,context);
        for(const b of blocked)assert.ok(x+12<=b.x+.001||x-12>=b.x+b.w-.001||y+12<=b.y+.001||y-12>=b.y+b.h-.001,context+' under control');
        for(const b of targets.slice(i+1))
          assert.ok(Math.max(Math.abs(b.x-x),Math.abs(b.y-y))>=24-1e-6,context+' overlaps '+b.name);
      }
    }
  }
});
