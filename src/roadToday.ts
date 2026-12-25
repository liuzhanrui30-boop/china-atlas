import {sightTitle} from './sightTitle';
import {schedule} from './agent';
import type {Place} from './catalog';
import {destination} from './visit';
import {openOn,type Trip} from './planner';
import {staysAt} from './overnights';
import {regionalDays,regionalGuide,regionalStays,visitIssues,visitName,timeHint} from './regionPlan';
import {addressKey} from './regionStore';
import type {HubTrip} from './tripHub';
import type {BookingContext} from './bookings';
import {chinaClock,dayFocus,plannedTarget} from './today';
import {stopForecastId,type ForecastId} from './forecastPoints';

export function remainingCitySlots(trip:Trip,day:Trip['days'][number],places:Place[]){
  const hour=day.agent?.hour??(trip.preferences.pace==='Relaxed'?10:9);
  return schedule(day,places,hour,!!trip.firstVisit).flatMap(({place,end},i)=>{
    if(!openOn(place,day.date)||trip.visited?.includes(place.id))return [];
    const prev=i?places.find(p=>p.id===day.stops[i-1]):undefined;
    return [{place,minutes:place.minutes,address:destination(place.id,place.address),
      from:prev?destination(prev.id,prev.address):undefined,
      untilMinute:day.rail&&!day.agent?.startTime?1200:end,
      warn:!!place.reservation&&!trip.checked.includes('book-'+place.id)}];
  });
}
export function regionalCutoff(window:string,picks:number){
  if(window==='Late afternoon')return 20*60;
  if(window==='Morning')return (picks>1?13:17)*60;
  return 18*60;
}
export type RoadStop={
  title:string;address?:string;from?:string;warn?:boolean;hold?:boolean;
  untilMinute?:number;minutes?:number;
};
export type RoadDay={
  index:number;date:string;name:string;hotel?:string;forecast?:ForecastId;weatherPlace?:string;
  next?:RoadStop;elapsed:boolean;focus:ReturnType<typeof dayFocus>;
};

// A local read model. Never include it in a draft, route link or agent messages.
export function roadDay(row:HubTrip,context:BookingContext,catalog:Place[],now:number,
  lang:'en'|'zh',t:(x:string)=>string,wanted?:string):RoadDay|undefined{
  const today=chinaClock(now).date;
  const date=wanted??(today<row.start?row.start:today);
  const index=context.days.findIndex(d=>d.date===date);
  const info=context.days[index];
  if(!info)return;
  let hotel:string|undefined,forecast:ForecastId|undefined,weatherPlace:string|undefined;
  let targets:RoadStop[];
  if(row.kind==='city'){
    const {trip}=row.item;
    const day=trip.days[index];
    if(!day||day.date!==date)return;
    if(index<trip.days.length-1)hotel=staysAt(trip,index);
    forecast=day.city;
    weatherPlace=info.name.split(' → ').at(-1);
    targets=remainingCitySlots(trip,day,catalog)
      .map(({place,...slot})=>({...slot,title:t(sightTitle(place.name))}));
  }else{
    const {plan,visits=[],addresses}=row.item;
    const days=regionalDays(plan);
    const day=days[index];
    if(!day||day.date!==date)return;
    const stay=regionalStays(days).find(s=>s.checkIn<=date&&date<s.checkOut);
    if(stay)hotel=addresses?.[addressKey(stay)];
    const guide=regionalGuide(plan.id);
    const issues=visitIssues(plan,days);
    targets=day.picks.flatMap((pick,i)=>{
      const spot=guide.stops[pick]!;
      if(visits.includes(date+'/'+pick))return [];
      const hold=issues.some(v=>v.date===date&&v.index===pick);
      return [{title:visitName(spot,lang),address:hold?undefined:spot.pin,hold,
        from:i?guide.stops[day.picks[i-1]!]!.pin:undefined,
        untilMinute:regionalCutoff(timeHint(spot,i),day.picks.length)}];
    });
    const point=day.picks.find(n=>!visits.includes(date+'/'+n))??day.picks[0]??
      plan.order.find(n=>guide.stops[n]!.base===day.end);
    if(point!==undefined){
      const spot=guide.stops[point]!;
      weatherPlace=visitName(spot,lang);
      forecast=stopForecastId(spot.key);
    }
  }
  const {next,earlier}=plannedTarget(targets,date,now);
  return {date,index,name:info.name,hotel,forecast,weatherPlace,next,elapsed:!next&&!!earlier.length,
    focus:dayFocus(context,date,now,next?.minutes)};
}
