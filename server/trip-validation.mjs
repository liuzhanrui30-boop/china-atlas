import {places} from '../src/catalog.ts';
import {helperTripSchema} from '../src/helperTrip.ts';
import {addStopToDay,chinaDate} from '../src/planner.ts';
import {regionalGuide} from '../src/regionPlan.ts';
import {byId,checkSight,TripConflict} from './knowledge.mjs';
import {daysOf,protectedDate,same,sourceFor,timelines} from './trip-view.mjs';
import {walkingComparison,walkingOptions} from './walking.mjs';

export function deny(lang,en,zh){throw new TripConflict(lang==='zh'?zh:en)}
export function requireFit(ok,lang){
  if(!ok)deny(lang,'That change does not fit the route or available time. Could you choose another day or stop?',
    '路线或时间不合适。可以换一天或换个景点吗？');
}

const profile=t=>({needs:t.needs,budget:t.plan.budget,pace:t.kind==='region'?t.dayPace??(t.plan.relaxed?'Relaxed':'Balanced'):t.plan.pace});
export function keepBookedDays(before,t,lang,notes){
  const days=daysOf(before),locked=[];
  for(const [i,d] of days.entries())if(protectedDate(before,d.date)){
    locked.push(i+1);
  }
  if(locked.length===days.length)deny(lang,'Every day is in the past or protected by a booking or private plan.',
    '所有日期都已过去，或有预订、私人安排，无法调整。');
  if(locked.length)notes.unshift(lang==='zh'?'第 '+locked.join('、')+' 天保持原样。':
    (locked.length===1?'Day '+locked[0]+' was':'Days '+locked.join(', ')+' were')+' left unchanged.');
}

function locks(before,t,oldDays,days,lang){
  for(const old of oldDays){
    if(!protectedDate(before,old.date))continue;
    const date=old.date,d=days.find(d=>d.date===date);
    if(!same(old,d)||before.areas[date]!==t.areas[date]||!same(before.times[date],t.times[date]))
      deny(lang,'This would change a day with a booking, a private plan or a past visit. Which other day works?',
        '这样会改动已有预订、私人安排或已过去的日期。可以换一天吗？');
  }
}

export async function validate(before,t,oldDays,lang,edit,notes,checked){
  const days=daysOf(t),zh=lang==='zh';
  locks(before,t,oldDays,days,lang);
  if(oldDays.some(d=>protectedDate(before,d.date)))t.baseline??=before;
  requireFit(t.plan.start>=chinaDate()||t.plan.start===before.plan.start,lang);
  const ids=days.flatMap(d=>d.stops);
  if(t.mustSee.some(id=>!ids.includes(id)))deny(lang,'That would remove a must-see. Which other stop can change?',
    '这样会移除必去景点。可以改动哪个其他景点？');
  requireFit(ids.length===new Set(ids).size,lang);
  helperTripSchema.parse(t);
  const region=t.kind==='region'&&regionalGuide(t.plan.id);
  const changedProfile=!same(profile(before),profile(t));
  const touched=days.map((d,i)=>!same(oldDays[i],d)||!same(t.times[d.date],before.times[d.date])||
    t.areas[d.date]!==before.areas[d.date]||changedProfile&&!protectedDate(before,d.date));
  const warned=new Set();
  function warn(i,message){
    if(warned.has(i))return;
    warned.add(i);
    notes.push((zh?'第 '+(i+1)+' 天':'Day '+(i+1))+' · '+message);
  }
  for(const [i,d] of days.entries()){
    for(const id of d.stops){
      if(!region)requireFit(byId.get(id)?.city===d.city&&!t.plan.excluded.includes(id),lang);
      try{checkSight(id,d.date,lang,region?region.stops[Number(id[2])]:undefined)}
      catch(error){
        if(touched[i]||!(error instanceof TripConflict))throw error;
        warn(i,error.message);
      }
    }
    if(region||!touched[i]||same(d.stops,oldDays[i]?.stops)&&d.kind===oldDays[i]?.kind&&d.date===oldDays[i]?.date)continue;
    let {trip}=sourceFor(t);
    trip.days[i].stops=[];
    const catalog=t.needs.lessWalking||t.needs.wheelchair?places.map(p=>{
      const duration=t.times[d.date]?.['visit:'+p.id]?.minutes;
      return duration&&duration<p.minutes?{...p,minutes:duration}:p;
    }):places;
    const shortRoutes=new Set();
    if(t.needs.lessWalking&&!t.needs.wheelchair){
      const effort=await walkingOptions(d.city);
      for(const id of d.stops)if(effort(byId.get(id)).alternate&&t.times[d.date]?.['visit:'+id]?.minutes<=90)shortRoutes.add(id);
    }
    for(const id of d.stops){
      const next=addStopToDay(trip,i,id,catalog,shortRoutes);
      requireFit(next!==trip,lang);
      trip=next;
    }
  }
  const views=(await timelines(t,days.length-1))(lang);
  // An outing must survive the dated day-page lookup, reopening times and
  // travel checks. A stale or invented timing key cannot stand in for a visit.
  const scheduled=new Set(ids);
  for(const [i,v] of views.entries())for(const key of Object.keys(t.times[days[i].date]??{})){
    if(!key.startsWith('extra:rain:'))continue;
    const visit=v.items.find(r=>r.outing===key&&r.kind==='visit');
    requireFit(visit?.stop?.indoor&&(visit.stop.place?days[i].stops.includes(visit.stop.id):!scheduled.has(visit.stop.id)),lang);
    scheduled.add(visit.stop.id);
  }
  let prior;
  async function original(){return prior??=(await timelines(before,oldDays.length-1))(lang)}
  for(const [i,view] of views.entries()){
    const d=days[i];
    const conflicts=view.conflicts.filter(c=>!(c.window&&checked?.has(c.stop?.id)));
    if(!touched[i]&&conflicts.length){
      const old=(await original())[i];
      if(conflicts.every(c=>old.conflicts.some(v=>v.id===c.id&&v.message===c.message))){
        warn(i,conflicts[0].message);
        continue;
      }
    }
    if(conflicts.length)throw new TripConflict(conflicts[0].message+(zh?' 可以调整时间吗？':' Could you choose another time?'));
    if(edit&&edit.date===d.date){
      const row=view.items.find(r=>r.id===edit.id);
      requireFit(row&&!row.fixed&&(edit.at===undefined||row.start===edit.at)&&
        (edit.minutes===undefined||(row.visitMinutes??row.end-row.start)===edit.minutes),lang);
    }
  }
  if(t.needs.lessWalking&&!before.needs.lessWalking)
    notes.push(walkingComparison(await original(),views,lang));
  return views;
}
