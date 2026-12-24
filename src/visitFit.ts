import {schedule} from './agent';
import {bookingBounds} from './bookings';
import type {Place} from './catalog';
import {addStopToDay,availableStopsForDay,openOn,replacements,type Trip} from './planner';
import {protectedCityDay,reservedDate} from './rainPlans';
import {chinaClock} from './today';
import type {SavedTrip} from './tripsStore';

const minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
const clock=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

// Read only unambiguous ranges in the bundled guide. No range is evidence
// of available tickets. Entry slots, split sessions and seasonal texts
// without a known selector are left to the visitor and the official link.
export function guideHours(place:Place,date:string){
  const text=place.hours??'';
  if(/entry \d\d:\d\d.* or /.test(text))return;
  const ranges=[...text.matchAll(/\b(\d\d:\d\d)\s*[–-]\s*(\d\d:\d\d)\b/g)];
  if(!ranges.length)return;
  const month=Number(date.slice(5,7)),day=new Date(date+'T00:00Z').getUTCDay();
  let index=0;
  if(ranges.length>1){
    if(ranges.length!==2)return;
    if(/Nov–Apr/.test(text)&&/May–Oct/.test(text))index=Number(month>=5&&month<=10);
    else if(/Through 31 March 2027/.test(text))index=Number(date>'2027-03-31');
    else if(/Apr–Oct/.test(text)&&/Nov–Mar/.test(text))index=Number(month<4||month>10);
    else if(/Mar–Oct/.test(text)&&/Nov–Feb/.test(text))index=Number(month<3||month>10);
    else if(/Apr–Nov/.test(text)&&/Dec–Mar/.test(text))index=Number(month<4||month>11);
    else if(/Tue–Thu and Sun/.test(text)&&/Fri–Sat/.test(text))index=Number(day===5||day===6);
    else return;
  }
  const selected=ranges[index]!;
  const open=minutes(selected[1]!),close=minutes(selected[2]!);
  const after=text.slice(selected.index!+selected[0].length,ranges[index+1]?.index);
  const last=after.match(/last (?:entry|admission|tickets)(?: usually)? (\d\d:\d\d)|entry at (\d\d:\d\d)/i);
  const entry=last?minutes((last[1]??last[2])!):undefined;
  if(open>=close||close>1440)return;
  return {open,close,entry,label:clock(open)+' – '+clock(close)};
}

// A guide range describes a usual opening day, never live admission or inventory.
export function visitStatus(place: Place, date: string, now: number) {
  if (!openOn(place, date)) return 'closed';
  const range = guideHours(place, date);
  const local = chinaClock(now);
  if (range && local.date === date) {
    const minute = minutes(local.time);
    if (minute >= range.close || range.entry !== undefined && minute > range.entry) return 'ended';
    if (minute + place.minutes > range.close) return 'late';
  }
  return range || /\b(daily|open 24 hours)\b/i.test(place.hours ?? '') ? 'open' : 'unknown';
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
