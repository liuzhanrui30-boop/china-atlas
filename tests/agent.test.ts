import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makePlan, reviseDay, schedule, tripSpec, type PlanSpec } from '../src/agent';
import { places } from '../src/catalog';
import { localAgent } from '../src/localAgent';

const draft:PlanSpec = {
  start:'2030-09-17', cities:['chengdu'],days:5, interests:['Nature','Food'], pace:'Relaxed',
  budget:'Value',mustSee:['panda-base'],excluded:[],roundTrip:false,startHour:9,
  details:[{day:2,stops:['panda-base'],startTime:'08:30',note:'Stay for tea'}],
};
test('projection omits hotel, notes, task completion, visits and assistant annotations',()=>{
  const trip=makePlan(draft);
  trip.stays={chengdu:'PRIVATE'}; trip.checked=['PRIVATE'];trip.visited=['PRIVATE'];
  trip.days[0]!.custom=[{id:'1',title:'PRIVATE',note:'PRIVATE'}];
  const projection=tripSpec(trip);
  assert.doesNotMatch(JSON.stringify(projection),/PRIVATE|Stay for tea/);
  assert.deepEqual(makePlan(projection).days.map(d=>d.stops),trip.days.map(d=>d.stops));
});
test('day-specific time, note and stops are checked; other days stay untouched',()=>{
  const trip=makePlan(draft);
  const revised=reviseDay(draft,{day:2,startTime:'10:30'});
  const result=makePlan(revised);
  assert.match(schedule(result.days[1]!,places,9)[0]!.when,/^10:30/);
  assert.equal(result.days[1]!.agent?.note,'Stay for tea');
  assert.deepEqual(result.days.slice(2),trip.days.slice(2));
  assert.throws(()=>reviseDay(draft,{day:2,stops:[]}),/Could not fit/);
  assert.throws(()=>reviseDay(draft,{day:3,stops:['great-wall']}),/does not fit/);
  assert.throws(()=>reviseDay(draft,{day:2,startTime:'25:30'}));
  assert.throws(()=>makePlan({...draft,days:0}));
  assert.throws(()=>makePlan({...draft,details:[{day:1,stops:['fiction']}]}));
});
test('offline Q&A preserves an existing plan and local follow-ups are scoped to one day',()=>{
  for (const text of ['How can I pay?', 'How to buy a train ticket?', 'What can I eat?', 'Where should I stay?']) {
    const answer=localAgent(text,draft,places,'en');
    assert.ok(answer.content.length>20); assert.equal(answer.draft,undefined);
  }
  const result=localAgent('第 3 天 10:30 开始', draft, places,'zh');
  assert.equal(result.draft?.details[2]?.startTime,'10:30');
  assert.equal(result.draft?.details[1]?.startTime,'08:30');
});
