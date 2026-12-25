// Loaded only for a saved-trip proposal that needs the day-page timeline.
import {places} from './catalog';
import {clock,min,modes} from './dayDetails';
import {cityForDay,type DaySource} from './dayModel';
import {readDayTimes} from './dayTiming';
import {tripTimelines,type Timeline} from './dayTimeline';
import type {Applied,PreviewDay} from './helperApply';
import {regionSchedule} from './savedSchedule';
import {shortRoutes} from './shortRoutes';
import {loadSightGuides} from './sightGuides';
import type {TripSource} from './tripHub';
import {regionalDays} from './regionPlan';

function localSource(source:TripSource):DaySource{
  if(source.kind==='city')return {trip:source.item.trip,catalog:places};
  const {plan,times,addresses}=source.item;
  return {plan,times:readDayTimes(times,regionalDays(plan).map(d=>d.date)),addresses,...regionSchedule(source.item)};
}

function timedRoute(view:Timeline,zh:boolean,cityChanged:boolean,departures?:Map<string,string>){
  const lines=view.items.filter(r=>r.mode||r.kind==='visit'||r.kind==='evening'&&r.stop).map(r=>{
    // The day page can say “Metro and bus” or “Transfer and ferry” for a
    // leg whose routing code alone would only say bus or ferry.
    const mode=r.mode&&(r.kind==='move'||r.kind==='return'?r.context.split(' · ',1)[0]:modes[r.mode][zh?1:0]);
    const label=r.stop&&!r.continuation&&departures?.get(r.stop.id);
    return [clock(r.start)+'–'+clock(r.end),mode,r.title+(label||'')].filter(Boolean).join(' · ');
  });
  return [[cityChanged&&view.day.base,view.day.area].filter(Boolean).join(' · '),...lines].join('\n');
}

function shortVisits(before:Timeline|undefined,after:Timeline,zh:boolean){
  const hints:string[]=[];
  for(const r of after.items){
    if(!r.stop||r.continuation||!r.visitMinutes)continue;
    const previous=before?.items.find(old=>old.id===r.id);
    const old=previous?.visitMinutes??r.stop.minutes;
    if(old<=r.visitMinutes||!after.day.timing[r.id]?.minutes)continue;
    const route=shortRoutes[r.stop.id]??r.stop.guide?.access;
    const reason=route&&after.day.slow?route[zh?1:0]:
      after.day.pace==='Relaxed'?(zh?'缩短游览时间，留出休息时间。':'A shorter visit leaves time to rest.'):
      r.end===1050?(zh?'在天黑前游览完。':'Finish the visit before dusk.'):
      (zh?'为当天的其他安排留出时间。':'Leave time for the rest of the day.');
    hints.push(r.title+' · '+min(old,zh)+(zh?' 改为 ':' to ')+min(r.visitMinutes,zh)+' · '+reason);
  }
  return hints;
}

function route(view:Timeline|undefined,summary:string,budget:boolean,zh:boolean,changed:boolean,detailed:boolean,removed?:Map<string,string>){
  if(!view)return summary;
  if(budget)return timedRoute(view,zh,changed,removed);
  if(detailed){
    const lines=view.items.filter(r=>r.stop&&(r.kind==='visit'||r.kind==='evening')).map(r=>{
      const label=!r.continuation&&removed?.get(r.stop!.id);
      const time=clock(r.start)+'–'+clock(r.end);
      // Keep the same name and start as the local outing notice.
      return r.outing&&!r.outing.startsWith('extra:rain:')?r.title+' '+time:
        time+' · '+r.title+(label||'');
    });
    if(lines.length)return [changed&&view.day.base,...lines].filter(Boolean).join('\n');
  }
  const outings=view.items.filter(r=>r.kind==='visit'&&r.outing&&!r.stop?.suggested);
  if(!outings.length)return summary;
  return summary.split('\n').map(line=>{
    const row=outings.find(r=>clock(r.start)===line);
    return row?row.title+' '+clock(row.start):line;
  }).join('\n');
}

// Match DayPage's guide lookup, even on a route with several catalogue
// cities. Replay each city's ledger once, up to its last changed day.
async function views(source:DaySource,days:PreviewDay[],zh:boolean){
  const count='trip' in source?source.trip.days.length:regionalDays(source.plan).length;
  const indices=days.map(d=>d.day-1).filter(i=>i<count);
  const cities=new Set(indices.map(i=>cityForDay(source,i)));
  const result=new Map<number,Timeline>();
  for(const city of cities){
    const selected=indices.filter(i=>cityForDay(source,i)===city);
    const guides=await loadSightGuides(city);
    const trip=tripTimelines(source,selected.at(-1)!,zh?'zh':'en',guides);
    for(const i of selected)result.set(i,trip[i]!);
  }
  return result;
}

export async function schedulePreview(change:Applied,days:PreviewDay[],budget:boolean,zh:boolean,detailed=false):Promise<PreviewDay[]>{
  const [before,after]=await Promise.all([views(localSource(change.before),days,zh),views(localSource(change.after),days,zh)]);
  // A removed catalogue stop can return on another date as a suggestion.
  // Use the final schedule for move labels, just like the removal notice.
  const destinations=new Map<string,number>();
  if(detailed)for(const [index,v] of after)for(const r of v.items)if(r.stop)destinations.set(r.stop.id,index+1);
  return days.map(day=>{
    const a=before.get(day.day-1),b=after.get(day.day-1);
    const departures=new Map(day.departures);
    if(detailed)for(const id of departures.keys()){
      const to=destinations.get(id);
      if(to===day.day)departures.delete(id);
      else if(to)departures.set(id,zh?'（移至第 '+to+' 天）':' (moved to day '+to+')');
    }
    const reasons=b?shortVisits(a,b,zh):[];
    for(const r of b?.items??[]){
      if(!r.outing?.startsWith('extra:rain:')||!r.stop)continue;
      const {access,note}=r.stop;
      if(access)reasons.push(access);
      if(note&&note!==access)reasons.push(note);
    }
    return {...day,departures,before:route(a,day.before,budget,zh,day.cityChanged,detailed,departures),
      after:route(b,day.after,budget,zh,day.cityChanged,detailed),reasons};
  }).filter((row,i)=>!detailed||row.before!==row.after||days[i]!.before!==days[i]!.after);
}
