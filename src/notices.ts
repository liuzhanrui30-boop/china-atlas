import {displayDate,tripRange} from './dateText';
import records from './notices.json';
import type {Place} from './catalog';
import {chunk} from './chunks';
import type {Day,Trip} from './planner';
import type {Timeline} from './dayTimeline';
import {toChinese,type Language} from './language';
import {compactTariff} from './admission';
import {durationText} from './durationText';
import type {RegionalDay} from './regionPlan';

export type Notice = typeof records[number] & {ticketRequired?:boolean;closed?:boolean};
const applies=(n:Notice,date:string)=>n.from<=date && (n.until===null || date<=n.until);
export type NoticeVisit = {id:string; date:string; name?:string};

// The app stores local calendar dates as YYYY-MM-DD. No network or UTC
// conversion is involved, including on the last day of an exhibition.
export function noticesFor(id:string, date:string):Notice[] {
  return records.filter(n => n.id===id && applies(n,date));
}

export function fullyClosed(id:string,date:string) {
  return records.some(n=>n.closed && n.id===id && applies(n,date));
}

export function noticeDate(date:string,zh:boolean) {
  return displayDate(date,zh?'zh':'en');
}

export function noticePeriod({from,until}:Notice,zh:boolean,printing=false) {
  const start=noticeDate(from,zh);
  if(until&&printing)return start+(zh?'至':' to ')+noticeDate(until,zh);
  if(until)return tripRange(from,until,zh?'zh':'en');
  return zh?start+'起，恢复日期待定':'Since '+start+', no end date announced';
}

export function noticeRows(visits:NoticeVisit[]) {
  const seen = new Set<string>();
  return visits.flatMap(visit => {
    const key = visit.date+'/'+visit.id;
    if (seen.has(key)) return [];
    seen.add(key);
    return noticesFor(visit.id,visit.date).map(notice => ({visit,notice}));
  });
}

export function cityVisits(days:Pick<Day,'date'|'stops'>[], catalog:Place[]):NoticeVisit[] {
  return days.flatMap(day => day.stops.map(id => ({
    id, date:day.date, name:catalog.find(p=>p.id===id)?.name,
  })));
}

type RegionalStop = {key:string; partner?:Place; name:string; chinese:string};
// Xi’an Museum is also the Small Wild Goose Pagoda stop in the day model.
export function regionalNoticeId({key,partner}:Pick<RegionalStop,'key'|'partner'>) {
  return partner?.id??(key==='sn3'?'small-pagoda':key);
}
export function regionalVisits(days:RegionalDay[], stops:readonly RegionalStop[], zh:boolean):NoticeVisit[] {
  return days.flatMap(day => day.picks.map(i => {
    const stop=stops[i]!;
    return {id:regionalNoticeId(stop),date:day.date,name:zh?stop.chinese:stop.name};
  }));
}

function ticketNotice(place:Place,date:string|undefined,zh:boolean){
  if(date&&noticesFor(place.id,date).some(n=>n.ticketRequired))
    return zh?'需购票，符合条件者免票':'Paid entry unless exempt';
}

export function shortAdmission(place:Place,date:string|undefined,zh:boolean){
  return ticketNotice(place,date,zh)??compactTariff(place.ticketCny??place.price,date,zh,zh?toChinese(place.price):place.price);
}

export function sightPriceLine(place:Place,date:string,zh:boolean){
  return (place.outing?(zh?'建议游览时间 · ':'Suggested time · '):'')+
    durationText(place.minutes,zh)+' · '+shortAdmission(place,date,zh);
}

export function admissionText(place:Place, date:string|undefined, zh:boolean) {
  return ticketNotice(place,date,zh)??place.ticketCny??place.price;
}

export function timelineVisits({day,visited}:Timeline):NoticeVisit[] {
  const visits=new Map<string,NoticeVisit>();
  for(const stop of [...day.stops,...visited]){
    const id=stop.place?.id??stop.id;
    visits.set(id,{id,date:day.date,name:stop.name});
  }
  return [...visits.values()];
}

// The scheduler can add a visit that isn't in a saved 0.9.0 stop list.
// Replay only matching city dates, and only when the checklist is open.
export async function suggestedVisits(trip:Trip,catalog:Place[],lang:Language):Promise<NoticeVisit[]> {
  if (!trip.fillGaps) return [];
  const scheduled=new Set(trip.days.flatMap(d=>d.stops));
  const candidates=records.filter(n=>!n.closed&&!scheduled.has(n.id)).map(n=>({...n,city:catalog.find(p=>p.id===n.id)?.city}));
  const days=trip.days.flatMap(({date,city},index)=>
    candidates.some(n=>n.city===city && applies(n,date))?[{city,index}]:[]);
  if (!days.length) return [];
  const [{dayTimeline},{loadSightGuides}]=await Promise.all([
    chunk(()=>import('./dayTimeline')),chunk(()=>import('./sightGuides')),
  ]);
  const extra:NoticeVisit[]=[];
  for (const city of new Set(days.map(d=>d.city))) {
    const guides=await loadSightGuides(city).catch(()=>({}));
    for (const d of days) if (d.city===city) {
      const view=dayTimeline({trip,catalog},d.index,lang,guides);
      extra.push(...timelineVisits(view).filter(v=>!scheduled.has(v.id)&&noticesFor(v.id,v.date).length));
    }
  }
  return extra;
}
