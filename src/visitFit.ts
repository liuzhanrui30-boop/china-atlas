import {schedule} from './agent';
import {bookingBounds} from './bookings';
import type {Place} from './catalog';
import {addStopToDay,availableStopsForDay,openOn,replacements,type Trip} from './planner';
import {protectedCityDay,reservedDate} from './rainPlans';
import {chinaClock} from './today';
import type {SavedTrip} from './tripsStore';

import {clock,guideHours,minutes} from './guideHours';
export {guideHours} from './guideHours';

// The dated Panda Base guide gives two admission sessions per season.
// Their end limits entry, but says nothing about when visitors must leave.
function lastSessionEntry(place:Place,date:string){
  if(place.id!=='panda-base'||!place.verified)return;
  const seasons=place.hours?.match(/^Mar–Oct entry ([^.]+)\. Nov–Feb ([^.]+)\./);
  const month=Number(date.slice(5,7));
  const sessions=seasons?.[month>=3&&month<=10?1:2];
  const last=sessions?.match(/^\d\d:\d\d–\d\d:\d\d or \d\d:\d\d–(\d\d:\d\d)$/);
  if(last)return minutes(last[1]!);
}

// A guide range describes a usual opening day, never live admission or inventory.
export function visitStatus(place: Place, date: string, now: number) {
  if (!openOn(place, date)) return 'closed';
  const range = guideHours(place, date);
  const entry = range ? range.entry : lastSessionEntry(place,date);
  const local = chinaClock(now);
  if (local.date === date) {
    const minute = minutes(local.time);
    if (range && minute >= range.close || entry !== undefined && minute > entry) return 'ended';
    if (range && minute + place.minutes > range.close) return 'late';
  }
  if(place.outing&&!range)return 'unknown';
  return range || entry !== undefined || /\b(daily|open 24 hours)\b/i.test(place.hours ?? '') ? 'open' : 'unknown';
}

export function visitWarning(status:ReturnType<typeof visitStatus>){
  return status==='closed'||status==='ended'||status==='late';
}

export type BlockReason='past'|'closed'|'skip'|'busy'|'late'|'time'|'full'|'held';
export type VisitSlot={
  index:number;date:string;when:string;trip:Trip;rank:number;removed?:Place;booked:boolean;
  link?:Place;custom:boolean;flexible:boolean;shift?:string;
};
type Block={index:number;date:string;reason:BlockReason};
export type VisitOptions={existing:number;slots:VisitSlot[];blocked:Block[]};

// Do not edit the saved trip while the visitor compares days. A new day
// object only becomes persistent when the exact preview is accepted.
export function visitOptions(saved:SavedTrip,place:Place,catalog:Place[],now=Date.now()):VisitOptions{
  const {trip,bookings}=saved;
  const existing=trip.days.findIndex(d=>d.stops.includes(place.id));
  const slots:VisitSlot[]=[],blocked:Block[]=[];
  if(existing!==-1)return {existing,slots,blocked};
  const {date:today,time}=chinaClock(now);
  trip.days.forEach((day,index)=>{
    if(day.city!==place.city)return;
    const date=day.date;
    const block=(reason:BlockReason)=>{blocked.push({index,date,reason})};
    if(date<today)return block('past');
    if(place.outing?.stay&&[trip.days[index-1],trip.days[index+1]].some(d=>!d||d.date<today||reservedDate(d.date,bookings)))return block('held');
    if(trip.preferences.excluded?.includes(place.id))return block('skip');
    if(!openOn(place,date))return block('closed');
    const booked=reservedDate(date,bookings),custom=!!day.custom?.length;
    const flexible=!!day.rail&&!day.agent?.startTime;
    const hours=guideHours(place,date);
    const midnight=Date.parse(date+'T00:00:00+08:00');
    const startHour=day.agent?.hour??(trip.preferences.pace==='Relaxed'?10:9);
    const protect=protectedCityDay(trip,index,bookings);
    const before=slots.length;
    let reason:BlockReason=protect?'held':'full';
    function consider(candidate:Trip,removed?:Place){
      let current=candidate.days[index]!;
      let plan=schedule(current,catalog,startHour);
      let added=plan.find(r=>r.place.id===place.id)!;
      let start=added.end-added.place.minutes;
      let shift:string|undefined;
      if(!day.stops.length&&day.kind==='explore'&&!custom&&!booked&&!day.agent?.startTime){
        const earliest=Math.max(hours?.open??0,date===today?Math.ceil((minutes(time)+30)/15)*15:0);
        if(start<earliest&&earliest<=20*60){
          shift=clock(earliest);
          current={...current,agent:{hour:startHour,original:[],...day.agent,startTime:shift}};
          candidate={...candidate,days:candidate.days.map((d,i)=>i===index?current:d)};
          plan=schedule(current,catalog,startHour);
          added=plan[0]!;start=earliest;
        }
      }
      if(!flexible){
        if(date===today&&start<=minutes(time)){reason='past';return}
        if(plan.some(row=>row.end>=1440)){reason='late';return}
        if(hours&&(start<hours.open||added.end>hours.close||(hours.entry!==undefined&&start>hours.entry))){reason='time';return}
        if(removed){
          // Replacing the first stop may shift a later visit across its closing time.
          for(const row of plan){
            const range=guideHours(row.place,date),begins=row.end-row.place.minutes;
            if(range&&(begins<range.open||row.end>range.close||range.entry!==undefined&&begins>range.entry)){reason='time';return}
          }
        }
        const from=midnight+(start-25)*60000,until=midnight+(added.end+25)*60000;
        if(bookings?.some(item=>{
          if(item.done)return false;
          const b=bookingBounds(item);
          return b.start<until&&(item.kind==='stay'?b.start+60000:b.end)>from;
        })){reason='busy';return}
      }else if(booked||date===today){reason='held';return}
      const link=plan.map(r=>r.place).find(p=>p.id!==place.id);
      const rank=(removed?1000:0)+(day.kind!=='explore'?250:0)+(booked?200:0)+(custom?130:0)+
        (flexible?75:0)+(link?0:35)+(shift?15:0)+index;
      slots.push({date,index,removed,when:added.when,rank,link,custom,flexible,booked,shift,trip:candidate});
    }
    const possible=availableStopsForDay(trip,index,catalog).find(p=>p.id===place.id);
    if(possible?.fits)consider(addStopToDay(trip,index,place.id,catalog));
    if(!protect&&before===slots.length){
      for(const id of day.stops){
        if(!replacements(trip,index,id,catalog).some(p=>p.id===place.id))continue;
        const replace={...day,stops:day.stops.map(s=>s===id?place.id:s)};
        consider({...trip,days:trip.days.map((d,i)=>i===index?replace:d),
          checked:trip.checked.filter(s=>s!=='book-'+id&&s!=='book-'+place.id)},catalog.find(p=>p.id===id));
      }
    }
    if(before===slots.length)block(reason);
  });
  slots.sort((a,b)=>a.rank-b.rank);
  return {existing,slots,blocked};
}
