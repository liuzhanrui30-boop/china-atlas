import assert from 'node:assert/strict';
import {test} from 'node:test';
import {bookingAgenda,bookingBounds,bookingTime,checkedBooking,readBookings,validatedBookings,type Booking} from '../src/bookings';
import {cityBookingDays,regionBookingDays} from '../src/bookingDays';
import {places} from '../src/catalog';
import {buildTrip,defaultPreferences} from '../src/planner';
import {defaultRegionPlan,regionalIds} from '../src/regionPlan';
import {readRegionPlans,regionFragment,RegionalConflict,removeRegionPlan,saveRegionPlan} from '../src/regionStore';
import {saveTrip,loadTrips,persistTrips,deleteTrip,updateCityBookings,TripsChanged,updateSpending} from '../src/tripsStore';
import {canonicalTeamCode} from '../src/teamRoute';
import {tripCode} from '../src/transfer';
import {travelCardFile,calendarFile} from '../src/tripFiles';
import {tripSummary} from '../src/journey';

const date='2031-07-31';
const trip=buildTrip({...defaultPreferences(),start:date});
const days=cityBookingDays(trip,places,'en');
const booking:Booking={id:'t1',title:'Secret Mock Entry',address:'仅限测试的地点',time:'09:30',kind:'entry',date,dayKey:days[0]!.key};

test('time inputs work on international keypads and validate real local times',()=>{
  const times={'1pm':'13:00','09:03':'09:03','9:42 AM':'09:42','1215 a.m.':'00:15','12pm':'12:00',
    '９：３７':'09:37','0945':'09:45','1:10pm':'13:10','001':'00:01','2359':'23:59'};
  for(const [input,output] of Object.entries(times))assert.equal(bookingTime(input),output,input);
  for(const v of ['2','00','2:4','24:00','12:60','0pm','23 AM','03:55Z','one','9am tomorrow','-112','9p','9:','0360']){
    assert.equal(bookingTime(v),undefined,v);
  }
});

test('local notes are bounded and parsed by allowlist without links or private numbers',()=>{
  assert.deepEqual(checkedBooking({...booking,hidden:'do not keep'}),booking);
  for(const v of [{time:'28:30'},{date:'2031-02-29'},{address:'https://example.com'},{title:'t@example.org'},
    {title:' '},{title:'x'.repeat(81)},{address:'1234 5678 9012 3456'},{title:'E12345678'},{end:'07:00'},
    {end:'09:30'},{overnight:true},{end:'11:00',overnight:true},{kind:'bogus'},{id:'bad id'},{title:'abc\u202er'}]){
    assert.equal(checkedBooking({...booking,...v}),undefined,JSON.stringify(v));
  }
  assert.equal(readBookings([booking,booking,{},null]).length,1);
  assert.throws(()=>validatedBookings([booking,booking]));
});

test('China time survives a phone abroad, month rollover, an overnight booking and a conflict',()=>{
  const night:Booking={...booking,time:'23:30',end:'01:25',overnight:true};
  const second:Booking={...booking,id:'t2',time:'00:15',date:'2031-08-01',dayKey:days[1]!.key};
  const third={...second,id:'t3',time:'01:25'};
  const hour=Date.parse('2031-07-31T16:00:00Z');
  assert.equal(bookingBounds(night).end,Date.parse('2031-07-31T17:25:00Z'));
  const agenda=bookingAgenda([second,third,night],days,hour);
  assert.equal(agenda.next?.current,true);
  assert.equal(agenda.next?.item.id,night.id);
  assert.deepEqual(agenda.clashes.map(r=>r.item.id),['t1','t2']);
  assert.deepEqual(agenda.next!.conflicts,['t2']);
  assert.equal(bookingAgenda([{...night,done:true},second],days,hour).clashes.length,0);
  assert.equal(bookingAgenda([night,second,third],days,hour+85*60000).previous.length,2);
  assert.equal(bookingAgenda([night,second,third],days,hour+85*60000).next?.item.id,'t3');
});

test('date changes and moved stops prompt review, changing language does not',()=>{
  assert.equal(bookingAgenda([booking],days.slice(1)).needsReview.length,1);
  assert.equal(bookingAgenda([booking],days.map(d=>({...d,key:'changed'}))).needsReview.length,1);
  assert.equal(bookingAgenda([booking],cityBookingDays(trip,places,'zh')).needsReview.length,0);
  for(const id of regionalIds){
    const plan=defaultRegionPlan(id,date);
    const en=regionBookingDays(plan,'en'),zh=regionBookingDays(plan,'zh');
    assert.equal(zh.length,en.length);
    for(const [index,d] of en.entries()){
      assert.equal(d.key,zh[index]!.key);
      for(const idea of d.ideas??[])assert.ok(checkedBooking({...booking,...idea,dayKey:d.key,date:d.date}),id);
    }
  }
});

test('reservations survive edits, stay off transfers, cloud codes, calendar, text and exports, and delete with their owner',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const memory=new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:(k:string)=>memory.get(k)??null,setItem:(k:string,v:string)=>memory.set(k,v),
  }});
  try{
    const first=saveTrip(loadTrips(),trip);
    persistTrips(first);
    const book={limit:7266451,entries:[{id:'e-one',title:'Private noodles',date,category:'food' as const,payer:1,members:[1],amount:985433}]};
    const store=updateSpending(updateCityBookings(first,first.activeId,[booking]),first.activeId,book);
    persistTrips(store,first);
    assert.throws(()=>persistTrips(first,first),TripsChanged);
    assert.equal(loadTrips().items[0]?.bookings?.[0]?.title,booking.title);
    const edited=saveTrip(store,{...trip,checked:['visit']},store.activeId);
    persistTrips(edited,store);
    assert.deepEqual(edited.items[0]?.bookings,[booking]);
    assert.deepEqual(loadTrips().items[0]?.spending,book);
    assert.equal(saveTrip(edited,trip).items[1]?.spending,undefined);
    assert.equal(saveTrip(edited,trip).items[1]?.bookings,undefined);
    const plan=defaultRegionPlan('yn',date);
    const day=regionBookingDays(plan,'en')[0]!;
    const region=saveRegionPlan(plan,[],{spending:book,bookings:[{...booking,dayKey:day.key}],expected:null});
    assert.throws(()=>saveRegionPlan(plan,[],{expected:null,bookings:[]}),RegionalConflict);
    const moved=saveRegionPlan({...plan,start:'2031-09-05'},[],{expected:region.updated});
    assert.deepEqual(readRegionPlans().yn?.spending,book);
    assert.equal(readRegionPlans().yn?.bookings?.[0]?.date,booking.date);
    assert.equal(bookingAgenda(moved.bookings??[],regionBookingDays(moved.plan,'en')).needsReview.length,1);
    const publicTrip=edited.items[0]!.trip,code=tripCode(publicTrip),fragment=regionFragment(moved.plan);
    assert.equal(code,tripCode(trip));
    assert.equal(canonicalTeamCode(code,places),code);
    assert.equal(canonicalTeamCode(fragment,places),fragment);
    const publicText=JSON.stringify([publicTrip,moved.plan,fragment,code,tripSummary(publicTrip,places,'en'),
      calendarFile(publicTrip,places,'en'),travelCardFile(publicTrip,places,'en')]);
    for(const sensitive of [booking.title,booking.address!,'Private noodles','7266451','985433'])assert.ok(!publicText.includes(sensitive));
    removeRegionPlan('yn',moved.updated);
    persistTrips(deleteTrip(edited,store.activeId),edited);
    assert.ok(!JSON.stringify([...memory.values()]).includes(booking.title));
    assert.ok(!JSON.stringify([...memory.values()]).includes('Private noodles'));
  }finally{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);else Reflect.deleteProperty(globalThis,'localStorage');
  }
});
