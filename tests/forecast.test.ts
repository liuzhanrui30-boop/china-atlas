import {test} from 'node:test';
import assert from 'node:assert/strict';
import {displayPeriods,readWeather,temperature,wetWindow,fetchWeather} from '../src/forecast';
import {centers} from '../src/weatherCities';
import {forecastPoint,stopForecastId} from '../src/forecastPoints';
import {buildTrip,defaultPreferences,nextDate} from '../src/planner';
import {indoorChoice,protectedCityDay,regionalRainOption,reservedDate} from '../src/rainPlans';
import {regionalGuide,regionalIds,regionalDays,defaultRegionPlan,validRegionPreferences,visitIssues} from '../src/regionPlan';
import type {Booking} from '../src/bookings';

const date='2027-01-06';
const now=Date.parse(date+'T04:00Z'),hour=3600000;
const sample={date,from:8,to:20,low:7,high:14,mm:4.2,periods:[{from:8,to:14,mm:4},{from:14,to:20,mm:.2}]};
const note=(date:string):Booking=>({id:'b-demo',title:'Train',dayKey:'x',date,time:'20:00',kind:'train',end:'06:00',overnight:true});

test('only named destinations are eligible, and every base has a bilingual indoor reference',()=>{
  const ids=new Set(Object.keys(centers));
  let count=0;
  for(const id of regionalIds){
    const guide=regionalGuide(id);
    for(const stop of guide.stops){
      const name=stopForecastId(stop.key);
      assert.ok(name);
      ids.add(name);
      // The museum moved. Keep the existing forecast for the surrounding Hohhot area.
      assert.deepEqual(forecastPoint(name),stop.key==='nm3'?[40.84,111.77]:
        [+stop.location.lat.toFixed(4),+stop.location.lon.toFixed(4)]);
    }
    guide.data.bases.forEach((_,base)=>{
      const a=indoorChoice(id,base,date,'en'),b=indoorChoice(id,base,date,'zh');
      assert.ok(a?.title&&a.note&&a.pin&&b?.title&&b.note);
      assert.equal(a.url,b.url);assert.equal(new URL(a.url).protocol,'https:');
      assert.match(b.pin,/[\u3400-\u9fff]/);count++;
    });
  }
  assert.equal(count,67);assert.equal(ids.size,177);
  for(const point of ids){
    const coords=forecastPoint(point);
    assert.ok(coords&&coords[0]>=14&&coords[0]<55&&coords[1]>=72&&coords[1]<136,point);
  }
  for(const invalid of ['__proto__','toString','stop-__proto__','stop-constructor','stop-yn4','40,116',{},[]])assert.equal(forecastPoint(invalid),undefined);
});

test('past rain, stale checks and malformed windows do not trigger itinerary changes',()=>{
  const input={days:[sample],checked:now,stale:false};
  const report=readWeather(input,date,now);
  assert.ok(report);assert.equal(temperature(14,true),57);
  assert.equal(wetWindow(report,now),true);
  assert.equal(wetWindow(report,now+2*hour),false);
  assert.equal(wetWindow({...report,stale:true},now),false);
  assert.equal(wetWindow({...report,checked:now+8*hour,day:{...sample,periods:undefined}},now+8*hour),false);
  assert.equal(wetWindow(readWeather({...input,checked:now-7*hour},date,now),now),false);
  assert.equal(readWeather({...input,checked:now-25*hour},date,now),undefined);
  assert.equal(readWeather(input,nextDate(date,1),now),undefined);
  for(const corrupt of [{mm:4.6},{from:9},{low:45},{high:Infinity},{periods:[]},{periods:[sample.periods[0],{from:13,to:20,mm:.2}]}]){
    assert.equal(readWeather({...input,days:[{...sample,...corrupt}]},date,now),undefined);
  }
  const periods=Array.from({length:12},(_,i)=>({from:8+i,to:9+i,mm:.1}));
  assert.deepEqual(displayPeriods({...sample,periods}).map(p=>[p.from,p.to,p.mm]),[[8,11,.3],[11,14,.3],[14,17,.3],[17,20,.3]]);
  assert.equal(periods[0]!.to,9);
});

test('hourly data is reused in memory by place, with no itinerary dates sent',async()=>{
  const ctl=new AbortController(),urls:string[]=[];
  const fetcher:typeof fetch=async (url,init)=>{
    urls.push(String(url));assert.equal(init?.credentials,'omit');
    return Response.json({days:[sample,{...sample,date:nextDate(date,1)}],checked:Date.now(),stale:false});
  };
  for(const d of [date,nextDate(date,1)]){
    const r=await fetchWeather('stop-yn2',d,'https://atlas.example/api/weather',ctl.signal,fetcher);
    assert.equal(r?.day.date,d);
  }
  assert.deepEqual(urls,['https://atlas.example/api/weather?city=stop-yn2']);
});

test('reservation days, their overnights, existing plans and must-sees survive wet weather',()=>{
  const trip=buildTrip({...defaultPreferences(4,['beijing']),start:date});
  const i=trip.days.findIndex(d=>d.stops.length>0);
  assert.ok(i>=0);
  const d=trip.days[i]!,key=d.stops[0]!;
  assert.ok(reservedDate(nextDate(date,1),[note(date)]));
  assert.ok(!reservedDate(nextDate(date,2),[note(date)]));
  assert.equal(protectedCityDay(trip,i,[note(d.date)]),true);
  assert.equal(protectedCityDay(trip,i,[note(nextDate(d.date,-1))]),true);
  assert.equal(protectedCityDay({...trip,checked:['book-'+key]},i),true);
  assert.equal(protectedCityDay({...trip,visited:[key]},i),true);
  assert.equal(protectedCityDay({...trip,mustSee:[key]},i),true);
});

test('every offered regional change keeps all nights, transfer dates and unrelated visits in place',()=>{
  let swaps=0,replacements=0;
  for(const id of regionalIds)for(let i=0;i<7;i++)for(const order of [[0,1,2,3],[0,1,2],[0,3],[1],[2],[0]]){
    const plan=defaultRegionPlan(id,nextDate(date,i),order);
    const original=JSON.stringify(plan),days=regionalDays(plan);
    for(const index of order){
      const option=regionalRainOption(plan,index,[],[],date);
      assert.equal(JSON.stringify(plan),original);
      if(!option.next)continue;
      const day=days.find(d=>d.picks.includes(index))!,draft=regionalDays(option.next);
      assert.ok(validRegionPreferences(option.next));assert.notEqual(id,'xz');
      assert.equal(option.next.start,plan.start);assert.equal(days.length,draft.length);
      assert.equal(visitIssues(option.next).some(v=>v.date===day.date||v.date===option.swapDate),false);
      for(const [j,d] of days.entries()){
        assert.deepEqual(draft[j],{...d,picks:d.picks.map(n=>n===index?3:n===3?index:n)});
      }
      assert.ok(!regionalRainOption(plan,index,[],[],nextDate(day.date,1)).next);
      assert.ok(!regionalRainOption(plan,index,['stop-'+index+'-'+day.date+'-'+plan.people],[],date).next);
      assert.ok(!regionalRainOption(plan,index,[],[note(nextDate(day.date,-1))],date).next);
      if(option.swapDate){
        assert.ok(!regionalRainOption(plan,index,[],[note(option.swapDate)],date).next);
        swaps++;
      }else replacements++;
    }
  }
  assert.ok(swaps>50&&replacements>100);
});
