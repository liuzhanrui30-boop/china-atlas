import assert from 'node:assert/strict';
import test from 'node:test';
import {cityIds} from '../src/catalog.ts';
import {interests} from '../src/planner.ts';
import {signatures,isNightSight} from '../src/signatures.ts';
import {hasInterest} from '../server/second-interests.mjs';
import {byId} from '../server/knowledge.mjs';
import {savedTool} from '../server/trip-tools.mjs';
import {daysOf,timelines} from '../server/trip-view.mjs';
import {saved} from './helper-replan-cases.mjs';

// Both gateways use this scheduler. Run the complete inventory once here,
// in addition to replaying the reported cases through both HTTP handlers.
async function check(trip,args,failures,inspect){
  const label=[trip.days[0].city,trip.days.length,args.interests?.[0]].filter(Boolean).join(' ');
  try{
    const {trip:next}=await savedTool(trip,'replan_trip',args);
    const views=(await timelines(next,next.days.length-1))('en');
    const visits=views.flatMap(v=>v.items.filter(r=>r.stop&&!r.continuation).map(r=>r.stop.id));
    if(views.some(v=>v.conflicts.length))failures.push([label,'conflict']);
    if(new Set(visits).size!==visits.length)failures.push([label,'duplicate',visits]);
    for(const [i,day] of daysOf(trip).entries()){
      if(day.kind==='explore'&&day.stops.length&&!views[i].items.some(r=>r.stop&&!isNightSight(r.stop.id)))
        failures.push([label,'empty day',i+1]);
    }
    inspect(label,next,views,visits);
  }catch(e){failures.push([label,e.message])}
}

test('656 saved-trip replans retain matching sights and the city landmarks already on the trip',async()=>{
  const errors=[];
  let count=0;
  for(const id of cityIds)for(const n of [3,4,5,6]){
    const trip=saved(id,n),old=trip.days.flatMap(d=>d.stops);
    const keep=signatures[id].slice(0,n>=4?2:1).filter(k=>old.includes(k));
    for(const interest of interests){
      const matches=k=>hasInterest(byId.get(k),interest);
      await check(trip,{interests:[interest]},errors,(label,next,views,visits)=>{
        const ids=next.days.flatMap(d=>d.stops);
        const lost=keep.filter(k=>!ids.includes(k)),lostMatches=old.filter(matches).filter(k=>!ids.includes(k));
        if(lost.length||lostMatches.length)errors.push([label,'lost',lost,lostMatches]);
        if(ids.filter(matches).length<old.filter(matches).length)errors.push([label,'fewer matches']);
        for(const k of ids)if(!visits.includes(k))errors.push([label,'not scheduled',k]);
      });
      count++;
    }
  }
  assert.equal(count,656);
  assert.deepEqual(errors,[]);
});

test('less walking keeps all 164 three-to-six-day routes feasible',async()=>{
  const errors=[];
  for(const id of cityIds)for(const n of [3,4,5,6]){
    const trip=saved(id,n);
    await check(trip,{lessWalking:true},errors,(label,next,views,visits)=>{
      for(const k of trip.days.flatMap(d=>d.stops))if(!visits.includes(k))errors.push([label,'missing',k]);
    });
  }
  assert.deepEqual(errors,[]);
});

test('all 41 day-two rain requests give a timed visit or explain the existing indoor option',async()=>{
  const errors=[];
  for(const id of cityIds){
    const trip=saved(id);
    const view=(await timelines(trip,1))('en')[1];
    if(!view.day.indoor.length)continue;
    try{
      const result=await savedTool(trip,'replan_day',{day:2,rain:true});
      if(result.status==='advice'){
        if(!view.day.indoor.some(s=>result.notes.join(' ').includes(s.name)))errors.push([id,'missing name']);
        continue;
      }
      const next=(await timelines(result.trip,2))('en');
      if(!next[1].items.some(r=>r.kind==='visit'&&view.day.indoor.some(s=>s.id===r.stop.id))||
        next.some(v=>v.conflicts.length))errors.push([id,'missing indoor visit or conflict']);
      for(const i of [0,2])assert.deepEqual(result.trip.days[i],trip.days[i]);
    }catch(e){errors.push([id,e.message])}
  }
  assert.deepEqual(errors,[]);
});

test('rain proposals use the day page’s indoor options across all 41 cities',async()=>{
  const errors=[];
  for(const id of cityIds)for(const n of [3,4,6]){
    const trip=saved(id,n);
    await check(trip,{rain:true},errors,(label,next,views)=>{
      const indoors=views.some(v=>v.items.some(r=>r.stop&&v.day.indoor.some(s=>s.id===r.stop.id)));
      if(!indoors&&views.some(v=>v.day.indoor.length))errors.push([label,'no indoor outing']);
    });
  }
  assert.deepEqual(errors,[]);
});
