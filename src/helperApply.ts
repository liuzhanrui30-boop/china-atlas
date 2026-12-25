import {sightTitle} from './sightTitle';
import {durationText} from './durationText';
import {cityPreferences,helperAnswers,helperTrip,proposalSchema,type HelperTrip,type TripProposal} from './helperTrip';
import {chinaDate,formatDate,itineraryDays,type Trip} from './planner';
import {regionalDays,regionalGuide,visitName} from './regionPlan';
import {matchingAddresses,type RegionRecord} from './regionStore';
import {readDayTimes} from './dayTiming';
import type {HubTrip,TripSource} from './tripHub';
import {cities,places} from './catalog';
import {toChinese} from './language';
import {cityName} from './tripNames';
import {isTrip} from './tripsStore';
import {bookingAgenda} from './bookings';
import {cityBookingDays,regionBookingDays} from './bookingDays';
import {chunk} from './chunks';
import type {SavedSchedule} from './savedSchedule';

type City=Extract<HelperTrip,{kind:'city'}>;
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const dates=(t:HelperTrip)=>t.kind==='region'?regionalDays(t.plan).map(d=>d.date):itineraryDays(cityPreferences(t)).map(d=>d.date);

function cityPlan(t:City,old?:Trip):Trip{
  const preferences={...old?.preferences,...cityPreferences(t)};
  if(old?.preferences.childAges)preferences.childAges=Array.from({length:t.needs.children},(_,i)=>old.preferences.childAges?.[i]??null);
  const days=itineraryDays(preferences).map((day,i)=>{
    const {city,stops,hour,startTime,edited}=t.days[i]!;
    if(day.city!==city)throw Error('route');
    const original=old?.days.find(d=>d.date===day.date&&d.city===city);
    if(original&&(t.lockedDates.includes(day.date)||day.date<chinaDate()))return original;
    return {...day,stops,timing:t.times[day.date],editedStops:edited,
      agent:hour===undefined?undefined:{hour,startTime,original:stops}};
  });
  return {...old,preferences,days,mustSee:t.mustSee,checked:old?.checked??[],firstVisit:t.firstVisit,fillGaps:t.fillGaps,
    ...(old?.costs?{costs:{...old.costs,children:t.needs.children,seniors:t.needs.seniors}}:{})};
}

function cityBaseline(before:City,row:HubTrip){
  if(row.kind!=='city')throw Error('route');
  const {arrivalPoint,departurePoint,...preferences}=row.item.trip.preferences;
  return {...cityPlan(before),preferences};
}

function localSchedule(row:HubTrip,before:HelperTrip,t:HelperTrip,locked:string[]):SavedSchedule{
  const info:SavedSchedule={areas:t.areas,needs:t.needs,dayPace:t.kind==='region'?t.dayPace:undefined,
    valuePlan:t.kind==='city'&&t.plan.budget==='Value'};
  if(locked.length){
    const previous=row.kind==='city'?row.item.trip.helper:row.item.helper;
    // Recreate automatic meals, stops and transfers from the pre-edit route.
    // Never copy private fields from a network response.
    const base=before.kind==='city'?{trip:cityBaseline(before,row),areas:before.areas,valuePlan:previous?.valuePlan}:
      {plan:before.plan,times:before.times,areas:before.areas,answers:helperAnswers(before),dayPace:before.dayPace};
    info.frozen={dates:locked,base:previous?.frozen?.base??base};
  }
  return info;
}

function schedule(t:HelperTrip){
  const days=t.kind==='city'?t.days:regionalDays(t.plan);
  return dates(t).map((date,i)=>({date,day:days[i],times:t.times[date],area:t.areas[date]}));
}

export type Applied={before:TripSource;after:TripSource;key:string;updated:number;review:string[]};
export function revision(row:TripSource){
  return row.kind==='city'?Date.parse(row.item.updatedAt):row.item.updated;
}
export function changeRecord(row:HubTrip,source:{key:string;updated:number},proposal:TripProposal,now=Date.now()):Applied{
  if(source.key!==row.key||source.updated!==row.updated)throw Error('stale');
  const t=proposalSchema.parse(proposal).trip,before=helperTrip(row);
  if(before.kind!==t.kind||!same(before.mustSee,t.mustSee)||!same(before.lockedDates,t.lockedDates))throw Error('route');
  const next=schedule(t);
  const locked=schedule(before).filter(d=>before.lockedDates.includes(d.date)||d.date<chinaDate());
  if(locked.some(d=>!same(d,next.find(a=>a.date===d.date))))throw Error('locked');
  const helper=localSchedule(row,before,t,locked.map(d=>d.date));
  const updated=Math.max(now,row.updated+1);
  let after:TripSource;
  if(row.kind==='city'&&t.kind==='city'){
    const trip={...cityPlan(t,row.item.trip),helper};
    const stops=trip.days.flatMap(d=>d.stops);
    if(!isTrip(trip)||t.mustSee.some(k=>!stops.includes(k))||new Set(stops).size!==stops.length)throw Error('route');
    after={kind:'city',item:{...row.item,...cityName(trip,row.item),trip,updatedAt:new Date(updated).toISOString()}};
  }else if(row.kind==='region'&&t.kind==='region'&&row.item.plan.id===t.plan.id){
    const old=row.item,addresses=matchingAddresses(t.plan,old.addresses);
    // Retain an address for a removed or shortened stay without assigning
    // it to different nights. An exact stay can recover it later.
    const retained={...old.retainedAddresses,...old.addresses};
    for(const [key,value] of Object.entries(matchingAddresses(t.plan,retained))){addresses[key]=value;delete retained[key]}
    const times={...t.times},original=readDayTimes(old.times,dates(before));
    for(const day of locked)if(original?.[day.date])times[day.date]=original[day.date]!;
    const item:RegionRecord={...old,plan:t.plan,addresses,helper,times,updated,
      retainedAddresses:Object.keys(retained).length?retained:undefined};
    after={kind:'region',item};
  }else throw Error('route');
  const days=after.kind==='city'?cityBookingDays(after.item.trip,places,'en'):regionBookingDays(after.item.plan,'en');
  const review=bookingAgenda(after.item.bookings??[],days).needsReview.map(r=>r.item.title);
  return {before:{kind:row.kind,item:row.item} as TripSource,after,key:row.key,updated,review};
}

export type PreviewDay={
  day:number;title:string;before:string;after:string;reasons?:string[];
  cityChanged:boolean;departures:Map<string,string>;
};

function cardDate(date:string,zh:boolean){
  const weekday=new Date(date+'T00:00:00Z').getUTCDay();
  return zh?formatDate(date,false,'zh')+' 周'+'日一二三四五六'[weekday]:
    ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][weekday]+', '+formatDate(date);
}

export function changeRows(before:HelperTrip,after:HelperTrip,zh:boolean,includeAll=false):PreviewDay[]{
  const lang=zh?'zh':'en';
  const pace=(t:HelperTrip)=>t.kind==='city'?t.plan.pace:t.dayPace??(t.plan.relaxed?'Relaxed':'Balanced');
  const paceChanged=pace(before)!==pace(after);
  const budgetChanged=before.plan.budget!==after.plan.budget;
  const today=chinaDate();
  function describe(t:HelperTrip){
    const days=dates(t),region=t.kind==='region'?regionalGuide(t.plan.id):undefined;
    const route=t.kind==='region'?regionalDays(t.plan):undefined;
    return days.map((date,i)=>{
      const d=route?.[i],city=t.kind==='city'?t.days[i]:undefined;
      const title=city?cities[city.city][zh?'chinese':'name']:region!.data.bases[d!.end]![zh?'zh':'en'];
      const visits=city?city.stops.map(id=>{
        const name=sightTitle(places.find(p=>p.id===id)!.name);
        return {id,name:zh?toChinese(name):name};
      }):d!.picks.map(j=>({id:region!.stops[j]!.key,name:visitName(region!.stops[j]!,lang)}));
      const timings=Object.entries(t.times[date]??{}).map(([key,row])=>{
        const id=key.split(':').at(-1),place=places.find(p=>p.id===id);
        const time=row.at===undefined?'':String(Math.floor(row.at/60)).padStart(2,'0')+':'+String(row.at%60).padStart(2,'0');
        const detail=[time,row.minutes&&durationText(row.minutes,zh),row.omitted&&(zh?'略过':'Omitted')].filter(Boolean).join(' ');
        const visit=visits.find(v=>'visit:'+v.id===key);
        if(visit){
          if(detail)visit.name+=' '+detail;
          return '';
        }
        return [place&&(zh?toChinese(sightTitle(place.name)):sightTitle(place.name)),detail].filter(Boolean).join(' ');
      });
      const area=t.areas[date],protectedDay=before.lockedDates.includes(date)||date<today;
      const speed=paceChanged&&!protectedDay?pace(t):undefined;
      const start=city?.startTime??(city?.hour!==undefined?String(city.hour).padStart(2,'0')+':00':undefined);
      const budget=budgetChanged&&!protectedDay?t.plan.budget:undefined;
      const details=[budget&&(zh?toChinese(budget):budget),speed&&(zh?toChinese(speed):speed),start].filter(Boolean).join(' · ');
      const outing=Object.keys(t.times[date]??{}).find(k=>k.startsWith('extra:rain:'));
      return {date,city:title,details,visits,timings,outing,area:area&&(zh?toChinese(area):area)};
    });
  }
  const a=describe(before),b=describe(after);
  const destinations=new Map(b.flatMap((d,i)=>d.visits.map(v=>[v.id,i+1] as const)));
  const changes:PreviewDay[]=[];
  for(let i=0;i<Math.max(a.length,b.length);i++){
    const old=a[i],next=b[i],day=i+1;
    if(!includeAll&&same(old,next))continue;
    const cityChanged=old?.city!==next?.city;
    const departures=new Map<string,string>();
    for(const {id} of old?.visits??[]){
      const to=destinations.get(id);
      if(to!==day)departures.set(id,to?(zh?'（移至第 '+to+' 天）':' (moved to day '+to+')'):(zh?'（已移除）':' (removed)'));
    }
    function lines(d:typeof old){
      if(!d)return zh?'无此日程':'No day planned';
      const stops=d.visits.map(v=>v.name+(d===old?departures.get(v.id)??'':''));
      return [cityChanged&&d.city,d.details,...stops,...d.timings,d.area].filter(Boolean).join('\n')||
        (zh?'未安排景点':'No stops planned');
    }
    const stamps=[...new Set([old?.date,next?.date])].filter(date=>date!==undefined);
    const title=(zh?'第 '+day+' 天':'Day '+day)+' · '+stamps.map(date=>cardDate(date,zh)).join(zh?' 改为 ':' to ');
    changes.push({day,title,before:lines(old),after:lines(next),cityChanged,departures});
  }
  return changes;
}

// A refusal is a reply, not a replacement proposal. Never leave a previous
// Apply button next to an offered alternative. Read-only answers can keep it.
export function proposalState(session:{proposal?:TripProposal;alternativeBase?:TripProposal['trip']},
  reply:{proposal?:TripProposal;rejected?:boolean}){
  // The suggested swap was checked against the last proposal, if any. Give
  // the next turn that exact public route without offering the old Apply.
  if(reply.rejected)return {proposal:undefined,alternativeBase:session.proposal?.trip??session.alternativeBase};
  return {proposal:reply.proposal??session.proposal,alternativeBase:undefined};
}

export function cardNotes(proposal:TripProposal,days:PreviewDay[],answer:string){
  return [...new Set(proposal.changes)].filter(note=>{
    if(answer.includes(note))return false;
    // A date shift is already shown in the heading, including both dates.
    if(days.length&&/^(?:Start|出发日期) · \d{4}-\d{2}-\d{2} → \d{4}-\d{2}-\d{2}$/.test(note))return false;
    // Route and timing rows are already presented side by side. Keep an
    // outing name or warning when the terse day summary does not cover it.
    const match=/^(?:Day (\d+)|第 (\d+) 天) · (.+)$/.exec(note);
    if(!match)return true;
    const day=days.find(d=>d.day===Number(match[1]??match[2]));
    if(!day)return true;
    return !note.includes(' → ')&&!formatNote(match[3]!).split(' / ').every(s=>day.after.includes(s));
  }).map(formatNote);
}

// Older proposals still contain the original minute counts in their change notes.
function formatNote(note:string){
  const change=note.replace(/(\d+) (min\b|分钟)/g,(_,value,unit)=>durationText(Number(value),unit==='分钟'))
    .replaceAll(' → ',/^[\u3400-\u9fff]/.test(note)?' 改为 ':' to ');
  return change.replace(/(^| · | \/ )(The Palace Museum’s central axis|Palace Museum|故宫博物院)(?= |$)/g,
    (_,separator,title)=>separator+sightTitle(title));
}

export async function previewDays(row:HubTrip,proposal:TripProposal,zh:boolean):Promise<PreviewDay[]>{
  const before=helperTrip(row),after=proposal.trip;
  const budget=before.plan.budget!==after.plan.budget;
  const hasOuting=Object.values(after.times).some(rows=>Object.keys(rows).some(k=>k.startsWith('extra:')));
  // A transfer repair can move a visit to another day. A simple removal
  // for a slower pace keeps the compact stop list and edited duration.
  const movedVisit=before.kind==='city'&&after.kind==='city'&&
    (before.plan.pace!==after.plan.pace||!same(before.needs,after.needs))&&
    before.days.some((d,i)=>d.stops.some(id=>after.days.some((other,j)=>i!==j&&other.stops.includes(id))));
  // Day-page suggestions share a ledger. A new outing can change what
  // appears on a date whose saved stop IDs did not change.
  const detailed=after.kind==='city'&&(hasOuting||movedVisit||after.needs.rain!==before.needs.rain||
    !same(before.needs.interests,after.needs.interests));
  const days=changeRows(before,after,zh,detailed);
  if(!budget&&!detailed&&same(before.times,after.times))return days;
  // Use the same local record as Apply, including private timing constraints.
  // The resulting display strings stay on this device.
  const change=changeRecord(row,row,proposal);
  const {schedulePreview}=await chunk(()=>import('./proposalSchedule'));
  return schedulePreview(change,days,budget,zh,detailed);
}
