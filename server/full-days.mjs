import {daylightEnd} from '../src/guideHours.ts';
import {addStopToDay} from '../src/planner.ts';
import {isNightSight} from '../src/signatures.ts';
import {same,sourceFor,timelines} from './trip-view.mjs';

export const visitMinutes=view=>view.items.reduce((total,r)=>
  total+(r.stop&&(r.kind==='visit'||r.kind==='evening')?r.end-r.start:0),0);
export const shortDay=t=>t.plan.pace==='Relaxed'||t.needs.lessWalking||t.needs.wheelchair||t.needs.children>0;
export const schedule=async(t,lang)=>(await timelines(t,t.days.length-1))(lang);

// Match the local outing rule in dayBreaks. A stated closing time wins.
export const afterDaylight=r=>r.kind==='visit'&&!!r.stop&&r.end>(daylightEnd(r.stop)??Infinity);
export function fitDaylight(t,view,checked){
  for(const row of view.items.filter(afterDaylight)){
    if(checked?.has(row.stop.id))continue;
    const visit=row.continuation?view.items.find(r=>r.id==='visit:'+row.stop.id):row;
    if(!visit?.visitMinutes||visit.fixed)return false;
    // A lunch break splits a visit into two rows. Shorten the visit once,
    // never the intervening meal or its fixed continuation row.
    const minutes=visit.visitMinutes-(row.end-daylightEnd(row.stop));
    if(minutes<30)return false;
    const times=t.times[view.day.date]??={};
    times[visit.id]={...times[visit.id],minutes};
  }
  return true;
}

// Unmodified days share a ledger of suggestions. A candidate may fit its own
// date but take a walk or an evening away from an earlier or later day.
function suggestions(view){
  return view.items.flatMap(r=>r.stop?.suggested||r.kind==='evening'&&r.to?[r.stop?.id??r.to]:[]);
}
function fitsRoute(t,i){
  let {trip}=sourceFor(t);
  trip.days[i].stops=[];
  for(const key of t.days[i].stops){
    const next=addStopToDay(trip,i,key);
    if(next===trip)return false;
    trip=next;
  }
  return true;
}

// Try the actual day planner, with its private suggestion ledger and complete
// travel and meal schedule. Only copy a successful trial back into the edit.
export async function tryDay(t,views,i,stops,lang,{times,edited=t.days[i].edited,accept,keepOthers=true}={}){
  const date=views[i].day.date;
  const trial={...t,days:t.days.slice(),times:{...t.times}};
  trial.days[i]={...t.days[i],stops,edited};
  const saved=times??t.times[date];
  if(saved&&Object.keys(saved).length)trial.times[date]=structuredClone(saved);
  else delete trial.times[date];
  if(!same(stops,t.days[i].stops)&&!fitsRoute(trial,i))return;
  const next=await schedule(trial,lang);
  const view=next[i];
  if(view.conflicts.length||!fitDaylight(trial,view))return;
  if(next[i].items.some(afterDaylight)){
    const checked=await schedule(trial,lang);
    if(checked[i].conflicts.length||checked[i].items.some(afterDaylight)||
      view.items.some(r=>afterDaylight(r)&&!checked[i].items.some(s=>s.stop?.id===r.stop.id)))return;
    next.splice(0,next.length,...checked);
  }
  if(stops.some(k=>!next[i].items.some(r=>r.stop?.id===k)))return;
  for(const [key,value] of Object.entries(trial.times[date]??{})){
    if(!key.startsWith('extra:')||value.at===undefined)continue;
    if(!next[i].items.some(r=>r.outing===key&&r.start===value.at))return;
  }
  for(const [j,v] of next.entries()){
    if(i===j)continue;
    if(v.conflicts.some(c=>!views[j].conflicts.some(old=>old.id===c.id&&old.message===c.message)))return;
    if(keepOthers&&!same(suggestions(views[j]),suggestions(v)))return;
  }
  if(accept&&!accept(next[i],next))return;
  Object.assign(t.days[i],trial.days[i]);
  if(trial.times[date])t.times[date]=trial.times[date];else delete t.times[date];
  return next;
}

export function withStop(ids,id){
  return isNightSight(id)?[...ids,id]:[...ids.filter(k=>!isNightSight(k)),id,...ids.filter(isNightSight)];
}

// The day page already filtered these ideas by distance, last entry, the
// onward journey and daylight. Record its actual start after the transfer.
export async function fillNearby(t,views,i,target,lang){
  const date=views[i].day.date;
  while(visitMinutes(views[i])<target){
    const current=views[i],times={...t.times[date]};
    for(const row of current.items)if(row.outing&&row.stop?.suggested)times[row.outing]={at:row.start};
    const ideas=current.items.flatMap(gap=>(gap.ideas??[]).map(o=>({...o,at:gap.start+o.minutes})))
      .filter(o=>o.duration>=30&&o.minutes+o.returnMinutes<=o.duration);
    let improved;
    for(const idea of ideas){
      if(times[idea.key]||idea.stop.indoor&&idea.stop.night)continue;
      const trial=await tryDay(t,views,i,t.days[i].stops,lang,{
        times:{...times,[idea.key]:{at:idea.at}},
        accept:v=>visitMinutes(v)>visitMinutes(current)&&v.items.some(r=>r.outing===idea.key&&r.start===idea.at)&&
          current.items.every(r=>!r.stop||v.items.some(s=>s.stop?.id===r.stop.id))
      });
      if(!trial)continue;
      improved=trial;
      break;
    }
    if(!improved)break;
    views=improved;
  }
  return views;
}
