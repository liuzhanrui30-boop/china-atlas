import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ticketGates,wayfinding} from '../src/wayfinding';
import {amap,apple,destination,related} from '../src/visit';
import {directions} from '../src/services';
import {places} from '../src/catalog';
import visits from '../src/visitRoutes.json';

test('the 136 route pins have offline arrival notes in both languages',()=>{
  const pins=new Set<string>();
  for(const s of Object.values(visits).flat()){
    assert.ok(s.pin&&!pins.has(s.pin),s.pin);
    pins.add(s.pin);
    const en=wayfinding(s.pin,false),cn=wayfinding(s.pin,true);
    assert.ok(en?.tip&&cn?.tip);
    assert.notEqual(en.tip,cn.tip);
    assert.ok(en.source?.startsWith('https://'),s.pin);
  }
  assert.equal(pins.size,136);
  for(const [key,id] of Object.entries(related)){
    const place=places.find(p=>p.id===id)!;
    assert.ok(wayfinding(destination(id,place.address),false),key);
  }
});

test('public alternatives map back to their own gate, custom pickup details are preserved',()=>{
  const seen=new Set<string>();
  for(const [key,choice] of Object.entries(ticketGates)){
    const first=choice.list[0]!;
    const rows:Record<string,{pin:string}[]>=visits;
    assert.equal(first.pin,rows[key.slice(0,2)]![Number(key[2])]!.pin);
    if(related[key]){
      const place=places.find(p=>p.id===related[key])!;
      assert.equal(wayfinding(place.address,false)?.choice,choice);
    }
    for(const [i,g] of choice.list.entries()){
      assert.ok(!seen.has(g.pin)&&g.en&&g.zh);
      seen.add(g.pin);
      const match=wayfinding(g.pin,false);
      assert.equal(match?.index,i);
      assert.equal(match?.choice,choice);
      assert.equal(wayfinding(g.pin+' 酒店前台',true),undefined);
    }
  }
  assert.equal(seen.size,18);
  assert.equal(wayfinding('厦门邮轮中心厦鼓码头',false)?.choice,ticketGates.fj0);
  assert.equal(wayfinding('不明地点',false),undefined);
  assert.equal(wayfinding('__proto__',false),undefined);
});

test('Apple and Google receive the selected mode and explicit start point, Amap searches only the destination',()=>{
  const place='苏州 中山路 11 号 & 西门? A#5 + č',hotel='上海 A & B 酒店';
  for(const mode of ['walking','driving','transit'] as const){
    const a=new URL(apple(place,mode,hotel)),g=new URL(directions(place,mode,hotel));
    assert.equal(a.pathname,'/directions');
    for(const u of [a,g])assert.equal(u.searchParams.get('destination'),place);
    assert.equal(a.searchParams.get('source'),hotel);
    assert.equal(g.searchParams.get('origin'),hotel);
    assert.equal(a.searchParams.get('mode'),mode);
    assert.equal(g.searchParams.get('travelmode'),mode);
  }
  assert.equal(new URL(apple(place)).searchParams.get('source'),null);
  const map=new URL(amap(place));
  assert.equal(map.searchParams.get('keyword'),place);
  assert.equal(map.searchParams.get('callnative'),'1');
  assert.equal(map.searchParams.size,3);
});
