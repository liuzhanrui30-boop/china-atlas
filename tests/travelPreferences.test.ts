import assert from 'node:assert/strict';
import {test} from 'node:test';
import {schedule, tripSpec} from '../src/agent';
import {cities, places} from '../src/catalog';
import {estimateTrip} from '../src/estimate';
import {availableStopsForDay,buildTrip,defaultPreferences,preferencesError,replacements,resolvePins,type Preferences} from '../src/planner';
import {readSharedTrip,tripCode} from '../src/transfer';
import {shortDays,suitableDishes,suitableStop} from '../src/travelPreferences';
import {isTrip} from '../src/tripsStore';

const base:Preferences={...defaultPreferences(5,['beijing']),start:'2030-05-08',people:3};
function workload(p:Preferences) {
  return buildTrip(p).days.map(day=>day.stops.reduce((sum,id)=>sum+places.find(place=>place.id===id)!.minutes,0));
}

test('young children and older travellers each reduce sightseeing time and inform cost estimates',()=>{
  const usual=workload(base);
  assert.ok(Math.max(...usual)>=420);
  for (const p of [{...base,childAges:[0,6]},{...base,seniors:1}]) {
    assert.ok(shortDays(p));
    assert.ok(Math.max(...workload(p))<=240);
    assert.ok(workload(p).reduce((a,b)=>a+b)<usual.reduce((a,b)=>a+b));
    const estimate=estimateTrip(buildTrip(p),places);
    assert.equal(estimate.seniors,p.seniors??0);
    assert.equal(estimate.children,p.childAges?.length??0);
  }
  assert.deepEqual(workload({...base,childAges:[null,12]}),usual);
});

test('stair warnings apply to automatic stops, must-sees, additions and replacements for both mobility choices',()=>{
  const tower=places.find(p=>p.id==='drum-tower')!,potala=places.find(p=>p.id==='ls-potala')!;
  assert.ok(buildTrip(base,places,[tower.id]).days.some(d=>d.stops.includes(tower.id)));
  for (const mobility of ['limited','wheelchair'] as const) {
    const p={...base,mobility};
    for(const place of [tower,potala,{...tower,note:'Long stairs to the exit.'}])
      assert.equal(suitableStop(place,p),false);
    assert.equal(suitableStop(places.find(v=>v.id==='palace')!,p),true);
    const trip=buildTrip(p,places,[tower.id]);
    assert.deepEqual(resolvePins(p,[tower.id],places).missing,[tower.id]);
    trip.days.forEach((day,i)=>{
      assert.ok(!day.stops.includes(tower.id));
      assert.ok(!availableStopsForDay(trip,i).some(place=>place.id===tower.id));
      for(const id of day.stops) assert.ok(!replacements(trip,i,id).some(place=>place.id===tower.id));
    });
  }
});

test('actual displayed visit times use the chosen start, arrival allowance and departure cutoff',()=>{
  const p={...base,startTime:'11:00',arrivalTime:'16:00',departureTime:'12:00'};
  const trip=buildTrip(p);
  const rows=trip.days.map(day=>schedule(day,places,9));
  assert.match(rows[0]![0]!.when,/^17:30/);
  assert.match(rows[1]![0]!.when,/^11:00/);
  assert.deepEqual(rows.at(-1),[]);
  assert.deepEqual(buildTrip({...p,arrivalTime:'23:30'}).days[0]!.stops,[]);
  assert.deepEqual(buildTrip({...p,days:1}).days[0]!.stops,[]);
  assert.equal(buildTrip({...p,arrivalTime:'06:00'}).days[0]!.agent?.startTime,'11:00');
  const multiple=buildTrip({...defaultPreferences(),startTime:'10:00'});
  assert.ok(multiple.days.some(d=>d.rail));
  assert.ok(multiple.days.filter(d=>d.rail).every(d=>!d.agent?.startTime));
});

test('diet filters require explicit evidence for every need and never guarantee allergy safety',()=>{
  const dishes=Object.values(cities).flatMap(c=>c.dishes??[]);
  const mild=suitableDishes(dishes,['noSpice']);
  assert.ok(mild.length>0 && mild.length<dishes.length);
  assert.ok(mild.every(d=>d.spice==='None'));
  const plain=mild[0]!;
  assert.deepEqual(suitableDishes([plain],['halal']),[]);
  assert.deepEqual(suitableDishes([plain],['vegetarian']),[]);
  const tagged={...plain,tags:['halal','vegetarian']};
  assert.deepEqual(suitableDishes([tagged],['halal','vegetarian','noSpice']),[tagged]);
  assert.deepEqual(suitableDishes([tagged],['allergies']),[]);
  assert.deepEqual(suitableDishes([tagged],['vegetarian','allergies']),[]);
  assert.deepEqual(suitableDishes(dishes),dishes);
});

test('hotel level changes lodging independently of the daily budget',()=>{
  const basic=estimateTrip(buildTrip({...base,budget:'Value'}),places);
  const upgrade=estimateTrip(buildTrip({...base,budget:'Value',hotel:'Premium'}),places);
  assert.ok(upgrade.hotel[0]>basic.hotel[0]);
  assert.deepEqual(upgrade.food,basic.food);
  assert.deepEqual(upgrade.local,basic.local);
});

test('local answers survive serialization and stay out of public links and assistant preferences',()=>{
  const p:Preferences={...base,childAges:[4],seniors:1,mobility:'limited',foodNeeds:['allergies','noSpice'],
    arrivalPoint:'PRIVATE AIRPORT',departurePoint:'PRIVATE STATION',arrivalTime:'20:00',departureTime:'12:00',
    startTime:'10:00',hotel:'Value',flexible:true,month:'2030-05'};
  const trip=JSON.parse(JSON.stringify(buildTrip(p)));
  assert.ok(isTrip(trip));
  assert.deepEqual(trip.preferences,p);
  const shared=tripCode(trip);
  for (const value of [decodeURIComponent(shared),JSON.stringify(tripSpec(trip))]) {
    assert.doesNotMatch(value,/childAges|seniors|mobility|foodNeeds|allergies|PRIVATE|arrivalPoint|departureTime|flexible/);
  }
  assert.doesNotMatch(decodeURIComponent(shared),/10:00|20:00/);
  assert.deepEqual(readSharedTrip(shared,places)?.days.map(d=>d.stops),trip.days.map(d=>d.stops));
  assert.ok(isTrip(buildTrip(base)));
});

test('invalid new fields do not admit a malformed saved trip',()=>{
  for (const invalid of [{childAges:[-1]},{childAges:[18]},{childAges:[0,1,2],seniors:1},{seniors:-1},
    {mobility:'other'},{foodNeeds:['unknown']},{arrivalTime:'24:10'},{departureTime:'10:70'},
    {startTime:'1:00'},{month:'2030-13'},{hotel:'other'},{arrivalPoint:1},{defaults:'pace'}]) {
    const p={...base,...invalid} as Preferences;
    assert.ok(preferencesError(p),JSON.stringify(invalid));
    assert.equal(isTrip({...buildTrip(base),preferences:p}),false);
  }
});
