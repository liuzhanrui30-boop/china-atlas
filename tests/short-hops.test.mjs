import assert from 'node:assert/strict';
import {test} from 'node:test';
import {project} from '../src/backupSchema.ts';
import {cityBookingDays} from '../src/bookingDays.ts';
import {cities,cityIds,places} from '../src/catalog.ts';
import {dayTimeline} from '../src/dayTimeline.ts';
import {estimateTrip,rideBand} from '../src/estimate.ts';
import {hotelKey,hotelStays} from '../src/overnights.ts';
import {buildTrip,defaultPreferences,minimumTripDays,nextDate,preferencesError,tripTasks} from '../src/planner.ts';
import {isShortRail} from '../src/rail.ts';
import {readSharedTrip,tripCode} from '../src/transfer.ts';
import {isTrip} from '../src/tripsStore.ts';

const start='2027-01-13';
const pairs=[
  'beijing tianjin','beijing chengde','xian luoyang','shanghai suzhou','shanghai hangzhou',
  'shanghai nanjing','suzhou hangzhou','suzhou nanjing','hangzhou nanjing','hangzhou huangshan',
  'chengdu chongqing','lijiang dali','guangzhou shenzhen','guangzhou hongkong','shenzhen hongkong',
  'hongkong macao','datong hohhot','wuhan changsha','huangshan jingdezhen',
].flatMap(pair=>[pair.split(' '),pair.split(' ').reverse()]);
const prefs=(n,cities)=>defaultPreferences(n,cities,start);

test('the short-hop list covers both directions and only direct routes with a short option',()=>{
  const actual=cityIds.flatMap(a=>cityIds.filter(b=>isShortRail(a,b)).map(b=>a+' '+b));
  assert.deepEqual(actual.sort(),pairs.map(p=>p.join(' ')).sort());
  for(const route of [['beijing','xian'],['guangzhou','macao'],['beijing','datong']]){
    assert.equal(minimumTripDays(prefs(4,route)),5);
    assert.ok(preferencesError(prefs(4,route)));
  }
  for(const [a,b] of pairs)for(const c of cityIds.filter(c=>a!==c&&isShortRail(b,c))){
    const route=[a,b,c];
    assert.equal(minimumTripDays(prefs(4,route)),4);
    assert.ok(preferencesError(prefs(3,route)));
    const trip=buildTrip(prefs(4,route));
    assert.deepEqual(hotelStays(trip).map(s=>s.nights),[1,1,1],route.join());
    assert.equal(trip.days.length,4);
  }
});

test('every short pair has a usable half day, with luggage at the hotel or station before visiting',()=>{
  for(const route of pairs)for(const days of [2,3]){
    const p=prefs(days,route),key=route.join()+' '+days;
    assert.equal(minimumTripDays(p),2,key);
    assert.ok(preferencesError({...p,days:1}));
    const trip=buildTrip(p),i=trip.days.findIndex(d=>d.rail);
    const day=trip.days[i];
    assert.equal(day.city,route[1],key);
    assert.ok(day.stops.length,key);
    assert.equal(trip.days.length,days,key);
    assert.equal(hotelStays(trip).reduce((sum,b)=>sum+b.nights,0),days-1,key);
    assert.deepEqual(readSharedTrip(tripCode(trip),places)?.days,trip.days,key);
    const {items,visited,conflicts}=dayTimeline({trip,catalog:places},i,'en',{});
    assert.deepEqual(conflicts,[],key);
    for(const id of day.stops)assert.ok(visited.some(v=>v.id===id),key+' '+id);
    const ids=items.map(r=>r.id);
    const expected=days===2?['pack','bags','journey','store','pickup','out']:['pack','bags','journey','checkin'];
    assert.deepEqual(ids.filter(id=>expected.includes(id)),expected,key);
    const visit=items.findIndex(r=>r.stop);
    assert.ok(visit>ids.indexOf(days===2?'store':'checkin'),key);
    if(days===2)assert.ok(visit<ids.indexOf('pickup'),key);
  }
});

test('every short pair can return to one hotel, with the return time and both fares included',()=>{
  for(const route of pairs){
    const p={...prefs(3,route),dayTrip:true,departure:route[0]},key=route.join();
    const trip=buildTrip(p),day=trip.days[1];
    assert.equal(day.rail.sameDayReturn,true,key);
    assert.equal(trip.days[2].rail,undefined,key);
    assert.equal(trip.days[2].city,route[0]);
    assert.ok(isTrip(trip),key);
    assert.equal(tripTasks(trip).filter(t=>t.id.startsWith('hotel-')).length,1);
    assert.deepEqual(hotelStays(trip).map(s=>[s.city,s.nights]),[[route[0],2]]);
    assert.deepEqual([0,1,2].map(i=>hotelKey(trip,i)),Array(3).fill(route[0]));
    assert.deepEqual(cityBookingDays(trip,places,'en')[1].ideas.slice(0,2).map(idea=>idea.title),
      [route.map(id=>cities[id].name).join(' → '),[...route].reverse().map(id=>cities[id].name).join(' → ')]);
    const backup=project('city','example',{name:'Day trip',trip},false);
    assert.equal(backup.trip.preferences.dayTrip,true);
    assert.equal(backup.trip.days[1].rail.sameDayReturn,true);
    assert.deepEqual(project('city','example',backup,false,true),backup);
    const fare=rideBand(day.rail);
    if(fare)assert.deepEqual(estimateTrip(trip,places).intercity,fare.map(n=>n*2),key);
    assert.deepEqual(readSharedTrip(tripCode(trip),places)?.days,trip.days,key);
    for(const lang of ['en','zh']){
      const {items,conflicts}=dayTimeline({trip,catalog:places},1,lang,{});
      assert.deepEqual(conflicts,[],key);
      const journeys=items.filter(r=>r.kind==='journey');
      assert.equal(journeys.length,2,key);
      assert.ok(items.some(r=>r.stop&&r.start>=journeys[0].end&&r.end<=journeys[1].start),key);
      assert.ok(!items.some(r=>r.kind==='checkin'||r.id==='pack'),key);
      assert.ok(items.some(r=>r.id==='day-bag'&&r.kind==='luggage'),key);
      assert.ok(items.at(-1).end<1440,key);
    }
  }
  assert.ok(preferencesError({...prefs(4,['beijing','xian']),dayTrip:true,departure:'beijing'}));
});

test('saved city dates and pre-allocation links stay intact when new suggestions change',()=>{
  const p=prefs(5,['beijing','xian']);
  const previous=buildTrip({...p,allocation:[3,2]});
  const old=JSON.parse(JSON.stringify({preferences:p,checked:[],days:previous.days}));
  const snapshot=structuredClone(old);
  assert.ok(isTrip(old));
  assert.notDeepEqual(buildTrip(p).days.map(d=>d.city),old.days.map(d=>d.city));
  const link='#trip='+encodeURIComponent(JSON.stringify({v:1,preferences:p,stops:old.days.map(d=>d.stops)}));
  for(const hash of [link,tripCode(old)]){
    const restored=readSharedTrip(hash,places);
    assert.deepEqual(restored.days.map(({date,city,stops})=>[date,city,stops]),old.days.map(({date,city,stops})=>[date,city,stops]));
  }
  assert.deepEqual(old,snapshot);
});

test('six through twenty-one days work for every directed short pair without lost nights',()=>{
  for(const route of pairs)for(let days=6;days<=21;days++){
    const p=prefs(days,route),trip=buildTrip(p);
    assert.equal(trip.days.length,days);
    assert.equal(trip.days.at(-1).date,nextDate(start,days-1));
    assert.equal(hotelStays(trip).reduce((sum,b)=>sum+b.nights,0),days-1);
    assert.equal(trip.days.filter(d=>d.rail).length,1);
    assert.ok(isTrip(trip));
  }
});
