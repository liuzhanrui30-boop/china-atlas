import assert from 'node:assert/strict';
import {test} from 'node:test';
import {historicalSights,oldShare,savedLibrary} from './saved-library-fixture.mjs';
import {places} from '../src/catalog.ts';
import {starredPhrases,savePhrases} from '../src/conversation.ts';
import {loadFavorites,toggleFavoriteCity,toggleFavoritePlace} from '../src/favorites.ts';
import {loadLibrary,lookupPage,saveLibrary} from '../src/travelLibrary.ts';
import {loadTrips,persistTrips,saveTrip} from '../src/tripsStore.ts';
import {loadFocus,tripHub,hubTitle} from '../src/tripHub.ts';
import {readRegionPlans,replaceRegionRecord} from '../src/regionStore.ts';
import {savedDays,saveDays} from '../src/regional.ts';
import {staysAt} from '../src/overnights.ts';
import {resume} from '../src/planFlow.ts';
import {cityBookingDays,regionBookingDays} from '../src/bookingDays.ts';
import {dayTimeline} from '../src/dayTimeline.ts';
import {regionalDays} from '../src/regionPlan.ts';
import {regionSchedule} from '../src/savedSchedule.ts';
import {capture} from '../src/backupDevice.ts';
import {readSharedTrip,tripCode} from '../src/transfer.ts';
import {canonicalTeamCode,readRegionalCode} from '../src/teamRoute.ts';

test('0.9.0 and pre-R9w libraries reopen and round-trip with the original IDs and personal wording',t=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const disk=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>disk.get(key)??null,setItem:(key,value)=>disk.set(key,value),removeItem:key=>disk.delete(key),
  }});
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'localStorage',original);
    else Reflect.deleteProperty(globalThis,'localStorage');
  });
  const put=(key,data)=>disk.set('china-atlas:'+key,JSON.stringify(data));
  const get=key=>JSON.parse(disk.get('china-atlas:'+key));
  const catalogue=new Map(places.map(p=>[p.id,p.city]));
  for(const [id,city] of historicalSights){
    assert.equal(catalogue.get(id),city,id);
    assert.deepEqual(lookupPage('/place/'+id)?.route,{name:'place',id});
  }

  for(const commit of ['a779e3b','eb70767']){
    const data=savedLibrary(commit);
    const expected=data['trips-v2'],classic=expected.items[1].trip;
    // Exercise the actual fallback and its automatic v2 write before seeding
    // the multi-trip library. The generated ID and timestamp are deliberately new.
    disk.clear();
    put('trip-v1',classic);
    const migrated=loadTrips();
    assert.equal(migrated.items.length,1);
    assert.ok(migrated.activeId&&migrated.activeId===migrated.items[0].id);
    assert.deepEqual(migrated.items[0].trip,classic);
    assert.deepEqual(get('trips-v2'),migrated);
    assert.deepEqual(loadTrips(),migrated);

    disk.clear();
    for(const [key,value] of Object.entries(data))put(key,value);
    const trips=loadTrips(),regions=readRegionPlans(),favourites=loadFavorites(),library=loadLibrary();
    assert.deepEqual(trips,expected,commit+' city records');
    assert.deepEqual(regions,data['region-plans-v1'],commit+' regional records');
    assert.deepEqual(favourites,data['favorites-v1']);
    assert.deepEqual(library,data['travel-library-v1']);
    assert.deepEqual(savedDays(),data['regional-days-v1']);
    assert.deepEqual(starredPhrases(),data['starred-phrases-v1']);
    assert.deepEqual(loadFocus(),data['trip-focus-v1']);
    const hub=tripHub(trips,regions,'2030-05-21',loadFocus());
    assert.equal(hub.focused.key,data['trip-focus-v1'].key);
    assert.equal(hub.list.length,trips.items.length+Object.keys(regions).length);
    for(const row of hub.list.filter(r=>r.item.customName)){
      for(const zh of [false,true])assert.equal(hubTitle(row,zh,()=>assert.fail('Translated a personal name')),row.item.name);
    }
    for(const key of favourites.cities)assert.deepEqual(lookupPage('/city/'+encodeURIComponent(key))?.route,{name:'city',key});
    assert.equal(lookupPage('/place/palace').title,'Forbidden City');
    assert.equal(lookupPage('/route/classic-china').title,'Classic China');
    const backup=capture({read:key=>disk.get('china-atlas:'+key)??null});
    assert.deepEqual(backup.get('favourites/main').payload,{...favourites,routes:library.saved});
    for(const row of hub.list)assert.ok(backup.has(row.key),row.key);
    for(const lang of ['en','zh']){
      for(const {trip} of trips.items){
        for(const [i,day] of trip.days.entries()){
          assert.equal(dayTimeline({trip,catalog:places},i,lang).day.date,day.date);
        }
      }
      for(const record of Object.values(regions)){
        const {plan,addresses,times}=record;
        const source={plan,addresses,times,...regionSchedule(record)};
        for(const [i,day] of regionalDays(plan).entries()){
          assert.equal(dayTimeline(source,i,lang).day.date,day.date);
        }
      }
      const city=cityBookingDays(trips.items[1].trip,places,lang),regional=regionBookingDays(regions.bj.plan,lang);
      for(const [record,days] of [[trips.items[1],city],[regions.bj,regional]]){
        for(const b of record.bookings)assert.equal(days.find(d=>d.date===b.date)?.key,b.dayKey);
      }
    }
    const stay=(id,i)=>staysAt(trips.items.find(item=>item.id===id).trip,i);
    assert.equal(stay('trip-return',0),'桂林老店');
    if(commit==='eb70767'){
      assert.equal(stay('trip-return',5),'回程第一晚');
      assert.equal(stay('trip-return',6),'回程第二晚');
      assert.equal(stay('trip-split',0),'Old Center');
      assert.equal(stay('trip-split',1),"Traveler's favorite");
      const entries=[{},{place:'palace'},{city:'beijing'},{routeId:'classic-china'}];
      assert.deepEqual(entries.map(entry=>resume(entry)),data['guided-plans-v1']);
    }else assert.equal(stay('trip-return',5),'桂林新店');

    // Read historical link formats independently of the current encoder.
    for(const v of [1,2]){
      const fragment=oldShare(v),shared=readSharedTrip(fragment,places);
      assert.deepEqual(shared.days.map(d=>d.stops),classic.days.map(d=>d.stops));
      assert.equal(shared.days[1].agent?.startTime,v===2?'09:30':undefined);
      assert.equal(tripCode(trips.items[1].trip,v===2),fragment);
      assert.equal(canonicalTeamCode(fragment,places),fragment);
    }
    const journey='#journey=1.bj.2030-05-20.0123.4.Value.both.1.1';
    assert.deepEqual(readRegionalCode(journey),regions.bj.plan);
    assert.equal(canonicalTeamCode(journey,places),journey);

    // Write through the actual stores and compare the entire decoded data,
    // including notes, addresses, booking titles, spending and hidden fields.
    for(const item of trips.items){
      const edited=saveTrip(trips,item.trip,item.id).items.find(x=>x.id===item.id);
      assert.deepEqual({...edited,updatedAt:item.updatedAt},item);
    }
    persistTrips(trips,expected);
    for(const record of Object.values(regions))replaceRegionRecord(record,record.updated);
    for(const [id,order] of Object.entries(savedDays()))saveDays(id,order);
    saveLibrary(library);
    assert.equal(savePhrases(starredPhrases()),true);
    const city=favourites.cities.at(-1),sight=favourites.places.at(-1);
    toggleFavoriteCity(city);toggleFavoritePlace(sight);
    assert.ok(!loadFavorites().cities.includes(city)&&!loadFavorites().places.includes(sight));
    toggleFavoriteCity(city);toggleFavoritePlace(sight);
    for(const [key,value] of Object.entries(data))assert.deepEqual(get(key),value,commit+' '+key);
    assert.deepEqual(loadTrips(),expected);
    assert.deepEqual(readRegionPlans(),data['region-plans-v1']);
  }
});
