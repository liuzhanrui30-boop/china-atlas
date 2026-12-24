import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ticketGates,wayfinding} from '../src/wayfinding';
import {amap,apple,destination,related} from '../src/visit';
import {directions} from '../src/services';
import {places} from '../src/catalog';
import {dayTimeline} from '../src/dayTimeline';
import {printableTimeline} from '../src/dayPrint';
import {buildTrip,defaultPreferences} from '../src/planner';
import {regionEstimate} from '../src/regionBudget';
import {regionCalendar,regionTravelCard} from '../src/regionFiles';
import {defaultRegionPlan,regionalDays,regionalGuide} from '../src/regionPlan';
import {regionalTasks} from '../src/regionTasks';
import {loadSightGuides} from '../src/sightGuides';
import {calendarFile,travelCardFile} from '../src/tripFiles';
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

test('the Yulong driver card and walking guide start at the same bridge in city and regional plans',async()=>{
  const place=places.find(p=>p.id==='yulong-river')!;
  const guides=await loadSightGuides('guilin'),walk=guides[place.id]!;
  const pin=destination(place.id,place.address);
  assert.equal(pin,'阳朔遇龙桥');
  assert.match(place.address,/阳朔县.*遇龙桥$/);
  assert.ok(place.free&&!place.reservation);
  assert.match(walk.steps[0]!.name[1],/遇龙桥/);
  assert.match(walk.entry[0],/^Start at Yulong Bridge/);
  assert.match(walk.entry[1],/^从遇龙桥出发/);
  const directions=[
    'Start the riverside walk at Yulong Bridge. Rafting leaves from the pier printed on your ticket.',
    '从遇龙桥出发，沿河步行。竹筏从票面注明的码头出发。',
  ] as const;
  const start='2027-04-07',plan=defaultRegionPlan('gx',start);
  const trip=buildTrip({...defaultPreferences(4,['guilin']),start,people:3,childAges:[5]});
  const [cruise,river]=regionalGuide('gx').stops;
  assert.equal(cruise!.mode,'b');
  assert.equal(river!.mode,'m');
  assert.equal(river!.pin,pin);
  assert.ok(!regionEstimate({...plan,order:[1]}).breakdown.some(b=>b.name==='Sights & activities'));
  for(const lang of ['en','zh'] as const){
    const k=lang==='zh'?1:0;
    assert.equal(wayfinding(pin,lang==='zh')?.tip,directions[k]);
    assert.ok(regionalTasks(plan,lang).find(t=>t.pick===1)?.detail.includes(directions[k]));
    for(const [source,index,id] of [
      [{trip,catalog:places},trip.days.findIndex(d=>d.stops.includes(place.id)),place.id],
      [{plan},regionalDays(plan).findIndex(d=>d.picks.includes(1)),'gx1'],
    ] as const){
      assert.ok(index>=0);
      const {items}=dayTimeline(source,index,lang,guides);
      const approach=items.find(r=>r.id==='move:'+id)!;
      assert.equal(approach.pin,pin);
      assert.notEqual(approach.mode,'ferry');
      assert.equal(items.find(r=>r.id==='visit:'+id)?.pin,pin);
      const print=await printableTimeline(source,lang,index);
      assert.ok(print.includes('请带我去 '+pin)&&print.includes(walk.entry[k]));
      assert.ok(print.includes(directions[k]));
      assert.equal(print.match(/\bpier\b|码头/g)?.length,1);
    }
    for(const file of [calendarFile(trip,places,lang),travelCardFile(trip,places,lang),
      regionCalendar(plan,lang),regionTravelCard(plan,lang)]){
      assert.ok(file.replaceAll('\r\n ','').includes(pin));
      assert.doesNotMatch(file,/金龙桥|遇龙河码头|遇龙桥码头/);
    }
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
