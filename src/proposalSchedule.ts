// Loaded only for a saved-trip proposal with budget or timetable changes.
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
  const lines=view.items.filter(r=>r.mode||r.kind==='visit').map(r=>{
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
    hints.push(r.title+' · '+old+' → '+min(r.visitMinutes,zh)+' · '+reason);
  }
  return hints;
}

function rainVisit(view?:Timeline){
  return view?.items.find(r=>r.outing?.startsWith('extra:rain:')&&r.kind==='visit');
}
function route(view:Timeline|undefined,summary:string,budget:boolean,zh:boolean,changed:boolean,removed?:Map<string,string>){
  if(!view)return summary;
  if(budget)return timedRoute(view,zh,changed,removed);
  const visit=rainVisit(view);
  if(!visit){
    const outings=view.items.filter(r=>r.kind==='visit'&&r.outing&&!r.stop?.suggested);
    if(!outings.length)return summary;
    return summary.split('\n').map(line=>{
      const row=outings.find(r=>clock(r.start)===line);
      return row?row.title+' '+clock(row.start):line;
    }).join('\n');
  }
  if(view.items.some(r=>r.kind==='visit'&&r!==visit))return timedRoute(view,zh,changed,removed);
  return [changed&&view.day.base,clock(visit.start)+'–'+clock(visit.end)+' · '+visit.title].filter(Boolean).join('\n');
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

export async function schedulePreview(change:Applied,days:PreviewDay[],budget:boolean,zh:boolean):Promise<PreviewDay[]>{
  const [before,after]=await Promise.all([views(localSource(change.before),days,zh),views(localSource(change.after),days,zh)]);
  return days.map(day=>{
    const a=before.get(day.day-1),b=after.get(day.day-1);
    const stop=rainVisit(b)?.stop;
    const reasons=b?shortVisits(a,b,zh):[];
    if(stop?.access)reasons.push(stop.access);
    if(stop?.note&&stop.note!==stop.access)reasons.push(stop.note);
    return {...day,before:route(a,day.before,budget,zh,day.cityChanged,day.departures),
      after:route(b,day.after,budget,zh,day.cityChanged),reasons};
  });
}
