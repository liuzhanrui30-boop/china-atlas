import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog.ts';
import {makePlan,reviseDay,tripSpec} from '../src/agent.ts';
import {editDay} from '../src/dayEdits.ts';
import {dayTimeline} from '../src/dayTimeline.ts';
import {toChinese} from '../src/language.ts';
import {begin,preferences} from '../src/planFlow.ts';
import {buildTrip,defaultPreferences,resolvePins,swapStop,visitLimit} from '../src/planner.ts';
import {gapText,sightWarnings} from '../src/signatureAdvice.ts';
import {loadSightGuides} from '../src/sightGuides.ts';
import {readSharedTrip,tripCode} from '../src/transfer.ts';
import {isTrip} from '../src/tripsStore.ts';

const date='2030-05-08';
const beijing=defaultPreferences(7,['beijing'],date);
const wall='great-wall';
const sight=id=>places.find(p=>p.id===id);
const warnings=(trip,saved=false)=>sightWarnings(trip,places,saved);
const hasWall=trip=>trip.days.some(d=>d.stops.includes(wall));

test('the photographed review names the walking limit once and the itinerary stays quiet',()=>{
  const p={...defaultPreferences(7,['beijing','xian'],date),people:3,childAges:[4],mobility:'limited',
    interests:['History'],pace:'Relaxed',startTime:'10:00',arrivalTime:'16:00',departureTime:'12:00'};
  const t=buildTrip(p,places,['palace']);
  assert.ok(t.days.some(d=>d.stops.includes('palace')));
  assert.ok(t.days.some(d=>d.stops.includes('army')));
  assert.ok(!hasWall(t));
  for(const trip of [t,buildTrip(preferences(begin({},t).answers,date),places,t.mustSee)]){
    const gaps=warnings(trip);
    assert.equal(gaps.length,1);
    assert.equal(gaps[0].place.id,wall);
    assert.deepEqual(gapText(gaps[0],false,s=>s),{message:'Mutianyu Great Wall is left out because of limited walking.',action:undefined});
    assert.deepEqual(gapText(gaps[0],true,toChinese),{message:'因步行受限，未安排慕田峪长城。',action:undefined});
    assert.deepEqual(warnings(trip,true),[]);
  }
});

test('access notes and shorter days explain only real limits and keep must-sees protected',()=>{
  for(const [pref,choice,en,zh] of [
    [{mobility:'limited'},'limited','limited walking','步行受限'],
    [{mobility:'wheelchair'},'wheelchair','Wheelchair','使用轮椅'],
    [{people:2,childAges:[4]},'children','young children','年幼'],
    [{people:2,seniors:1},'seniors','older travellers','年长旅客'],
    [{startTime:'12:00'},'start','start time','出发时间'],
  ]){
    const p={...beijing,...pref};
    const trip=buildTrip(p),g=warnings(trip).find(g=>g.place.id===wall);
    assert.equal(g.choice,choice);
    assert.equal(g.plan,undefined);
    for(const [chinese,word] of [[false,en],[true,zh]]){
      const line=gapText(g,chinese,chinese?toChinese:s=>s);
      assert.ok(line.message.includes(word));assert.equal(line.action,undefined);
    }
    assert.ok(!warnings(trip,true).some(g=>g.place.id===wall));
    assert.deepEqual(resolvePins(p,[wall],places).missing,[wall]);
  }
  const limited={...beijing,mobility:'limited'};
  assert.equal(visitLimit({...sight('palace'),minutes:60,note:'Stairs at the entrance.'},limited),'limited');
  assert.equal(visitLimit(sight('li-river'),limited),undefined,'sailing is also a transfer');
  const short=buildTrip({...beijing,days:2});
  assert.equal(warnings(short,true).find(g=>g.place.id===wall).extra,1);
  const mixed=buildTrip({...limited,days:2});
  assert.ok(warnings(mixed,true).some(g=>g.place.id==='palace'&&g.plan));
  assert.ok(!warnings(mixed,true).some(g=>g.place.id===wall));
});

test('saved removals and swaps stay skipped on reload, sharing and rebuild, with undo intact',async()=>{
  const original=buildTrip({...beijing,excluded:['summer-palace']},places,[wall]);
  const index=original.days.findIndex(d=>d.stops.includes(wall));
  original.checked=['book-'+wall,'data'];original.visited=[wall];
  const snapshot=structuredClone(original);
  const source={trip:original,catalog:places};
  const view=dayTimeline(source,index,'en',await loadSightGuides('beijing'));
  const other=view.day.options.find(s=>!s.closed&&sight(s.id));
  assert.ok(other);
  for(const trip of [swapStop(original,index,wall),swapStop(original,index,wall,other.id),
    editDay(source,view,{kind:'remove',id:wall}).trip,editDay(source,view,{kind:'replace',id:wall,with:other.id}).trip]){
    assert.ok(isTrip(JSON.parse(JSON.stringify(trip))));
    assert.deepEqual(trip.preferences.excluded,['summer-palace',wall]);
    assert.deepEqual(trip.mustSee,[]);assert.deepEqual(trip.checked,['data']);assert.deepEqual(trip.visited,[]);
    const form=preferences(begin({},trip).answers,date);
    for(const copy of [trip,readSharedTrip(tripCode(trip),places),buildTrip(form,places,trip.mustSee)]){
      assert.ok(copy);assert.ok(!hasWall(copy));
      for(const saved of [true,false])assert.ok(!warnings(copy,saved).some(g=>g.place.id===wall));
    }
  }
  assert.deepEqual(original,snapshot);
});

test('a manual Helper day edit respects exclusions without suppressing unrelated fixes',()=>{
  const spec=tripSpec(buildTrip(beijing));
  const index=makePlan(spec).days.findIndex(d=>d.stops.includes(wall));
  const edited=reviseDay(spec,{day:index+1,stops:[]});
  assert.ok(edited.excluded.includes(wall));
  for(const t of [makePlan(edited),makePlan({...edited,details:[]})]){
    assert.ok(!hasWall(t));
    assert.ok(!warnings(t).some(g=>g.place.id===wall));
  }
  assert.deepEqual(spec.excluded,[]);
});
