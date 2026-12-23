import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places,cityIds} from '../src/catalog';
import type {AddedCityId} from '../src/catalogTypes';
import {addedForecasts} from '../src/moreCities';
import {forecastPoint} from '../src/forecastPoints';
import {centers} from '../src/weatherCities';
import {buildTrip,defaultPreferences,chinaDate,nextDate} from '../src/planner';
import {forecastUrl,stayDates,stayUrl,rainyPlan,visitCheck,directions,pairing} from '../src/services';
import {applyContent,decodePackage} from '../src/updates';

test('forecast coverage and directions keep Chinese destination and travel mode',()=>{
 for(const city of cityIds){
   const url=new URL(forecastUrl(city));
   assert.equal(url.pathname,'/api/weather');
   assert.deepEqual([...url.searchParams.entries()],[['city',addedForecasts[city as AddedCityId]??city]]);
 }
 // The stand-in stop must be close enough to share the city's weather.
 for(const [city,stop] of Object.entries(addedForecasts)){
   const a=centers[city as AddedCityId],b=forecastPoint(stop)!;
   assert.ok(b&&Math.hypot(a[0]-b[0],a[1]-b[1])<.4,city+' '+stop);
 }
 for(const p of places){
  const url=new URL(directions(p.address,'transit'));
  assert.equal(url.searchParams.get('destination'),p.address);
  assert.equal(url.searchParams.get('travelmode'),'transit');
  assert.ok(pairing(p,places).every(item=>item.city===p.city&&item.zone===p.zone&&item.id!==p.id));
 }
});
test('hotel search verifies dates and party size and uses actual city nights',()=>{
 const trip=buildTrip(defaultPreferences());
 const [a,b]=stayDates('beijing',trip);
 assert.equal(b,trip.days.find(day=>day.city!=='beijing')!.date);
 assert.equal(stayUrl('name',a,a,1),undefined);
 assert.equal(stayUrl('name',a,b,9),undefined);
 assert.equal(stayUrl('name','2031-02-29','2031-03-02',2),undefined);
 assert.equal(new URL(stayUrl('北京',a,b,3)!).searchParams.get('group_adults'),'3');
});
test('rain proposal is non-destructive, same city, and respects pins and checked tickets',()=>{
 const trip=buildTrip({...defaultPreferences(3,['chengdu']),start:'2030-09-17'});
 const day=trip.days[1]!;
 day.stops=['panda-base'];
 const newTrip=rainyPlan(trip,1,places,80);
 assert.equal(newTrip?.alternative.id,'chengdu-museum');
 assert.deepEqual(day.stops,['panda-base']);
 assert.equal(rainyPlan(trip,1,places,59),undefined);
 assert.equal(rainyPlan({...trip,mustSee:['panda-base']},1,places,80),undefined);
 assert.equal(rainyPlan({...trip,checked:['book-panda-base']},1,places,90),undefined);
});
test('hours update and weekly closure checks never certify real availability',()=>{
 const date=nextDate(chinaDate(),2);
 const updated=applyContent(decodePackage({schema:1,version:'2030-10-01.001',places:{palace:{verified:'2030-10-01',hours:'Updated',closure:new Date(date).getUTCDay()}}}));
 const p=updated.find(x=>x.id==='palace')!;
 assert.equal(p.hours,'Updated');
 assert.equal(visitCheck(p,date),'closed');
 assert.equal(visitCheck(p,'2030-02-29'),'invalid');
 assert.equal(visitCheck(p,nextDate(date,1)),'verify');
});
