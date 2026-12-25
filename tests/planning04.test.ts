import { test } from 'node:test';
import assert from 'node:assert/strict';
import { places, cities, cityIds } from '../src/catalog';
import { resolvePins,buildTrip, adjustStay, preferencesError, templatePreferences, templates, tripTasks, defaultPreferences,
  withDuration, nextDate, minimumTripDays, type Trip } from '../src/planner';
import { hotelStays, staysAt, staysFor, preservedAddresses } from '../src/overnights';
import { areaTip, findRoute, guideCopy, previewRoute, routeId, seasonalWarning } from '../src/routeGuide';
import { matchesRoute, clearFilter } from '../src/routeFilter';
import { decodeRoute, encodeRoute } from '../src/router';
import { loadLibrary, lookupPage, rememberPage, saveRoute } from '../src/travelLibrary';
import { estimateTrip, roomRate, visitBand } from '../src/estimate';
import { stayDates, stayUrl } from '../src/services';
import { isTrip } from '../src/tripsStore';
import { preparation, taskFor } from '../src/preparation';
import { tripCode, readSharedTrip } from '../src/transfer';
import { preparationCalendar, travelCardFile } from '../src/tripFiles';
import { tripSpec, makePlan } from '../src/agent';
import { addNight, planAdvice, adviceTopics } from '../src/planAdvice';
import { localAgent } from '../src/localAgent';

const start='2032-12-28';
const classic=templates[0]!;
const sample=()=>previewRoute(classic,places,{start,people:2}).trip;

test('every advertised route has a bilingual guide, a stable ID, a balanced cost and a booking for each real stay',()=>{
  const ids=new Set<string>();
  for(const entry of templates){
    const slug=routeId(entry);
    assert.match(slug,/^[a-z-]+$/);
    assert.ok(!ids.has(slug));ids.add(slug);
    assert.equal(findRoute(slug),entry);
    assert.equal(encodeRoute(decodeRoute('/route/'+slug+'/')),'/route/'+slug);
    for(const piece of Object.values(guideCopy(entry,true)))assert.match(piece,/\p{Script=Han}/u);
    for(const piece of Object.values(guideCopy(entry,false)))assert.ok(piece.length>15);
    for(const people of [1,2,3,7,20])for(const budget of ['Value','Comfort','Premium'] as const){
      const {trip,bases,legs,estimate}=previewRoute(entry,places,{start,people,budget});
      assert.equal(trip.days.length,entry.days);
      assert.equal(bases.length,legs.length+1);
      assert.equal(bases.reduce((n,b)=>n+b.nights,0),entry.days-1);
      assert.equal(estimate.rooms,Math.ceil(people/2));
      assert.equal(estimate.nights,entry.days-1);
      assert.ok(estimate.total[1]>=estimate.total[0]&&estimate.total[0]>0);
      for(const end of [0,1] as const)assert.equal(estimate.total[end],
        estimate.hotel[end]+estimate.food[end]+estimate.intercity[end]+estimate.tickets[end]+estimate.local[end]);
      const tasks=tripTasks(trip);
      assert.equal(new Set(tasks.map(item=>item.id)).size,tasks.length);
      const nights=tasks.filter(task=>task.id.startsWith('hotel-'));
      assert.equal(nights.length,hotelStays(trip).filter(b=>b.nights).length);
      assert.equal(hotelStays(trip).reduce((n,b)=>n+b.nights,0),entry.days-1);
      for(const item of nights){
        const {base}=taskFor(trip,item);
        assert.ok(base?.nights);
        assert.equal(base.checkOut,nextDate(base.checkIn,base.nights));
        assert.equal(base.checkIn,item.forDate);
      }
      assert.equal(tasks.filter(t=>t.id.startsWith('rail-')).length,legs.length);
      assert.deepEqual(readSharedTrip(tripCode(trip),places)?.days,trip.days);
    }
  }
  for(const id of cityIds){assert.ok(areaTip(id,false).length>40);assert.match(areaTip(id,true),/\p{Script=Han}/u);}
});

test('route nights remain editable at each stop and survive share, duration, round trip and month changes',()=>{
  for(const entry of templates){
    const pref={...templatePreferences(entry),start};
    for(const length of [minimumTripDays(pref),entry.days+1,30]){
      const next=withDuration(pref,length);
      assert.equal(preferencesError(next),undefined,entry.name);
      assert.equal(buildTrip(next).days.length,length);
    }
    const original=buildTrip(pref);
    staysFor(original.days).forEach((base,i)=>{
      const next=adjustStay(pref,i,1)!;
      const trip=buildTrip(next);
      assert.ok(isTrip(trip));
      assert.equal(next.days,pref.days+1);
      assert.equal(staysFor(trip.days)[i]!.nights,base.nights+1);
      assert.equal(trip.days.at(-1)!.date,nextDate(start,entry.days));
      assert.deepEqual(adjustStay(next,i,-1),pref);
    });
  }
  const base=sample();
  const alt=buildTrip(adjustStay(base.preferences,2,1)!);
  assert.equal(alt.days.filter(d=>d.city==='shanghai'&&d.kind==='explore').length,2);
  for(const allocation of [[1,4,2],[3,1,3],[1,1,2]]){
    const trip=buildTrip({...base.preferences,days:allocation.reduce((a,b)=>a+b),allocation});
    assert.ok(isTrip(trip));
    assert.deepEqual(staysFor(trip.days).map(s=>s.nights),[allocation[0],allocation[1],allocation[2]!-1]);
    assert.deepEqual(readSharedTrip(tripCode(trip),places)?.days.map(d=>d.date),trip.days.map(d=>d.date));
  }
  for(const allocation of [[2,2,2],[3,3,1],[0,3,4],[2.1,2.9,2],[2,2,2,1],[3,4,1],[0,3,5],[2.1,2.9,3],[2,2,2,2],[],null]){
    const bad={...base,preferences:{...base.preferences,allocation}} as Trip;
    assert.ok(preferencesError(bad.preferences));
    assert.equal(isTrip(bad),false);
    assert.equal(readSharedTrip(tripCode(bad),places),undefined);
  }
});

test('one night can rescue a closed must-see without extending the trip or silently moving dates',()=>{
  const pref={...templatePreferences(classic),start:'2030-01-06',days:7,allocation:[2,2,3]};
  const {missing,move}=resolvePins(pref,['palace'],places);
  assert.deepEqual(missing,['palace']);
  assert.ok(move);
  assert.deepEqual(move.plan.allocation,[3,2,2]);
  assert.equal(move.plan.start,pref.start);
  assert.equal(move.plan.days,pref.days);
  assert.deepEqual(resolvePins(move.plan,['palace'],places).missing,[]);
  assert.deepEqual(pref.allocation,[2,2,3]);
});

test('repeat visits use independent private addresses, zero-night stops create no phantom bookings',()=>{
  const long=previewRoute(findRoute('grand-china')!,places,{start}).trip;
  long.stays={beijing:'PRIVATE FIRST','beijing-return':'PRIVATE RETURN'};
  assert.equal(staysAt(long,0),'PRIVATE FIRST');
  assert.equal(staysAt(long,long.days.length-1),'PRIVATE RETURN');
  assert.equal(preservedAddresses(long,sample().days)['beijing-return'],undefined);
  assert.equal(tripTasks(long).filter(t=>t.id.startsWith('hotel-beijing')).length,2);
  assert.doesNotMatch(tripCode(long),/PRIVATE/);
  const short=previewRoute(findRoute('jiangnan-gardens')!,places,{start}).trip;
  assert.ok(short.days.at(-1)?.rail);
  assert.equal(short.days.at(-1)?.stops.length,0);
  assert.ok(!tripTasks(short).find(t=>t.id==='hotel-shanghai-return'));
  assert.deepEqual(stayDates('beijing',buildTrip({...defaultPreferences(1,['beijing']),start})),[start,start]);
  const url=new URL(stayUrl('北京',start,nextDate(start,3),3,2)!);
  assert.equal(url.searchParams.get('no_rooms'),'2');
  assert.equal(url.searchParams.get('group_adults'),'3');
  assert.equal(stayUrl('北京',start,nextDate(start,3),3,1),undefined);
});

test('group estimates handle room sharing, explicit zero, replacement prices, missing items and private notes',()=>{
  const trip=sample(),e=estimateTrip(trip,places);
  const one=estimateTrip(trip,places,{people:1});
  assert.equal(e.hotel[0],one.hotel[0]);
  assert.equal(e.food[0],one.food[0]*2);
  assert.equal(e.hotel[0],3*roomRate('beijing','Comfort')[0]+2*roomRate('xian','Comfort')[0]+2*roomRate('shanghai','Comfort')[0]);
  assert.equal(estimateTrip(trip,places,{people:3,rooms:1}).rooms,2);
  const costs={intercity:0,tickets:0,lodging:99367,rooms:2,other:2345,fixed:['tickets'] as ('tickets')[]};
  trip.costs=costs;
  const custom=estimateTrip(trip,places);
  assert.equal(custom.total[0],e.intercity[0]+e.food[0]+e.local[0]+99367+2345);
  assert.deepEqual(custom.tickets,[0,0]);
  assert.deepEqual(custom.intercity,e.intercity);
  assert.equal(isTrip(trip),true);assert.equal(isTrip({...trip,costs:{...costs,rooms:-2}}),false);
  assert.doesNotMatch(tripCode(trip),/99367|2345|tickets|fixed|rooms/);
  const unknown=buildTrip({...defaultPreferences(5,['lijiang','shenzhen']),start});
  assert.equal(estimateTrip(unknown,places).preliminary,true);
  assert.equal(visitBand(places.find(p=>p.id==='m-plus')!),undefined);
  const pass=places.filter(p=>['wulingyuan','golden-whip'].includes(p.id));
  assert.equal(pass.length,2);
  const park=buildTrip({...defaultPreferences(4,['zhangjiajie']),start},pass);
  assert.deepEqual(estimateTrip(park,pass).tickets,[227,410]);
});
test('season alerts and filters support accents, Chinese, budget bounds, slow pace, city and saved-only lists',()=>{
  const winter=findRoute('winter-north')!;
  const summer=previewRoute(winter,places,{start:'2031-07-01'});
  assert.ok(seasonalWarning(winter,summer.trip,false));
  const item=previewRoute(classic,places,{start}),check=(part:Partial<typeof clearFilter>)=>matchesRoute(item,{...clearFilter,...part},[routeId(classic)]);
  for(const query of ['xian','Xi’an','BEIJING 上海','西安','First timer','Travel to Bejing','Shangahi','Terracota Army'])assert.ok(check({query}));
  assert.ok(check({saved:true,city:'xian',days:8}));
  assert.ok(!check({saved:true,city:'xian',days:7}));
  assert.ok(!check({lowTransfer:true}));
  assert.ok(!check({relaxed:true}));
  assert.ok(!check({limit:item.estimate.perPerson[1]-1}));
  assert.ok(check({limit:item.estimate.perPerson[1]}));
  assert.ok(!matchesRoute(item,{...clearFilter,saved:true},[]));
});

test('preparation is chronological, export is grouped, bilingual, private and valid across New Year',()=>{
  const trip=sample();
  trip.stays={beijing:'PRIVATE ADDRESS'};
  trip.days[1]!.custom=[{id:'PRIVATE KEY',title:'PRIVATE NOTE'}];
  trip.costs={intercity:950012,tickets:702031,other:12345};
  const {tasks}=preparation(trip,places);
  const targets=tasks.flatMap(item=>item.target?[item.target]:[]);
  assert.deepEqual(targets,[...targets].sort());
  const now=new Date('2032-11-27T05:00:00Z');
  const event=tasks.find(t=>t.id.startsWith('rail-'))!;
  assert.equal(event.target,nextDate(event.forDate!,-15));
  assert.equal(taskFor(trip,event).leg?.to,'xian');
  for(const lang of ['en','zh'] as const){
    const {count,file}=preparationCalendar(trip,places,lang,now);
    assert.equal(count,new Set(targets).size);
    assert.equal([...file.matchAll(/BEGIN:VALARM/g)].length,count);
    assert.equal([...file.matchAll(/BEGIN:VEVENT/g)].length,count);
    assert.match(file,/DTSTART:20321128T090000/);
    for(const line of file.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
    const html=travelCardFile(trip,places,lang);
    assert.match(html,/北京西站/);assert.match(html,/西安北站/);
    for(const text of [html,file])assert.doesNotMatch(text,/PRIVATE|950012|702031|12345/);
  }
  assert.equal(preparationCalendar(trip,places,'en',new Date('2034-01-01')).count,0);
});

test('only canonical guides enter recent history. Deduplicate, bound, disable and forget without tracking queries',()=>{
  let state=loadLibrary();
  for(const bad of ['/','/trips','/city/beijing?private=1','/route/%','/plan','#trip=personal','/place/not-a-sight','/route/__proto__']){
    assert.equal(lookupPage(bad),undefined);
    assert.equal(rememberPage(state,bad),state);
  }
  for(const place of places.slice(0,25))state=rememberPage(state,'/place/'+place.id);
  assert.equal(state.recent.length,20);
  const path='/place/'+places[7]!.id;
  state=rememberPage(state,path);
  assert.equal(state.recent[0],path);assert.equal(new Set(state.recent).size,20);
  const off={...state,recent:[],enabled:false};
  assert.equal(rememberPage(off,'/city/shanghai'),off);
  assert.equal(saveRoute(off,'unknown'),off);
  const saved=saveRoute(off,routeId(classic));
  assert.equal(saved.saved.length,1);
  assert.deepEqual(saveRoute(saved,routeId(classic)),off);
});

test('loading a custom split into the assistant keeps the route and permits a targeted extension without privacy leakage',()=>{
  const original=sample();
  const trip=buildTrip(adjustStay(original.preferences,2,1)!);
  trip.stays={beijing:'PRIVATE ADDRESS'};
  trip.costs={intercity:7632304,other:33547,tickets:0};
  const spec=tripSpec(trip);
  assert.equal(JSON.stringify(spec).includes('PRIVATE'),false);
  assert.deepEqual(makePlan(spec).days.map(d=>d.stops),trip.days.map(d=>d.stops));
  assert.deepEqual(spec.allocation,[3,2,4]);
  const next=addNight(spec,2,places);
  assert.deepEqual(next.allocation,[3,2,5]);
  assert.deepEqual(spec.allocation,[3,2,4]);
  const reply=localAgent('Add a night in Shanghai',spec,places,'en');
  assert.deepEqual(reply.draft,next);
  for(const topic of adviceTopics)for(const lang of ['en','zh'] as const){
    const text=planAdvice(makePlan(spec),places,topic,lang);
    assert.ok(text.length>30);assert.doesNotMatch(text,/PRIVATE|7632304|33547/);
  }
  assert.match(localAgent('How much for this itinerary?',spec,places,'en').content,/¥/);
  assert.match(localAgent('出发前要准备什么',spec,places,'zh').content,/核对/);
  assert.match(localAgent('Where should we stay?',spec,places,'en').content,/Beijing · Dec 28\s*–\s*31, 2032/);
  assert.match(localAgent('Which stations for the train?',spec,places,'en').content,/12306/);
  assert.equal(cities[trip.days.at(-1)!.city].name,'Shanghai');
});
