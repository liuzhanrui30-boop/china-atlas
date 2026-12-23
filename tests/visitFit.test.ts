import test from 'node:test';
import assert from 'node:assert/strict';
import {toChinese} from '../src/language';
import {places} from '../src/catalog';
import {buildTrip,defaultPreferences,openOn,type Trip} from '../src/planner';
import {guideHours,visitOptions} from '../src/visitFit';
import type {SavedTrip} from '../src/tripsStore';
import type {Booking} from '../src/bookings';

const now=Date.parse('2029-04-01T08:00:00+08:00');
const sight=(id:string)=>places.find(p=>p.id===id)!;
function fixture(city:'beijing'|'xian'|'urumqi'='beijing'){
  const trip=buildTrip({...defaultPreferences(6,[city]),start:'2030-05-05'});
  const item:SavedTrip={trip,id:'trip-1',name:'Test',updatedAt:new Date(now).toISOString()};
  trip.days.forEach((d,i)=>{d.stops=city==='beijing'?(i===2?['palace']:i===3?['great-wall']:[]):[]});
  return item;
}
const options=(item:SavedTrip,id:string,at=now)=>visitOptions(item,sight(id),places,at);
test('Chinese pages cover every built-in name, timing, cost and visit hint',()=>{
  for(const p of places){
    for(const text of [p.name,p.zone,p.bestTime,p.ticketCny,p.price,p.hours,p.bookingTip,p.insiderTip,p.note]){
      if(text)assert.doesNotMatch(toChinese(text),/[A-Za-z]{3}/,p.id+' · '+text);
    }
  }
});
test('saved dates, usual closures, hours and last admission are read as constraints, never inventory',()=>{
  const item=fixture();
  assert.equal(options(item,'palace').existing,2);
  item.trip.days[2]!.stops=[];
  const result=options(item,'palace');
  assert.equal(result.blocked.find(d=>d.index===1)?.reason,'closed');
  assert.equal(result.slots.some(s=>s.index===1),false);
  assert.deepEqual(guideHours(sight('palace'),'2030-05-05'),{open:510,close:1020,entry:960,label:'08:30 – 17:00'});
  assert.equal(guideHours(sight('palace'),'2030-12-13')?.entry,930);
  assert.equal(guideHours(sight('chengdu-museum'),'2030-05-10')?.close,1230);
  assert.equal(guideHours(sight('chengdu-museum'),'2030-05-09')?.close,1020);
  assert.equal(guideHours(sight('panda-base'),'2030-05-09'),undefined);
  item.trip.days[2]!.agent={hour:9,startTime:'14:30',original:[]};
  assert.equal(options(item,'palace').blocked.find(b=>b.index===2)?.reason,'time');
});
test('the visit picker uses the same pit visit length as the itinerary when checking the current time',()=>{
  const item=fixture('xian');
  const today=options(item,'army',Date.parse('2030-05-07T08:05:00+08:00')).slots.find(s=>s.index===2)!;
  assert.equal(today.when,'09:00 – 12:30');
  assert.equal(today.shift,undefined);
});

test('prefer an intact same-area pairing over a different day or a replacement, with a lunch gap',()=>{
  const item=fixture(),before=JSON.stringify(item);
  const result=options(item,'jingshan'),first=result.slots[0]!;
  assert.equal(first.index,2);assert.equal(first.when,'13:25 – 14:35');
  assert.deepEqual(first.trip.days[2]!.stops,['palace','jingshan']);
  assert.equal(JSON.stringify(item),before);
  assert.equal(result.slots.at(-1)?.removed?.id,'great-wall');
  assert.equal(options(item,'jingshan',Date.parse('2030-05-07T05:26:00Z')).blocked.find(b=>b.index===2)?.reason,'past');
  const shifted=options(item,'jingshan',Date.parse('2030-05-09T02:04:00Z')).slots[0]!;
  assert.equal(shifted.shift,'10:45');
  assert.equal(shifted.trip.days[shifted.index]?.agent?.startTime,'10:45');
  const west=options(fixture('urumqi'),'xinjiang-museum').slots[0]!;
  assert.equal(west.shift,'10:30');
});
test('respect reservation overlaps, overnight travel, exclusions and personal stops',()=>{
  const item=fixture();
  const b:Booking={id:'one',title:'Appointment',date:'2030-05-07',time:'14:55',kind:'other',dayKey:'city/beijing/explore//palace'};
  item.bookings=[b];
  assert.equal(options(item,'jingshan').blocked.find(d=>d.index===2)?.reason,'busy');
  item.bookings=[{...b,time:'17:30'}];
  assert.equal(options(item,'jingshan').slots.find(d=>d.index===2)?.booked,true);
  item.bookings=[{...b,time:'22:15',end:'09:30',overnight:true,kind:'train'}];
  assert.equal(options(item,'jingshan').slots.some(s=>s.index===3),false);
  item.bookings=[];
  for(const control of [{mustSee:['great-wall']},{visited:['great-wall']},{checked:['book-great-wall']}]){
    assert.equal(options({...item,trip:{...item.trip,...control}},'jingshan').slots.some(s=>s.index===3),false);
  }
  item.trip.days[3]!.custom=[{id:'n',title:'Meet family'}];
  assert.equal(options(item,'jingshan').slots.some(s=>s.index===3),false);
  item.trip.preferences.excluded=['jingshan'];
  assert.equal(options(item,'jingshan').slots.length,0);
});
test('all guided choices protect other days, admission rules, saved dates, and visitor data for every city',()=>{
  let count=0;
  for(const mode of ['intact','selecting','blank'])for(const p of places)for(const pace of ['Relaxed','Balanced','Full'] as const){
    const trip:Trip=buildTrip({...defaultPreferences(6,[p.city]),start:'2030-05-05',pace});
    if(mode==='selecting')trip.days.forEach(day=>{day.stops=day.stops.filter(id=>id!==p.id)});
    if(mode==='blank')trip.days.forEach(day=>{day.stops=[]});
    const before=JSON.stringify(trip);
    const item:SavedTrip={id:'test',name:'trip',trip,updatedAt:new Date(now).toISOString()};
    const {existing,slots}=options(item,p.id);
    if(existing>=0)assert.equal(slots.length,0);
    for(const slot of slots){
      count++;
      assert.equal(existing,-1);assert.ok(openOn(p,slot.date));assert.equal(slot.trip.days[slot.index]!.city,p.city);
      assert.ok(slot.trip.days[slot.index]!.stops.includes(p.id));
      assert.equal(slot.trip.days.flatMap(d=>d.stops).filter(id=>id===p.id).length,1);
      assert.equal(slot.trip.preferences,trip.preferences);
      for(let i=0;i<trip.days.length;i++)if(slot.index!==i)assert.equal(trip.days[i],slot.trip.days[i]);
    }
    assert.equal(JSON.stringify(trip),before);
  }
  assert.ok(count>1200,'Exercised '+count+' visit options');
});
