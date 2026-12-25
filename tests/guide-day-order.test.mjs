import assert from 'node:assert/strict';
import {test} from 'node:test';
import {guidePlans,guideStart,publicGuides} from '../deploy/guide-data.mjs';
import {cities,places} from '../src/catalog.ts';
import {holidayOn} from '../src/holidays.ts';
import {buildTrip,nextDate,templates} from '../src/planner.ts';
import {visitIssues} from '../src/regionPlan.ts';
import {regions} from '../src/regions.ts';
import {signatures} from '../src/signatures.ts';

test('public guides put sights after arrival or an incoming transfer and before departure',()=>{
  const guides=publicGuides();
  for(const [lang,arrival,transfer,departure,palace,wall] of [
    ['en','Arrival','Transfer','Departure','Forbidden City','Mutianyu Great Wall'],['zh','抵达','换城','离开','故宫','慕田峪长城'],
  ]){
    const days=guides.filter(g=>!g.region).flatMap(g=>g[lang].days.map(([,plan])=>plan));
    assert.equal(guides.find(g=>g.path==='city/beijing')[lang].days[1][1],wall);
    assert.equal(guides.find(g=>g.path==='city/beijing')[lang].days.at(-1)[1],palace+' · '+departure);
    for(const guide of guides){
      assert.doesNotMatch(JSON.stringify(guide[lang].days),
        /\d{4}-\d{2}-\d{2}|(?:mon|tues|wednes|thurs|fri|satur|sun)day|(?:星期|周)[一二三四五六日天]|(?:Jan(?:uary)?\s+\d|\d+月\d+日)/i,guide.path);
    }
    for(const stage of [arrival,transfer,departure]){
      const withSights=days.filter(plan=>plan.includes(' · ')&&plan.split(' · ').includes(stage));
      assert.ok(withSights.length,stage);
      for(const plan of withSights)assert.equal(plan.split(' · ').at(stage===departure?-1:0),stage,plan);
    }
  }
});

const stops=trip=>trip.days.flatMap(day=>day.stops);
test('weekly closures cost no city or route its first feasible signature sight',()=>{
  const plans=guidePlans();
  assert.ok([2,3,4].includes(new Date(guideStart).getUTCDay()));
  const withoutWeekdays=places.map(({closure,...place})=>place);
  for(const trip of [...Object.values(cities).map(plans.city),...templates.map(plans.route)]){
    assert.equal(trip.preferences.start,guideStart);
    const actual=stops(trip);
    // Keep arrival, transfer and departure limits identical. A short stay
    // can lack a full day for an excursion even when every weekday is open.
    const possible=stops(buildTrip(trip.preferences,withoutWeekdays));
    for(const city of trip.preferences.cities){
      const first=signatures[city].find(id=>possible.includes(id));
      assert.ok(first&&actual.includes(first),trip.preferences.cities+' · '+city+' · '+first);
    }
    for(const day of trip.days){
      assert.equal(holidayOn(day.date),undefined);
      for(const id of day.stops)assert.notEqual(places.find(p=>p.id===id).closure,new Date(day.date).getUTCDay(),id);
    }
  }
  for(const {id} of regions){
    const plan=plans.region(id);
    assert.equal(plan.start,guideStart);
    assert.deepEqual(visitIssues(plan),[],id);
  }
});

test('only long whole-place closures affect undated city, route and regional guides',()=>{
  const reference=guidePlans([]);
  const beijing=plans=>[stops(plans.city(cities.beijing)).includes('palace'),
    stops(plans.route(templates[0])).includes('palace'),plans.region('bj').order.includes(0)];
  const notice={id:'palace',closed:true,from:guideStart,until:nextDate(guideStart,26)};
  assert.deepEqual(beijing(reference),[true,true,true]);
  for(const record of [notice,{...notice,closed:false,until:null},{...notice,from:nextDate(guideStart,10),until:null}]){
    assert.deepEqual(beijing(guidePlans([record])),[true,true,true]);
  }
  for(const until of [nextDate(guideStart,27),null]){
    assert.deepEqual(beijing(guidePlans([{...notice,until}])),[false,false,false]);
  }
  const plans=guidePlans();
  assert.ok(reference.region('ha').order.includes(3));
  assert.ok(!plans.region('ha').order.includes(3));
  for(const trip of [...Object.values(cities).map(plans.city),...templates.map(plans.route)]){
    for(const id of ['ly-museum','qd-beer'])assert.ok(!stops(trip).includes(id),id);
  }
});
