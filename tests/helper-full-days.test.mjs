import assert from 'node:assert/strict';
import test from 'node:test';
import {signatures} from '../src/signatures.ts';
import {byId} from '../server/knowledge.mjs';
import {rainSight} from '../server/rain-sights.mjs';
import {hasInterest} from '../server/second-interests.mjs';
import {savedTool} from '../server/trip-tools.mjs';
import {daysOf,timelines} from '../server/trip-view.mjs';
import {fullDayRequests,saved} from './helper-replan-cases.mjs';

const schedule=async t=>(await timelines(t,t.days.length-1))('en');
const minutes=v=>v.items.reduce((sum,r)=>sum+(r.stop&&['visit','evening'].includes(r.kind)?r.end-r.start:0),0);
const suggestions=v=>v.items.flatMap(r=>r.stop?.suggested||r.kind==='evening'&&r.to?[r.stop?.id??r.to]:[]);

test('the three reported interest swaps retain full visits and only trade for new matches',async()=>{
  const required=[['palace','jingshan'],['tower'],['summer-palace','old-summer-palace']];
  for(const [j,[label,trip,tool,args]] of fullDayRequests().slice(0,3).entries()){
    const before=await schedule(trip),{trip:next}=await savedTool(trip,tool,args),after=await schedule(next);
    const i=[1,1,2][j];
    for(const id of required[j])assert.ok(after[i].items.some(r=>r.stop?.id===id),label+' '+id);
    assert.ok(minutes(after[i])>=Math.max(180,.8*minutes(before[i])),label);
    for(const [k,day] of daysOf(trip).entries()){
      const route=next.days[k].stops;
      const lost=day.stops.filter(id=>!route.includes(id));
      const added=route.filter(id=>!day.stops.includes(id)&&args.interests.some(v=>hasInterest(byId.get(id),v)));
      assert.ok(lost.length<=added.length,label);
      if(!lost.length&&!added.length&&!next.times[day.date])
        assert.deepEqual(suggestions(after[k]),suggestions(before[k]),label);
    }
    if(j===0)assert.ok(next.days.some(d=>d.stops.some(k=>['olympic','798'].includes(k))),label);
  }
});

test('rain retains covered sights and the first two landmarks, and names outdoor days and actual removals',async()=>{
  for(const [label,trip,tool,args] of fullDayRequests().slice(3)){
    const before=await schedule(trip);
    const {trip:next,changes}=await savedTool(trip,tool,args);
    const views=await schedule(next),city=trip.days[0].city;
    const remaining=views.flatMap(v=>v.items.flatMap(r=>r.stop?[r.stop.id]:[]));
    const outside=changes.filter(c=>c.startsWith('Outdoor stops'));
    assert.equal(outside.length,1,label);
    assert.match(outside[0],/rain jacket/);
    for(const [i,d] of daysOf(trip).entries()){
      if(d.kind==='explore'&&minutes(before[i])>=150)assert.ok(minutes(views[i])>=150,label);
      for(const id of d.stops){
        const value=rainSight.get(id);
        if(value==='covered'||signatures[city].slice(0,2).includes(id)&&value!=='avoid')
          assert.ok(next.days[i].stops.includes(id),id);
      }
    }
    const removed=trip.days.flatMap(d=>d.stops).filter(id=>!remaining.includes(id));
    const notice=changes.filter(c=>c.startsWith('This change leaves out'));
    assert.deepEqual(notice,removed.length?['This change leaves out '+removed.map(id=>byId.get(id).name).join(', ')+'.']:[]);
    if(city==='beijing')assert.ok(removed.includes('great-wall'));
    if(city==='xian')assert.ok(remaining.includes('army'));
  }
});

test('a shopping centre can follow a visit but never replace a whole sightseeing day',async()=>{
  const trip=saved('chengdu',4,'2032-04-10');
  const {trip:next}=await savedTool(trip,'replan_day',{day:3,rain:true});
  const visits=(await schedule(next))[2].items.filter(r=>r.kind==='visit'&&!r.continuation);
  assert.ok(visits[0].stop.place);
  assert.ok(visits[1].stop.indoor&&visits[1].stop.night);
  assert.ok(minutes({items:visits})>=150);
});

test('reduced pace requests do not acquire full-day gap fillers',async()=>{
  for(const needs of [{pace:'Relaxed'},{children:1},{lessWalking:true},{wheelchair:true}]){
    const t=saved('beijing',4,'2027-07-04');
    if(needs.wheelchair)t.needs.wheelchair=true;
    const {trip}=await savedTool(t,'replan_trip',{interests:['History'],...(needs.wheelchair?{}:needs)});
    for(const [i,day] of daysOf(t).entries())if(day.kind==='explore'){
      const added=Object.keys(trip.times[day.date]??{}).filter(k=>k.startsWith('extra:'));
      assert.deepEqual(added,[],JSON.stringify(needs));
      assert.ok(trip.days[i].stops.length<=day.stops.length);
    }
  }
});

test('an automatic daylight visit still replays before dusk and gives way to a covered visit in rain',async()=>{
  const trip=saved('hongkong',4,'2027-07-04');
  const plan=async args=>(await schedule((await savedTool(trip,'replan_trip',args)).trip))[2];
  const interest=await plan({interests:['Nature']});
  const trail=interest.items.find(r=>r.stop?.id==='dragon-back');
  assert.equal(trail.end,1050);
  assert.ok(minutes(interest)>=.8*minutes((await schedule(trip))[2]));
  const wet=await plan({rain:true});
  assert.ok(!wet.items.some(r=>r.stop?.id==='dragon-back'));
  assert.ok(wet.items.some(r=>r.stop?.id==='m-plus')&&minutes(wet)>=150);
});

test('a saved free day uses real local suggestions with their replayed start times',async()=>{
  const t=saved('hangzhou',6,'2027-10-22'),date=daysOf(t)[4].date;
  assert.equal(minutes((await schedule(t))[4]),0);
  const {trip}=await savedTool(t,'replan_trip',{interests:['History']});
  const view=(await schedule(trip))[4];
  assert.ok(minutes(view)>=150);
  for(const [key,value] of Object.entries(trip.times[date])){
    assert.ok(key.startsWith('extra:'));
    assert.equal(view.items.find(r=>r.outing===key).start,value.at);
  }
});
