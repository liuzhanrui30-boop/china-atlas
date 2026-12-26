import {cityStops} from '../src/draftStops';
import {tripSummary} from '../src/journey';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places as catalog,type CityId} from '../src/catalog';
import {buildTrip,cityBlocks,defaultPreferences,nextDate,preferencesError,resolvePins,tripTasks,type Trip} from '../src/planner';
import {dayTimeline,tripTimelines,type Timeline} from '../src/dayTimeline';
import {hotelStays,staysFor} from '../src/overnights';
import {outingDaysNeeded,sideTrip,travelLabel} from '../src/outingPlan';
import {clock,minutes} from '../src/guideHours';
import {passDays} from '../src/dayPass';
import {publicDay} from '../src/dayPrint';
import {outingPreview,outingSchedule} from '../src/outingSchedule';
import {calendarFile,escapeCalendar,escapeText,travelCardFile} from '../src/tripFiles';
import {tripCode,readSharedTrip} from '../src/transfer';
import {isTrip} from '../src/tripsStore';
import {sharedSummary} from '../src/sharedDays';

const date='2027-04-10',sights=catalog.filter(p=>p.outing);
const clocks=[undefined,'08:00','13:00','20:00'];
const emei='mount-emei',kingdom='chimelong-ocean-kingdom';
const examples=(id:string,n:number,overrides:Partial<Trip['preferences']>={})=>
  buildTrip({...defaultPreferences(n,[id===emei?'chengdu':'guangzhou'],date),...overrides},catalog,id);
const view=(trip:Trip,i:number)=>dayTimeline({trip,catalog},i);
const times=(v:Timeline)=>v.items.map(r=>[r.id,r.kind,r.start,r.end,r.title]);
function chronology(v:Timeline,where:string){
  for(const [j,r] of v.items.entries()){
    assert.ok(r.end>r.start&&(!j||r.start>=v.items[j-1]!.end),where+' '+r.id+' '+r.start+'–'+r.end);
  }
}
function validate(trip:Trip,where:string){
  const {days,preferences:p}=trip,last=days.length-1;
  assert.equal(days.length,p.days,where);
  assert.equal(cityBlocks(days).reduce((sum,v)=>sum+v,0),days.length,where);
  if(p.allocation)assert.deepEqual(cityBlocks(days),p.allocation,where);
  const stays=hotelStays(trip);
  assert.equal(stays.reduce((n,s)=>n+s.nights,0),last,where);
  for(const b of staysFor(days)){
    const booked=stays.filter(h=>h.first>=b.first&&h.first<=b.last);
    assert.equal(booked.reduce((n,s)=>n+s.nights,0),b.nights,where);
    assert.ok(booked.every(s=>s.city===b.city&&s.checkOut===nextDate(s.checkIn,s.nights)),where);
  }
  for(const [i,d] of days.entries()){
    const rooms=stays.filter(s=>s.checkIn<=d.date&&s.checkOut>d.date);
    assert.equal(rooms.length,Number(i<last),where+' '+i);
    const journey=sideTrip(days,i);
    if(i<last)assert.equal(!!rooms[0]!.away,!!journey&&journey.stage!=='back',where);
    if(journey?.stage==='visit'){
      assert.ok(!d.rail&&d.kind==='explore',where);
      assert.ok(['out','visit'].includes(sideTrip(days,i-1)?.stage??''),where);
      assert.ok(['back','visit'].includes(sideTrip(days,i+1)?.stage??''),where);
    }
  }
  for(const lang of ['en','zh'] as const){
    const views=tripTimelines({trip,catalog},last,lang);
    for(const [i,v] of views.entries()){
      chronology(v,where+' '+i+' '+lang);
      if(sideTrip(days,i))assert.deepEqual(v.conflicts,[],where);
    }
    const first=views[0]!.items,final=views[last]!.items;
    assert.equal(first[0]!.id,'arrival',where);
    if(p.arrivalTime)assert.equal(first[0]!.start,minutes(p.arrivalTime),where);
    assert.ok(first.every(r=>r.id!=='pack'&&r.id!=='checkout'&&!/check out|退房/i.test(r.title)),where);
    assert.equal(first[1]!.id,'bags',where);
    assert.equal(first[1]!.end-first[0]!.start,55,where);
    assert.equal(final.at(-2)!.id,'out',where);
    assert.equal(final.at(-2)!.kind,'move',where);
    assert.equal(final.at(-1)!.kind,'station',where);
    assert.equal(final.at(-1)!.mode,'flight',where);
    assert.equal(final.at(-1)!.end-final.at(-1)!.start,150,where);
    assert.equal(final.at(-1)!.start,final.at(-2)!.end,where);
    assert.equal(final.at(-1)!.end,p.departureTime?minutes(p.departureTime):p.pace==='Relaxed'?1110:1080,where);
    if(sideTrip(days,0)){
      assert.ok(first.find(r=>r.id==='dinner')!.start<=1140,where);
      assert.ok(first.find(r=>r.id==='train')!.start>=first[1]!.end,where);
      assert.ok(!first.some(r=>r.kind==='breakfast'),where);
    }
    if(sideTrip(days,last)){
      assert.equal(final.at(-3)!.id,'pickup',where);
      assert.ok(final.some(r=>r.kind==='lunch')&&final.some(r=>r.id==='store'),where);
      assert.ok(!final.some(r=>r.kind==='dinner'||r.kind==='evening'||r.kind==='checkin'),where);
    }
  }
}
test('all 19 sights reserve both trip boundaries, with every early, midday, evening and unset time, 2–10 days',()=>{
  assert.equal(sights.length,19);
  let count=0;
  for(const p of sights){
    const expected=p.id===kingdom?4:p.id===emei?3:p.outing?.stay?5:p.id==='tiananmen-square'?2:3;
    assert.equal(outingDaysNeeded(p),p.outing?.stay?expected:1);
    for(let n=2;n<=10;n++)for(const arrivalTime of clocks)for(const departureTime of clocks){
      const pref={...defaultPreferences(n,[p.city],date),arrivalTime,departureTime};
      const trip=buildTrip(pref,catalog,p.id);
      if(!arrivalTime&&!departureTime)assert.equal(trip.days.some(d=>d.stops.includes(p.id)),n>=expected,p.id+' '+n);
      validate(trip,[p.id,n,arrivalTime,departureTime].join(' '));
      count++;
    }
  }
  assert.equal(count,19*9*16);
});

function routes(city:CityId):CityId[][]{
  const a=city==='beijing'?'xian':'beijing',b=city==='shanghai'?'xian':'shanghai';
  return [[city,a],[a,city],[city,a,b],[a,city,b],[a,b,city]];
}
test('two and three cities protect the first, middle and last side stays across 2–10 days, both languages',()=>{
  for(const p of sights)for(const route of routes(p.city)){
    const at=route.indexOf(p.city);
    let placed=0;
    for(let n=2;n<=10;n++){
      // Explicit blocks put spare days at the requested base. Intercity
      // trains still own their day, including the day into the final city.
      const allocation=route.map((_,i)=>i===route.length-1?2:1);
      allocation[at]!+=n-allocation.reduce((sum,v)=>sum+v,0);
      const standard=defaultPreferences(n,route,date);
      const base={...standard,allocation};
      if(preferencesError(base)){
        assert.ok(n<route.length+1);
        assert.throws(()=>buildTrip(base,catalog,p.id),/Check your nights/);
        continue;
      }
      for(const arrivalTime of clocks)for(const departureTime of clocks){
        const pref={...base,arrivalTime,departureTime};
        const trip=buildTrip(pref,catalog,p.id);
        const context=[p.id,route,n,arrivalTime,departureTime].join(' ');
        if(trip.days.some(d=>d.stops.includes(p.id)))placed++;
        validate(trip,context);
      }
    }
    assert.ok(placed>0,p.id+' '+route);
  }
});

test('the full connection determines the minimum and every add-days remedy works at the original times',()=>{
  for(const [id,arrivalTime,departureTime,needed] of [
    [emei,undefined,undefined,3],[kingdom,undefined,undefined,4],
    [kingdom,'08:00','20:00',3],[kingdom,'12:35','18:00',3],[kingdom,'12:36','18:00',4],
    [emei,'14:15','18:00',3],[emei,'14:16','18:00',4],
    [emei,'20:00','08:00',5],[kingdom,'13:00','13:00',5],
  ] as const){
    const p=sights.find(s=>s.id===id)!;
    const pref={...defaultPreferences(2,[p.city],date),arrivalTime,departureTime};
    assert.equal(outingDaysNeeded(p,pref),needed);
    const missing=resolvePins(pref,[id],catalog);
    assert.deepEqual(missing,{missing:[id],suggestion:needed});
    const trip=examples(id,needed,{arrivalTime,departureTime});
    assert.ok(trip.days.some(d=>d.stops.includes(id)));
    validate(trip,id);
  }
  const first=view(examples(emei,4),0);
  assert.deepEqual(first.items.slice(0,7).map(r=>r.id),['arrival','bags','to-station','station','train','bus','checkin']);
  assert.deepEqual(first.items.slice(0,7).map(r=>r.end-r.start),[30,25,50,45,60,45,30]);
  assert.equal(first.items[0]!.start,780);
  const zhuhai=examples(kingdom,4);
  assert.deepEqual(zhuhai.days.map((_,i)=>sideTrip(zhuhai.days,i)?.stage),[undefined,'out','visit','back']);
  assert.deepEqual(hotelStays(zhuhai).map(s=>s.nights),[1,2,0]);
  assert.deepEqual(cityStops(zhuhai,'en').map(s=>[s.name,s.nights]),[['Guangzhou',1],['Zhuhai',2],['Guangzhou',0]]);
  assert.deepEqual(cityStops(zhuhai,'zh').map(s=>s.name),['广州','珠海','广州']);
  assert.equal(tripTasks(zhuhai,catalog).filter(t=>t.id.startsWith('hotel-')).length,2);
  assert.equal(tripTasks(examples(emei,3),catalog).filter(t=>t.id.startsWith('hotel-')).length,1);
  const last=view(zhuhai,3);
  assert.deepEqual(last.items.slice(-3).map(r=>[r.start,r.end]),[[790,805],[805,930],[930,1080]]);
  const early=view(examples(kingdom,3,{arrivalTime:'08:00'}),0);
  assert.equal(early.items.find(r=>r.id==='to-station')!.end-early.items[1]!.end,125);
});

test('named airports and stations survive as durations and boarding modes, never private addresses in public material',()=>{
  for(const [id,point,mode,arrive,leave] of [
    [kingdom,'Guangzhou South Railway Station · PRIVATE','train','13:00','15:00'],
    [kingdom,'PRIVATE · 广州南站','train','13:00','15:00'],
    [kingdom,'PRIVATE CAN','flight','08:00','20:00'],
    [emei,'Chengdu East station · PRIVATE','train','13:00','15:00'],
    [emei,'PRIVATE · 成都东站','train','13:00','15:00'],
    [emei,'PRIVATE TFU','flight','08:00','20:00'],
    [emei,'PRIVATE CTU','flight','13:00','20:00'],
  ] as const){
    const trip=examples(id,3,{arrivalPoint:point,departurePoint:point,arrivalTime:arrive,departureTime:leave});
    const source={trip,catalog};
    assert.ok(trip.days[1]!.stops.includes(id),point);
    const from=view(trip,0),back=view(trip,2);
    assert.equal(from.items[0]!.context,point);
    assert.equal(from.items[0]!.start,minutes(arrive));
    assert.equal(back.items.at(-1)!.context,point);
    assert.equal(back.items.at(-1)!.mode,mode);
    assert.equal(back.items.at(-1)!.end,minutes(leave));
    assert.equal(back.items.at(-1)!.start,minutes(leave)-(mode==='train'?75:150));
    const link=tripCode(trip,true),shared=readSharedTrip(link,catalog)!;
    assert.deepEqual(shared.days.map(d=>[d.kind,d.stops]),trip.days.map(d=>[d.kind,d.stops]));
    assert.deepEqual(hotelStays(shared),hotelStays(trip));
    assert.doesNotMatch(decodeURIComponent(link),/PRIVATE|arrivalPoint|departurePoint|arrivalTime|departureTime/);
    const passes=passDays(source);
    assert.deepEqual(passes[0]!.rows.map(r=>r.name),[from.items[0]!.title,from.items[1]!.title,from.items.find(r=>r.id==='train')!.title]);
    assert.deepEqual(passes[2]!.rows.slice(-2).map(r=>r.name),back.items.slice(-2).map(r=>r.title));
    for(const lang of ['en','zh'] as const){
      const tz=lang==='zh',calendar=calendarFile(trip,catalog,lang).replaceAll('\r\n ','');
      const offline=travelCardFile(trip,catalog,lang),summary=sharedSummary(shared,catalog,lang);
      const copy=tripSummary(trip,catalog,lang),schedule=outingSchedule(trip,catalog,lang);
      for(const i of [0,2]){
        const original=dayTimeline(source,i,lang),print=publicDay(source,i,lang,{});
        assert.deepEqual(original.conflicts,[]);
        assert.deepEqual(times(print),times(original));
        assert.deepEqual(times(schedule[i]!),times(original));
        const label=travelLabel(trip.days,i,tz)!;
        assert.equal(summary.days[i]!.stops,label);
        assert.ok(copy.includes(label));
        assert.ok(outingPreview(trip,catalog,lang,i)!.journey!.includes(i===0?arrive:leave));
        for(const r of original.items){
          const line=clock(r.start)+'–'+clock(r.end)+' · '+r.title;
          assert.ok(calendar.includes(escapeCalendar(line)),line);
          assert.ok(offline.includes(escapeText(line)),line);
        }
        assert.doesNotMatch(JSON.stringify([print,calendar,offline,summary,passes,copy]),/PRIVATE/);
      }
    }
  }
  // A time or a terminal on its own also counts. An unidentified point
  // cannot justify using a short connection, even with an empty morning.
  for(const edge of [{arrivalPoint:'Unknown gate'},{departurePoint:'Unknown station'},{arrivalPoint:'Tianfu',arrivalTime:'13:01'}]){
    assert.deepEqual(resolvePins({...defaultPreferences(3,['chengdu'],date),...edge},[emei],catalog).missing,[emei]);
  }
  const atLimit=view(examples(emei,3,{arrivalPoint:'天府机场'}),0);
  assert.equal(atLimit.items.find(r=>r.kind==='dinner')!.start,1140);
  assert.ok(examples(kingdom,3,{arrivalPoint:'广州南站'}).days[1]!.stops.includes(kingdom));
});

test('a saved three-day Zhuhai stay predating the airport check retains all edits, nights and its return flight',()=>{
  const trip=examples(kingdom,3,{arrivalTime:'08:00'});
  delete trip.preferences.arrivalTime;
  trip.stays={'guangzhou-1':'PRIVATE hotel'};
  trip.days[0]!.custom=[{id:'packed',title:'Keep the suitcase'}];
  trip.days[1]!.timing={['visit:'+kingdom]:{at:600,minutes:360}};
  trip.visited=[kingdom];
  const snapshot=JSON.stringify(trip),saved=JSON.parse(snapshot);
  assert.ok(isTrip(saved));
  const first=view(saved,0),last=view(saved,2);
  assert.equal(first.items[0]!.start,780);
  assert.equal(first.items.find(r=>r.kind==='dinner')!.start,1165);
  assert.equal(first.conflicts[0]!.id,'connection');
  assert.equal(view(saved,1).items.find(r=>r.stop)!.start,600);
  assert.equal(last.items.at(-1)!.end,1080);
  assert.equal(last.items.at(-2)!.id,'out');
  assert.deepEqual(hotelStays(saved).map(s=>s.nights),[2,0]);
  const shared=readSharedTrip(tripCode(saved),catalog)!;
  assert.equal(shared.days[1]!.stops[0],kingdom);
  assert.equal(JSON.stringify(saved),snapshot);
});

test('only the two Disneylands offer a flexible evening in the park and the full ride back',()=>{
  for(const sight of sights.filter(s=>s.outing?.park))for(const lang of ['en','zh'] as const){
    const trip=buildTrip(defaultPreferences(outingDaysNeeded(sight),[sight.city],date),catalog,sight.id);
    const i=trip.days.findIndex(d=>d.stops.includes(sight.id));
    const day=dayTimeline({trip,catalog},i,lang),evening=day.items.find(r=>r.kind==='evening')!;
    const show=/evening show|夜间演出/.test(evening.context);
    assert.equal(show,sight.id.endsWith('disneyland'));
    if(show){
      assert.doesNotMatch(evening.context,/\d/);
      assert.equal(day.items.at(-1)!.id,'return');
      assert.ok(day.items.at(-1)!.start>1035&&day.items.at(-1)!.end<=1350);
      assert.equal(day.items.at(-1)!.end-day.items.at(-1)!.start,day.items.find(r=>r.id==='out')!.end-day.items.find(r=>r.id==='out')!.start);
    }
  }
});
