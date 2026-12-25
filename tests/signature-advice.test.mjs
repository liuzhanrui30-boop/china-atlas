import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog.ts';
import {buildTrip,defaultPreferences,itineraryDays,minimumTripDays,nextDate,openOn,preferencesError,signatureIds} from '../src/planner.ts';
import {dayTripOption,signatureAdvice} from '../src/signatureAdvice.ts';
import {readSharedTrip,tripCode} from '../src/transfer.ts';

const start='2027-01-13';
const prefs=(n,cities,offset=0)=>defaultPreferences(n,cities.split(' '),nextDate(start,offset));
const ids=t=>new Set(t.days.flatMap(d=>d.stops));
const examples=[
  ['beijing xian',5],['beijing',2],['beijing',3],['beijing xian chengdu shanghai',10],
  ['shanghai hangzhou suzhou',5],['shanghai hangzhou suzhou',6],
  ['hongkong macao',3],['hongkong shenzhen guangzhou',5],['chengdu chongqing',3],
];

function check(t){
  const p=t.preferences,seen=ids(t),gaps=signatureAdvice(t);
  assert.deepEqual(gaps.map(g=>g.place.id),signatureIds(p).filter(id=>!seen.has(id)));
  assert.equal(t.days.length,p.days);
  assert.deepEqual(t.days.map(d=>d.city),itineraryDays(p,places,t.mustSee).map(d=>d.city));
  for(const [i,d] of t.days.entries()){
    assert.equal(d.date,nextDate(p.start,i));
    if(d.rail?.long)assert.deepEqual(d.stops,[]);
    for(const id of d.stops)assert.ok(openOn(places.find(s=>s.id===id),d.date));
  }
  for(const gap of gaps){
    assert.ok(gap.plan,p.cities+' '+p.days+' '+gap.place.id);
    assert.equal(gap.plan.start,p.start);
    assert.equal(gap.plan.days,p.days+(gap.extra??0));
    const repaired=ids(buildTrip(gap.plan,places,t.mustSee));
    assert.ok(repaired.has(gap.place.id));
    for(const id of [...signatureIds(p).filter(id=>seen.has(id)),...t.mustSee??[]])assert.ok(repaired.has(id));
  }
}

test('five days reach the Army and ten days include a real Shanghai evening',()=>{
  const five=buildTrip(prefs(5,'beijing xian'));
  assert.ok(ids(five).has('army'));
  assert.deepEqual(five.days.map(d=>d.city),['beijing','beijing','xian','xian','xian']);
  assert.deepEqual(signatureAdvice(five).map(g=>[g.place.id,g.extra]),[['great-wall',1]]);
  const ten=buildTrip(prefs(10,'beijing xian chengdu shanghai'));
  assert.ok(ids(ten).has('bund')&&ids(ten).has('army')&&ids(ten).has('great-wall'));
  assert.deepEqual(signatureAdvice(ten),[]);
  assert.ok(ten.days.filter(d=>d.city==='shanghai').length>=3);
  for(const trip of [five,ten])assert.deepEqual(readSharedTrip(tripCode(trip),places)?.days,trip.days);
});

test('each requested length and weekday keeps the dates and provides a proven fix for every gap',()=>{
  for(const [cities,days] of examples)for(let weekday=0;weekday<7;weekday++)check(buildTrip(prefs(days,cities,weekday)));
  for(const cities of new Set(examples.map(([route])=>route)))for(let n=6;n<=21;n++){
    const p=prefs(n,cities);
    if(n<minimumTripDays(p)){
      assert.equal(cities,'beijing xian chengdu shanghai');
      assert.ok(preferencesError(p));
    }else check(buildTrip(p));
  }
});

test('a verified night move preserves other first sights, manual stays, pins and exclusions',()=>{
  const p={...prefs(6,'beijing xian'),allocation:[4,2]},snapshot=structuredClone(p);
  const trip=buildTrip(p,places,['palace']);
  const gap=signatureAdvice(trip).find(g=>g.place.id==='army');
  assert.equal(gap.from,'beijing');
  assert.deepEqual(gap.plan.allocation,[3,3]);
  assert.deepEqual(p,snapshot);
  check(trip);
  const pinned=buildTrip(prefs(5,'beijing xian'),places,['great-wall']);
  assert.ok(ids(pinned).has('great-wall'));
  check(pinned);
  const excluded=buildTrip({...prefs(5,'beijing xian'),excluded:['army','great-wall']});
  assert.ok(!ids(excluded).has('army'));
  assert.deepEqual(signatureAdvice(excluded),[]);
  const late=buildTrip({...prefs(4,'beijing'),startTime:'12:00'});
  assert.ok(!ids(late).has('great-wall'));
  assert.equal(signatureAdvice(late).find(g=>g.place.id==='great-wall').plan,undefined);
  const early=buildTrip({...prefs(2,'shanghai suzhou'),departureTime:'13:00'});
  assert.deepEqual(early.days.at(-1).stops,[]);
  const closed=(place,date)=>place.id!=='army'&&openOn(place,date);
  const limited=buildTrip(prefs(6,'beijing xian'),places,undefined,[],[],closed);
  assert.equal(signatureAdvice(limited,places,closed).find(g=>g.place.id==='army').plan,undefined);
});

test('a day trip needs explicit consent for the return and never overrides an airport or booked nights',()=>{
  const p=prefs(3,'hongkong macao');
  const {plan}=dayTripOption(p);
  assert.equal(plan.departure,'hongkong');
  assert.equal(plan.days,p.days);
  assert.equal(p.departure,'macao');
  assert.equal(dayTripOption(p,true),undefined);
  assert.equal(dayTripOption({...p,departureTime:'17:00'}),undefined);
  assert.equal(dayTripOption({...p,allocation:[1,2]}),undefined);
  assert.equal(dayTripOption(prefs(5,'beijing xian')),undefined);
  assert.equal(dayTripOption(prefs(2,'hongkong macao')).plan.days,3);
  const outing=buildTrip(dayTripOption(prefs(4,'chengdu chongqing')).plan);
  const evening=signatureAdvice(outing).find(g=>g.place.id==='hongyadong');
  assert.equal(evening.overnight,'chongqing');
  assert.equal(evening.plan.days,4);
  assert.ok(ids(buildTrip(evening.plan)).has('hongyadong'));
  assert.equal(outing.preferences.dayTrip,true);
});
