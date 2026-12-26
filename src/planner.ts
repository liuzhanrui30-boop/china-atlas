import { cities, classicCities, cityIds, places, sources, type CityId, type Interest, type Place } from './catalog';
import {clearTravelDays, commonHours, needsOwnDay, outingFor, outingLunch, pairedDay, sideTrip, travelDate} from './outingPlan';
import { hotelStays,hotelFor,hotelKey,type StayKey } from './overnights';
import {coversMore,firstVisitCoverage,isNightSight,rank,signatures} from './signatures';
import {fitsDayTrip,outingStart,rideToStation} from './dayTripFit';
import { placesFor } from './sightNames';
import { ownBorder } from './catalogTypes';
import { daylightEnd, guideHours, minutes as clockMinutes } from './guideHours';
import { corridorHours, flightOnly, isShortRail, train, type Rail } from './rail';
import { fullyClosed } from './notices';
import { holidaysIn, holidayWarnings } from './holidays';
import { activityTime, shortDays, suitableStop, validAnswers, visitWindow, type TravelAnswers } from './travelPreferences';
import {tripRoute, type RouteTemplate} from './homeRoutes';
export {routeCategories, templates, tripRoute, type RouteTemplate} from './homeRoutes';
import {chinaDate,nextDate} from './dateText';
export {chinaDate,nextDate} from './dateText';
export { train, type Rail } from './rail';

export const interests: Interest[] = ['History', 'Food', 'Nature', 'Modern city'];
export const budgets = ['Value', 'Comfort', 'Premium'] as const;
export const paces = ['Relaxed', 'Balanced', 'Full'] as const;
export type Preferences = TravelAnswers & {
  people?: number;
  // Consecutive day counts in tripRoute order. A return to the first city has its own block.
  allocation?: number[];
  // A single outing on a two-city loop. Both nights are at the origin.
  dayTrip?: boolean;
  excluded?: string[];
  start: string;
  days: number;
  cities: CityId[];
  arrival: CityId;
  departure: CityId;
  budget: typeof budgets[number];
  pace: typeof paces[number];
  interests: Interest[];
};

export type CustomItem = { id: string; title: string; note?: string };
export type Day = { date: string; city: CityId; stops: string[]; kind: 'arrival' | 'explore' | 'rail' | 'departure'; rail?: Rail; custom?: CustomItem[];
  timing?: import('./dayTiming').Timing; editedStops?:boolean;
  agent?: { hour: number; note?: string; startTime?: string; original: string[] } };
export type Trip = {
  helper?:import('./savedSchedule').SavedSchedule;
  // Older saved plans get selectable ideas only. No migration on read.
  fillGaps?:boolean;
  firstVisit?:boolean;
  costs?: { children?:number; seniors?:number; intercity:number; tickets:number; other:number; lodging?:number; rooms?:number; fixed?:('lodging'|'intercity'|'tickets')[] };
  preferences: Preferences; days: Day[]; checked: string[]; stays?: Partial<Record<StayKey, string>>;
  mustSee?: string[]; visited?: string[];
};

export function formatDate(date: string, long = false, language: 'en' | 'zh' = 'en'): string {
  const time = new Date(date + 'T00:00:00Z');
  const locale = language === 'zh' ? 'zh-CN' : 'en-US';
  const formatted = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC', weekday: long && language === 'en' ? 'long' : undefined, month: language === 'zh' ? 'long' : 'short', day: 'numeric',
  }).format(time);
  return long && language === 'zh'
    ? formatted + '（' + new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' }).format(time) + '）'
    : formatted;
}

export function formatDayTitle(index: number, date: string, language: 'en' | 'zh'): string {
  return (language === 'zh' ? `第 ${index + 1} 天` : `Day ${index + 1}`) + ' · ' + formatDate(date, true, language);
}

export function validDate(date: string): boolean {
  const time = new Date(date + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(time.valueOf()) && time.toISOString().slice(0, 10) === date;
}

export function defaultPreferences(days = 7, selected: CityId[] = [...classicCities], start = nextDate(chinaDate(), 14)): Preferences {
  return { start, days, cities: [...selected], arrival: selected[0]!, departure: selected[selected.length - 1]!, budget: 'Comfort', pace: days === 10 ? 'Relaxed' : 'Balanced', interests: ['History', 'Food'] };
}

export function setCities(previous: Preferences, selected: CityId[]): Preferences {
  const arrival = selected.includes(previous.arrival) ? previous.arrival : selected[0]!;
  const possibleEnds = selected.filter(city => city !== arrival);
  const roundTrip = previous.cities.length > 1 && previous.arrival === previous.departure;
  const departure = roundTrip ? arrival : possibleEnds.includes(previous.departure) ? previous.departure : possibleEnds.at(-1) ?? arrival;
  return { ...previous, allocation:undefined, dayTrip:undefined, cities: selected, arrival, departure };
}

export function minimumDays(count: number, roundTrip = false): number {
  return count <= 1 ? 1 : count * 2 + (roundTrip ? 0 : 1);
}

export const maxCities = 6;
export const planDraftKey = 'guided-plans-v1';

export function minimumTripDays(pref: Preferences): number {
  const roundTrip = pref.arrival === pref.departure;
  const route = tripRoute(pref);
  if(route.length<=1)return 1;
  if(pref.dayTrip)return 3;
  if(validAllocation(pref))return route.reduce((n,_,i)=>n+bookedMinimum(route,i),0);
  const short=route.slice(1).filter((to,i)=>isShortRail(route[i]!,to)).length;
  if(short===route.length-1)return route.length===2?2:pref.cities.length+1;
  return minimumDays(pref.cities.length,roundTrip)-short;
}

export function preferencesError(pref: Preferences): string | undefined {
  if (!validAnswers(pref)) return 'Check your travel preferences.';
  if (pref.people!==undefined && (!Number.isInteger(pref.people) || pref.people<1 || pref.people>20)) return 'Choose between 1 and 20 travellers.';
  if (!validDate(pref.start)) return 'Enter a real date in YYYY-MM-DD format.';
  if (pref.start > '2100-12-01' || pref.start < '2000-01-01') return 'Pick a travel date between 2000 and 2100.';
  if (!pref.cities.length || new Set(pref.cities).size !== pref.cities.length || !pref.cities.every(city => cityIds.includes(city)) || !pref.cities.includes(pref.arrival) || !pref.cities.includes(pref.departure)) return 'Choose the cities where you arrive and depart.';
  if (pref.days < 1 || pref.days > 30 || !Number.isInteger(pref.days)) return 'Choose a trip of 1 to 30 days.';
  if (pref.cities.length > maxCities) return 'Choose up to 6 cities.';
  if(pref.dayTrip!==undefined && (typeof pref.dayTrip!=='boolean' || pref.dayTrip &&
    (pref.allocation!==undefined&&pref.allocation?.[1]!==1 || pref.cities.length!==2 || pref.arrival!==pref.departure ||
    !isShortRail(pref.arrival,tripRoute(pref)[1]!))))return 'Check your nights in each city.';
  const minimum = minimumTripDays(pref);
  if (pref.allocation!==undefined && !validAllocation(pref)) return 'Check your nights in each city.';
  if (pref.days < minimum) return 'Allow at least ' + minimum + ' days for these cities, or remove a city.';
}

const spending = {Value:[250,450],Comfort:[450,900],Premium:[900,null]} as const;

export function dailyBudget(budget: Preferences['budget'], days = 1, people = 1, extra = 0) {
  const [low,high] = spending[budget];
  const format = (price:number) => (price*days*people+extra).toLocaleString('en-US');
  return '¥'+format(low)+(high?'–'+format(high):'+');
}

export function seasonFits(place: Place, date: string) {
  // Use the winter planning window from the bundled Harbin guide, never predict opening dates.
  return place.id !== 'ice-snow-world' || ['12', '01', '02'].includes(date.slice(5, 7));
}
export function openOn(place: Place, date: string, closed = fullyClosed) {
  if (closed(place.id,date) || !seasonFits(place,date)) return false;
  if (place.closure !== new Date(date + 'T00:00:00Z').getUTCDay()) return true;
  return place.id==='gy-jiaxiu' && (date<'2026-09-02' ||
    holidaysIn(Number(date.slice(0,4))).some(h=>h.official && h.from<=date && date<=h.to));
}

function shortArrival(leg:Rail,pref:Preferences){
  const slow=shortDays(pref)||!!pref.childAges?.length;
  const prep=leg.sameDayReturn?10:slow?50:35;
  const minutes=Math.round(corridorHours(leg.from,leg.to)!*60);
  const start=pref.startTime?clockMinutes(pref.startTime):leg.sameDayReturn?outingStart(minutes,pref):420;
  const ride=leg.sameDayReturn?rideToStation(leg,pref,slow):35;
  return start+(slow?45+90:35+75)+prep+ride+minutes;
}

function dayCapacity(day: Day, pref: Preferences): number {
  if(day.rail && isShortRail(day.rail.from,day.rail.to)){
    const slow=shortDays(pref)||!!pref.childAges?.length;
    if(day.rail.sameDayReturn)return shortDays(pref)||pref.pace==='Relaxed'?180:290;
    const half=slow?135:pref.pace==='Relaxed'?180:240;
    if(day.kind!=='departure')return half;
    if(pref.arrival===pref.departure)return 0;
    // A same-day connection needs a station locker, two local rides and
    // the onward check-in buffer. Never assume a late flight when one is set.
    const end=pref.departureTime?clockMinutes(pref.departureTime):21*60+30;
    const onward=/station|rail|train|火车|高铁|站/i.test(pref.departurePoint??'')?125:225;
    return Math.max(0,Math.min(half,150,end-onward-shortArrival(day.rail,pref)-90));
  }
  if (day.rail) return day.rail.long || day.kind==='departure' || ownBorder(day.rail.from) || ownBorder(day.rail.to) ? 0 : 100;
  const full = pref.pace === 'Relaxed' ? 330 : pref.pace === 'Full' ? 485 : 425;
  const capacity = day.kind === 'explore' ? shortDays(pref) ? 240 : full : shortDays(pref) ? 90 : 110;
  return Math.min(capacity, visitWindow(day,pref));
}

function canAdd(place: Place, previous: Place[], day: Day, pref: Preferences): boolean {
  if(!day.rail&&day.kind==='explore'&&!(pref.days===1&&(pref.arrivalTime||pref.departureTime))&&
      pairedDay([...previous.map(p=>p.id),place.id],day.date,pref))return true;
  // Until a route is verified, never assume the usual 25-minute hop.
  if(previous.some(needsOwnDay)||needsOwnDay(place)&&(previous.length||place.outing?.stay&&pref.dayTrip||day.rail||day.kind!=='explore'||
    pref.days===1&&(pref.arrivalTime||pref.departureTime)))return false;
  const capacity = dayCapacity(day,pref);
  if(!day.rail&&(pref.startTime||day.date===pref.start&&pref.arrivalTime)){
    const start=activityTime(day,pref);
    const hours=guideHours(place,day.date);
    if(!start)return false;
    const begin=Math.max(clockMinutes(start)+previous.reduce((n,p)=>n+p.minutes+25,0),hours?.open??0);
    const meal=needsOwnDay(place)?outingLunch(begin,place.minutes,!!place.outing?.park):0;
    if(begin>(hours?.entry??1440)||begin+place.minutes+meal>Math.min(hours?.close??commonHours(place.id)?.close??1440,daylightEnd({place})??1440))return false;
  }
  if(day.rail&&isShortRail(day.rail.from,day.rail.to)){
    const hours=guideHours(place,day.date);
    const arrival=shortArrival(day.rail,pref);
    if(day.rail.sameDayReturn){
      if(place.minutes>capacity||previous.some(p=>p.minutes>=300||p.id==='army')||previous.length&&place.id==='army')return false;
      return fitsDayTrip(day.rail,day.date,arrival,[...previous,place],pref);
    }
    const ready=arrival+(day.kind==='departure'?15:shortDays(pref)?70:60);
    const meal=day.kind==='departure'||arrival>=780?0:shortDays(pref)||pref.pace==='Relaxed'?65:pref.pace==='Full'?40:50;
    const begin=Math.max((meal?Math.max(ready,690):ready)+meal+35,hours?.open??0);
    const end=begin+place.minutes;
    if(!capacity||begin>(hours?.entry??1440)||end>Math.min(hours?.close??1440,daylightEnd({place})??1440))return false;
  }else if(day.rail&&capacity){
    // Mirror the rail morning and hotel check-in with the day page's
    // transfer allowances. The timeline checks the actual local rides.
    const slow=shortDays(pref)||!!pref.childAges?.length;
    const start=pref.startTime?clockMinutes(pref.startTime):pref.pace==='Full'?480:540;
    const travel=(corridorHours(day.rail.from,day.rail.to)??8)*60;
    const ready=Math.min(start-45,450)+(slow?45+50+35+90:35+35+35+75)+travel+30+(slow?40:30);
    const hours=guideHours(place,day.date);
    if(ready>(hours?.entry??1440)||ready+30>(hours?.close??daylightEnd({place})??1440))return false;
  }
  if(['cs-xiejiaping','sy-bay'].includes(place.id)&&day.kind==='departure')return false;
  if(place.id==='yj-market'&&(day.kind==='arrival'||day.rail))return false;
  if(!previous.length&&place.id==='army'&&day.kind==='explore'&&!day.rail&&
    !(pref.days===1&&(pref.arrivalTime||pref.departureTime)))return capacity>=place.minutes;
  // Sailing is also the transfer to Yangshuo. Its elapsed time is not
  // six hours of walking for a family.
  if(!previous.length&&place.id==='li-river'&&day.kind==='explore'&&
    (!pref.startTime||pref.startTime<'10:00')&&visitWindow(day,pref)>=place.minutes)return true;
  if(!previous.length&&!day.rail&&day.kind!=='explore'&&!shortDays(pref)&&Number.isFinite(rank(day.city,place.id))&&
    place.minutes<=(day.kind==='departure'?200:place.id==='m-plus'||place.id==='yellow-dragon-cave'?160:150)&&place.minutes<=visitWindow(day,pref)&&!pref.arrivalTime&&!pref.departureTime)return true;
  // A full-day excursion may take the whole of a free day, whatever the pace.
  if (!previous.length) return capacity >= 330 && place.minutes <= visitWindow(day,pref) || place.minutes <= capacity;
  // Only the timeline can tell whether lunch, the local ride and Huaqing
  // Palace fit after the pits. Don't pre-fill the afternoon at a late start.
  if (place.id==='army' || previous.some(item=>item.id==='army')) return false;
  if (place.minutes >= 330 || previous.some(item => item.minutes >= 330 || item.zone !== place.zone)) return false;
  const duration = previous.reduce((total, item) => total + item.minutes + 25, place.minutes);
  return duration <= capacity && duration + 60 <= visitWindow(day,pref);
}

// A genuinely empty sightseeing day distinguishes a preference from a
// shortage of nights. Use the same capacity and exceptions as the planner.
export function visitLimit(place:Place,p:Preferences) {
  if(!suitableStop(place,p))return p.mobility;
  if(isNightSight(place.id)||(!shortDays(p)&&!p.startTime))return;
  const day:Day={city:place.city,date:p.start,kind:'explore',stops:[]};
  const free={...p,arrivalTime:undefined,departureTime:undefined,startTime:undefined};
  if(shortDays(p)&&!canAdd(place,[],day,free)&&
    canAdd(place,[],day,{...free,mobility:undefined,childAges:undefined,seniors:undefined})){
    return p.mobility??(p.childAges?.some(age=>age!==null&&age<7)?'children':'seniors');
  }
  if(p.startTime&&canAdd(place,[],day,free)){
    // A different date can have longer opening hours. Keep the ordinary
    // review if any day in the repair window could work at this start time.
    const timed={...free,startTime:p.startTime};
    for(let i=0;i<Math.min(30,p.days+7);i++){
      if(canAdd(place,[],{...day,date:nextDate(p.start,i)},timed))return;
    }
    return 'start';
  }
}

// Keep a deliberate removal in the existing skip list so edits, copies,
// sharing and a later rebuild all respect it. An undo restores the old trip.
export function skipRemovedStop(trip:Trip,id:string):Trip {
  if(trip.days.some(d=>d.stops.includes(id)))return trip;
  const p=trip.preferences;
  return {...trip,preferences:{...p,excluded:[...new Set([...p.excluded??[],id])]},
    mustSee:trip.mustSee?.filter(s=>s!==id),visited:trip.visited?.filter(s=>s!==id),
    checked:trip.checked.filter(key=>key!=='book-'+id)};
}

export function swapStop(trip:Trip,index:number,id:string,replacement?:string):Trip {
  if(!trip.days[index]?.stops.includes(id)||id===replacement)return trip;
  const days=trip.days.map((d,i)=>i===index?{...d,
    stops:d.stops.flatMap(stop=>stop!==id?[stop]:replacement?[replacement]:[])}:d);
  return skipRemovedStop({...trip,days,
    checked:replacement?trip.checked.filter(key=>key!=='book-'+replacement):trip.checked},id);
}

export function moveStop(trip: Trip, dayIndex: number, stopId: string, offset: -1 | 1): Trip {
  const day = trip.days[dayIndex];
  if (!day) return trip;
  const index = day.stops.indexOf(stopId);
  if (index < 0 || !day.stops[index + offset]) return trip;
  const stops = [...day.stops];
  [stops[index], stops[index + offset]] = [stops[index + offset]!, stops[index]!];
  return { ...trip, days: trip.days.map((item, position) => position === dayIndex ? { ...item, stops } : item) };
}

function stopLimit(day: Day, pace: Preferences['pace']) {
  if(day.rail?.sameDayReturn&&pace!=='Relaxed')return 2;
  return day.kind === 'explore' ? (pace === 'Full' ? 3 : 2) : 1;
}

function minimumBlock(route:CityId[],index:number):number{
  if(route.length===1)return 1;
  const loop=route[0]===route.at(-1);
  if(loop&&(index===0||index===route.length-1))return 1;
  if(index<route.length-1&&isShortRail(route[index]!,route[index+1]!))return 1;
  if(index>0&&isShortRail(route[index-1]!,route[index]!)&&(index<route.length-1||route.length===2))return 1;
  return 2;
}
// A two-day hop has one overnight in total. Longer open routes still
// reserve the last night for the departure city.
function bookedMinimum(route:CityId[],i:number):number{
  return i===route.length-1&&route[0]!==route[i]&&!(route.length===2&&isShortRail(route[0]!,route[1]!))?2:1;
}
export function validAllocation(pref:Preferences):boolean{
  const route=tripRoute(pref),days=pref.allocation;
  return Array.isArray(days)&&days.length===route.length&&days.every((count,i)=>Number.isInteger(count)
    &&count>=bookedMinimum(route,i))&&days.reduce((a,b)=>a+b,0)===pref.days;
}
// Day counts follow the cities visited. Overnight stays intentionally
// collapse the middle block of an outing into its home base.
export function cityBlocks(days:Day[]){
  const counts:number[]=[];
  for(const [index,day] of days.entries()){
    if(!index||days[index-1]!.city!==day.city)counts.push(1);
    else counts[counts.length-1]!++;
  }
  return counts;
}

// The original split is also used to read pre-1.0 shared links, which
// stored stops by day without necessarily storing the city boundaries.
export function initialSplit(pref:Preferences,legacy=false):number[]{
  if(validAllocation(pref))return [...pref.allocation!];
  const order=tripRoute(pref);
  const roundTrip=order.length>1&&pref.arrival===pref.departure;
  if(pref.dayTrip)return [pref.days-2,1,1];
  const counts:number[]=order.map((_,i)=>order.length===1||roundTrip&&(i===0||i===order.length-1)?1:2);
  if(!legacy){
    // Keep the familiar split where it fits. Shorten only the stops
    // served by short hops, protecting a night before the flight.
    let over=counts.reduce((a,b)=>a+b,0)-pref.days;
    for(let i=0;i<order.length&&over>0;i++){
      if(counts[i]!>minimumBlock(order,i)){counts[i]=counts[i]!-1;over--}
    }
  }
  const sorted=order.map((_,index)=>index).filter(index=>!roundTrip||index!==order.length-1)
    .sort((a,b)=>cityIds.indexOf(order[a]!)-cityIds.indexOf(order[b]!));
  const extra=pref.days-counts.reduce((a,b)=>a+b,0);
  const distribution=sorted.length===3?[sorted[0]!,sorted[2]!,sorted[0]!,sorted[1]!,sorted[2]!]:sorted;
  for(let i=0;i<extra;i++){
    const index=distribution[i%distribution.length]!;
    counts[index]=counts[index]!+1;
  }
  return counts;
}
export function adjustStay(pref:Preferences,index:number,offset:1|-1,pins:string[]=[],catalog=places):Preferences|undefined{
  if(preferencesError(pref))return;
  if(pref.dayTrip)return index===0&&pref.days+offset>=3&&pref.days+offset<=30?withDuration(pref,pref.days+offset):undefined;
  const allocation=splitDays(pref,catalog,openOn,pins);
  if(allocation[index]===undefined)return;
  allocation[index]+=offset;
  const next={...pref,days:pref.days+offset,allocation};
  return preferencesError(next)?undefined:next;
}
// Changing total length keeps deliberate city choices where possible. Grow the last city
// first if it has no full day. Give a loop a buffer before the flight home.
export function withDuration(pref:Preferences,days:number):Preferences{
  if(pref.dayTrip){
    if(days<3)return {...pref,days,dayTrip:undefined,allocation:undefined};
    // Keep one day for the outing and at least one day on either side.
    const before=Math.min(days-2,pref.allocation?.[0]??days-2);
    return {...pref,days,allocation:pref.allocation?[before,1,days-before-1]:undefined};
  }
  if(!validAllocation(pref)||days<minimumTripDays(pref)||days>30||!Number.isInteger(days))return {...pref,days,allocation:undefined};
  const allocation=[...pref.allocation!],route=tripRoute(pref),last=route.length-1;
  for(let i=pref.days;i<days;i++){
    const index=allocation[last]!<(route[0]===route[last]?2:3)?last:allocation.indexOf(Math.min(...allocation));
    allocation[index]=allocation[index]!+1;
  }
  for(let i=pref.days;i>days;i--){
    const slack=allocation.map((n,index)=>n-bookedMinimum(route,index));
    const index=slack.indexOf(Math.max(...slack));
    allocation[index]=allocation[index]!-1;
  }
  return {...pref,days,allocation};
}

function makeDays(pref:Preferences,base:number[]){
  const order = tripRoute(pref);

  const days: Day[] = [];
  for (const [index, city] of order.entries()) {
    const previous = order[index - 1];
    const length = base[index]!;
    for (let offset = 0; offset < length; offset++) {
      const first = offset === 0;
      const last = index === order.length - 1 && offset === length - 1;
      days.push({
        date: nextDate(pref.start, days.length), city, stops: [],
        kind: pref.days===1?'explore':last?'departure':!days.length?'arrival':
          first&&!(pref.dayTrip&&index===2)?'rail':'explore',
        rail: first && previous && !(pref.dayTrip&&index===2)
          ? {...train(previous,city),...(pref.dayTrip?{sameDayReturn:true}:{})} : undefined,
      });
    }
  }
  return days;
}

export function signatureIds(pref:Preferences,pins:readonly string[]=[]){
  const wall=pins.includes('badaling')&&!pins.includes('great-wall')?'badaling':'great-wall';
  return pref.cities.flatMap(city=>city==='beijing'?[signatures[city][0]!,wall]:[signatures[city][0]!])
    .filter(id=>id&&!pref.excluded?.includes(id));
}

function splitDays(pref:Preferences,catalog=places,isOpen=openOn,pins:readonly string[]=[]){
  const route=tripRoute(pref);
  let best=initialSplit(pref);
  if(validAllocation(pref)||route.length===1)return best;
  const targets=signatureIds(pref,pins);
  const minutes=new Map(catalog.map(p=>[p.id,p.minutes]));
  // Test the actual appointments, including weekday closures, short
  // mornings and evening-only sights. Preserve every placed must-see.
  const evaluate=(counts:number[])=>{
    const days=fillDays(pref,makeDays(pref,counts),catalog,new Set(pins),[],[],isOpen).days;
    const ids=new Set(days.flatMap(d=>d.stops));
    const score=targets.reduce((n,id)=>n+(ids.has(id)?id==='great-wall'?1:2:0),0);
    // A night is spare only when the city has a free day with at most
    // a half-day visit. Don't take a full excursion away to win a rank.
    const spare=days.filter(d=>d.kind==='explore'&&d.stops.reduce((n,id)=>n+(minutes.get(id)??0),0)<=135).map(d=>d.city);
    return {score,spare,placed:pins.filter(id=>ids.has(id)),complete:targets.every(id=>ids.has(id)),
      coverage:firstVisitCoverage(pref.cities,ids,minutes)};
  };
  let current=evaluate(best);
  if(pref.dayTrip){
    // Keep the same hotel and the same arrival and departure days.
    // If the usual penultimate day is closed, try earlier full days.
    for(let i=pref.days-3;i>=1&&(!current.complete||current.placed.length<pins.length);i--){
      const candidate=[i,1,pref.days-i-1],next=evaluate(candidate);
      if(current.placed.every(id=>next.placed.includes(id))&&
          (next.placed.length>current.placed.length||next.score>current.score)){
        current=next;best=candidate;
      }
    }
    return best;
  }
  // Each accepted move strictly improves coverage. A transfer to another
  // city also shifts the dates of the blocks in between.
  for(;;){
    const before=best,baseline=current;
    for(let from=0;from<route.length;from++){
      if(before[from]!<=minimumBlock(route,from)||baseline.complete&&!baseline.spare.includes(route[from]!))continue;
      for(let to=0;to<route.length;to++){
        if(from===to||route.length===2&&to===0&&before[1]===2)continue;
        const counts=before.map((n,i)=>n+Number(i===to)-Number(i===from));
        const next=evaluate(counts);
        const improved=next.score>current.score||current.complete&&next.complete&&
          next.spare.length<baseline.spare.length&&coversMore(next.coverage,current.coverage);
        if(improved&&current.placed.every(id=>next.placed.includes(id))){
          best=counts;current=next;
        }
      }
    }
    if(before===best)return best;
  }
}

// Use the same allocated city dates in the must-see picker and the planner.
export function itineraryDays(pref:Preferences,catalog=places,pins:readonly string[]=[]){
  return makeDays(pref,splitDays(pref,catalog,openOn,pins));
}

export function buildTrip(pref: Preferences, catalog = places, priority?: string | readonly string[], reservedDays: number[] = [], reservedIds: string[] = [], isOpen = openOn): Trip {
  const error = preferencesError(pref);
  if (error) throw new Error(error);
  const requested = new Set(typeof priority === 'string' ? [priority] : priority);
  const counts=splitDays(pref,catalog,isOpen,[...requested]);
  return fillDays(pref,makeDays(pref,counts),catalog,requested,reservedDays,reservedIds,isOpen);
}

function fillDays(pref:Preferences,days:Day[],catalog:Place[],requested:Set<string>,reservedDays:number[],reservedIds:string[],isOpen:typeof openOn):Trip{
  const used = new Set<string>();
  // With Dali in the route, its own guide covers the two sights also listed under Lijiang.
  const badaling=requested.has('badaling')&&!requested.has('great-wall');
  const allowed = placesFor(!pref.cities.includes('dali'), catalog).filter(place => !(badaling&&place.id==='great-wall')&&!pref.excluded?.includes(place.id) && !reservedIds.includes(place.id) && suitableStop(place,pref));
  const held=new Set(reservedDays);
  // Group requested stays before filling free time. A refused stay remains
  // a missing must-see for the normal night move / add-days review.
  const away=allowed.filter(p=>p.outing?.stay&&requested.has(p.id));
  for(const area of new Set(away.map(p=>p.outing!.stay))){
    const group=away.filter(p=>p.outing!.stay===area);
    const orders=group.length===2?[group,[...group].reverse()]:[group];
    for(const order of orders){
      // Keep the old interior placement when it fits. A short train can
      // also connect to an arrival or departure if the full itinerary fits.
      const window=(edges:boolean)=>days.findIndex((_,start)=>start+order.length+2<=days.length&&
        days.slice(start,start+order.length+2).every((day,i)=>day.city===order[0]!.city&&
          !day.rail&&!held.has(start+i)&&(i===0||i>order.length?
            day.kind==='explore'||edges&&travelDate(day,order[0]!,i===0,pref):
            day.kind==='explore'&&isOpen(order[i-1]!,day.date)&&canAdd(order[i-1]!,[],day,pref))));
      const inside=window(false),first=inside>=0?inside:window(true);
      if(first<0)continue;
      order.forEach((p,i)=>{days[first+i+1]!.stops.push(p.id);used.add(p.id)});
      for(let i=first;i<=first+order.length+1;i++)held.add(i);
      break;
    }
  }
  const automatic = days.filter((_, index) => !held.has(index));
  const eveningSlot=(day:Day)=>!day.stops.some(id=>needsOwnDay(outingFor(id)))&&!(day.rail&&day.stops.includes('army'))&&!day.rail?.sameDayReturn&&day.kind!=='departure'&&!day.rail?.long&&!day.stops.some(isNightSight)&&
    !(pref.days===1&&pref.departureTime)&&!(day.date===pref.start&&pref.arrivalTime&&pref.arrivalTime>'17:00')&&
    !(pref.startTime&&pref.startTime>'18:00');
  const pinned = allowed.filter(place => !place.outing?.stay&&requested.has(place.id)&&!isNightSight(place.id)).map(place => ({
    place, options: automatic.filter(day => day.city === place.city && isOpen(place, day.date)
      && canAdd(place, [], day, pref)),
  })).sort((first, second) => first.options.length - second.options.length || second.place.minutes - first.place.minutes);
  const byId = new Map(catalog.map(place => [place.id, place]));
  for (const { place, options } of pinned) {
    const day = options.sort((first, second) => first.stops.length - second.stops.length ||
      dayCapacity(first, pref) - dayCapacity(second, pref))
      .find(item => item.stops.length < stopLimit(item, pref.pace) &&
        canAdd(place, item.stops.map(id => byId.get(id)!), item, pref));
    if (day) { day.stops.push(place.id); used.add(place.id); }
  }
  // Reserve daylight for the sights that need it. Use a short arrival or
  // departure window for a nearby landmark when that frees a whole day.
  const orderOf=(place:Place)=>rank(place.city,place.id);
  const preferred=allowed.filter(p=>!isNightSight(p.id)&&Number.isFinite(orderOf(p))).sort((a,b)=>orderOf(a)-orderOf(b));
  const localDay=(day:Day,p:Place)=>{
    if(day.city!=='guilin'||!days.some(d=>d.stops.includes('li-river')))return true;
    const sailing=days.find(d=>d.stops.includes('li-river'))!;
    return (day.date<sailing.date)===['elephant-hill','reed-flute'].includes(p.id);
  };
  const fits=(day:Day,place:Place)=>day.city===place.city&&!used.has(place.id)&&localDay(day,place)&&
    isOpen(place,day.date)&&day.stops.length<stopLimit(day,pref.pace)&&
    canAdd(place,day.stops.map(id=>byId.get(id)!),day,pref);
  // Try the pair together before committing a whole return day to one
  // outlying sight. Preserve pins and fall back to a single visit when
  // no pair can meet both admissions and the last return.
  const outing=automatic.find(d=>d.rail?.sameDayReturn);
  if(outing&&!outing.stops.length&&pref.pace!=='Relaxed'&&!shortDays(pref)){
    const choices=allowed.filter(p=>!isNightSight(p.id)&&fits(outing,p))
      .sort((a,b)=>orderOf(a)-orderOf(b)||Number(pref.interests.includes(b.interest))-Number(pref.interests.includes(a.interest)));
    for(const first of choices){
      const second=choices.find(p=>p!==first&&canAdd(p,[first],outing,pref));
      if(!second)continue;
      outing.stops.push(first.id,second.id);
      used.add(first.id);used.add(second.id);
      break;
    }
  }
  for(const place of preferred){
    const eligible=automatic.filter(day=>fits(day,place));
    // Keep longer visits off transfer days whenever a full day is available.
    const full=eligible.filter(d=>d.kind==='explore'&&!d.stops.length).length;
    const long=preferred.filter(p=>p.city===place.city&&p.minutes>150&&!used.has(p.id)).length;
    const needsFullDay=place.minutes>110&&(full>long||place.minutes>150&&full===long&&full>0);
    // Prefer a short local visit after a train when a longer visit has
    // another window. Use the whole half-day if it is the only one.
    const room=(d:Day)=>d.rail&&isShortRail(d.rail.from,d.rail.to)?place.minutes<=100?100:610:d.kind!=='explore'&&(needsFullDay||place.id==='yc-rock'||place.id==='yc-tombs')?600:dayCapacity(d,pref);
    const pick=eligible.sort((a,b)=>room(a)-room(b)||a.stops.length-b.stops.length)[0];
    if(pick){pick.stops.push(place.id);used.add(place.id)}
    // On a Monday departure, give the museum the open Qujiang window.
    // Move the pagoda only if it still fits in full on another day.
    else if(place.id==='shaanxi-museum'&&!used.has(place.id)&&!requested.has('pagoda')){
      const pagoda=byId.get('pagoda');
      const slot=automatic.find(d=>d.stops.length===1&&d.stops[0]==='pagoda'&&
        isOpen(place,d.date)&&canAdd(place,[],d,pref));
      const alternate=pagoda&&automatic.find(d=>d.city===place.city&&!d.stops.length&&
        isOpen(pagoda,d.date)&&canAdd(pagoda,[],d,pref));
      if(slot&&alternate){slot.stops=[place.id];alternate.stops.push('pagoda');used.add(place.id)}
    }
  }
  // Travel west to east once. Keep the island visit on the hotel-change
  // day so a final beach morning starts beside the beach.
  const coast=['sy-nanshan','sy-wuzhizhou','sy-yalong'];
  const coastDays=automatic.filter(d=>d.kind==='explore'&&d.stops.length===1&&coast.includes(d.stops[0]!));
  const inOrder=coastDays.flatMap(d=>d.stops).sort((a,b)=>coast.indexOf(a)-coast.indexOf(b));
  if(coastDays.every((d,i)=>isOpen(byId.get(inOrder[i]!)!,d.date))){
    coastDays.forEach((d,i)=>d.stops=[inOrder[i]!]);
  }
  const fill = (day: Day) => {
    const maxStops = stopLimit(day, pref.pace);
    const candidates = allowed.filter(place => !place.outing&&!isNightSight(place.id)&&fits(day,place)&&
      // Keep the palace available for the Lintong afternoon. The timeline
      // will check the actual transfer, meal, hours and return journey.
      !(place.id==='huaqing'&&used.has('army')&&!requested.has(place.id)&&(!pref.startTime||pref.startTime<='09:00'))&&
      !(place.id==='hs-xidi'&&day.stops.includes('hs-hongcun'))&&
      !(place.id==='mo-coloane'&&day.kind==='departure')&&
      !(place.id==='west-street'&&day.kind==='departure'&&used.has('yulong-river')));
    const score = (place: Place) => (pref.interests.includes(place.interest) ? 4 : 0)
      + (pref.budget === 'Value' && place.free ? 4 : 0);
    candidates.sort((a, b) => orderOf(a)-orderOf(b)||score(b)-score(a));
    const selected = day.stops.map(id => byId.get(id)!);
    for (const place of candidates) {
      if (selected.length >= maxStops) break;
      if (!canAdd(place, selected, day, pref)) continue;
      selected.push(place);
      used.add(place.id);
    }
    day.stops = selected.map(place => place.id);
  };
  automatic.filter(day => day.kind === 'explore').forEach(fill);
  automatic.filter(day => day.kind !== 'explore').forEach(fill);
  // The 210 minutes cover the pits alone. Keep the Lintong transfers
  // and possible Huaqing visit in the evening allocation as well.
  const longOuting=(id:string,minutes:number)=>id==='army'||byId.get(id)!.minutes>=minutes;
  const nights=allowed.filter(p=>isNightSight(p.id)).sort((a,b)=>
    Number(requested.has(b.id))-Number(requested.has(a.id))||orderOf(a)-orderOf(b));
  for(const place of nights){
    if(used.has(place.id))continue;
    const options=automatic.filter(d=>d.city===place.city&&eveningSlot(d)&&isOpen(place,d.date)&&
      !d.stops.some(id=>id==='gy-xijiang'||id==='tp-jiufen'||requested.has(id)&&longOuting(id,330)));
    const weight=(d:Day)=>Number(d.stops.some(id=>byId.get(id)!.zone===place.zone))*4
      -Number(d.stops.some(id=>id==='hs-hongcun'||id==='hs-xidi'||id==='yc-tombs'||id==='yc-rock'))*6
      -Number(d.stops.some(id=>longOuting(id,300)))*2-Number(!!d.rail);
    const pick=options.filter(d=>d.kind!=='explore'||d.stops.length||pref.days===1)
      .sort((a,b)=>weight(b)-weight(a))[0];
    if(pick){pick.stops.push(place.id);used.add(place.id)}
  }
  for (const day of days) {
    const startTime = activityTime(day,pref);
    if (startTime) day.agent = {hour: Number(pref.startTime?.slice(0,2) ?? 9), startTime, original: [...day.stops]};
  }
  const costs = pref.childAges?.length || pref.seniors
    ? {children:pref.childAges?.length ?? 0,seniors:pref.seniors ?? 0,intercity:0,tickets:0,other:0} : undefined;
  return { preferences: pref, days, checked: [], fillGaps:true, firstVisit:true, ...(costs ? {costs} : {}), ...(requested.size ? { mustSee: [...requested] } : {}) };
}

// First try a single overnight move without changing the dates or city order.
// Only offer a change when it resolves every pin, including closures on shifted days.
export function resolvePins(pref:Preferences,pins:string[],catalog:Place[]):{
  missing:string[];suggestion?:number;move?:{from:CityId;to:CityId;plan:Preferences};
}{
  if(!pins.length||preferencesError(pref))return {missing:[]};
  function unresolved(form:Preferences){
    const placed=new Set(buildTrip(form,catalog,pins).days.flatMap(day=>day.stops));
    return pins.filter(id=>!placed.has(id));
  }
  const missing=unresolved(pref);
  if(!missing.length)return {missing};
  const route=tripRoute(pref),original=splitDays(pref,catalog,openOn,pins);
  const need=new Set(catalog.filter(p=>missing.includes(p.id)).map(p=>p.city));
  const order=route.map((_,i)=>i).sort((a,b)=>Number(need.has(route[b]!))-Number(need.has(route[a]!)));
  for(const to of order)for(let from=0;from<route.length;from++){
    if(pref.dayTrip||route[to]===route[from]||original[from]!<=minimumBlock(route,from))continue;
    // Do not trade away the night protecting a departure on a loop.
    if(from===route.length-1&&pref.arrival===pref.departure&&original[from]===2)continue;
    const allocation=original.map((n,i)=>n+Number(i===to)-Number(i===from));
    const plan={...pref,allocation};
    if(validAllocation(plan)&&!unresolved(plan).length)return {missing,move:{from:route[from]!,to:route[to]!,plan}};
  }
  for(let days=pref.days+1;days<=Math.min(30,pref.days+7);days++){
    if(!unresolved(withDuration(pref,days)).length)return {missing,suggestion:days};
  }
  return {missing};
}

function fitsDay(trip:Trip,day:Day,place:Place,previous:Place[]){
  if(previous.some(needsOwnDay)||needsOwnDay(place)&&previous.length)return canAdd(place,previous,day,trip.preferences);
  if(trip.firstVisit&&isNightSight(place.id))return !(day.rail&&previous.some(p=>p.id==='army'))&&!day.rail?.sameDayReturn&&!(trip.preferences.days===1&&trip.preferences.departureTime)&&day.kind!=='departure'&&!day.rail?.long&&
    !previous.some(p=>isNightSight(p.id))&&!(day.date===trip.preferences.start&&trip.preferences.arrivalTime&&trip.preferences.arrivalTime>'17:00');
  const daytime=trip.firstVisit?previous.filter(p=>!isNightSight(p.id)):previous;
  return daytime.length<stopLimit(day,trip.preferences.pace)&&canAdd(place,daytime,day,trip.preferences);
}

export function availableStopsForDay(trip: Trip, dayIndex: number, catalog = places, shortRoutes?:ReadonlySet<string>) {
  const day = trip.days[dayIndex];
  if (!day) return [];
  const used = new Set(trip.days.flatMap(item => item.stops));
  const selected = catalog.filter(place => day.stops.includes(place.id));
  return catalog.filter(place => place.city === day.city && !used.has(place.id) && !trip.preferences.excluded?.includes(place.id) &&
    (suitableStop(place,trip.preferences)||trip.preferences.mobility==='limited'&&shortRoutes?.has(place.id)))
    .filter(place => !fullyClosed(place.id,day.date))
    .map(place => ({ ...place, closed: !openOn(place, day.date),
      fits: clearTravelDays(trip,dayIndex,place)&&fitsDay(trip,day,place,selected) }));
}

function updateDay(trip: Trip, dayIndex: number, day: Day): Trip {
  return { ...trip, days: trip.days.map((item, index) => index === dayIndex ? day : item) };
}

export function addStopToDay(trip: Trip, dayIndex: number, stopId: string, catalog = places, shortRoutes?:ReadonlySet<string>): Trip {
  const day = trip.days[dayIndex];
  if (!day || !availableStopsForDay(trip, dayIndex, catalog,shortRoutes).some(place => place.id === stopId && !place.closed && place.fits)) return trip;
  return updateDay(trip, dayIndex, { ...day, stops: [...day.stops, stopId] });
}

export function addCustomItemToDay(trip: Trip, dayIndex: number, title: string, note?: string): Trip {
  const day = trip.days[dayIndex];
  if (!day || !title.trim()) return trip;
  const id = 'note-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  return updateDay(trip, dayIndex, { ...day, custom: [...day.custom ?? [], { id, title: title.trim(), note: note?.trim() || undefined }] });
}

export function removeCustomItemFromDay(trip: Trip, dayIndex: number, customId: string): Trip {
  const day = trip.days[dayIndex];
  if (!day?.custom?.some(item => item.id === customId)) return trip;
  return updateDay(trip, dayIndex, { ...day, custom: day.custom.filter(item => item.id !== customId) });
}

export function replacements(trip: Trip, dayIndex: number, stopId: string, catalog = places): Place[] {
  const day = trip.days[dayIndex];
  if (!day || !day.stops.includes(stopId)) return [];
  const used = new Set(trip.days.flatMap(item => item.stops));
  const remaining = day.stops.filter(id => id !== stopId).flatMap(id => catalog.filter(place => place.id === id));
  return catalog.filter(place => place.city === day.city && !used.has(place.id) && !trip.preferences.excluded?.includes(place.id) && suitableStop(place,trip.preferences) &&
    !sideTrip(trip.days,dayIndex)&&clearTravelDays(trip,dayIndex,place)&&openOn(place, day.date) && fitsDay(trip,day,place,remaining));
}

// Hong Kong, Macao and Taiwan each run their own border.
const separateEntry: { city: CityId; label: string; detail: string; url: string }[] = [
  { city: 'hongkong', label: 'Hong Kong entry rules', url: sources.hongKongEntry,
    detail: 'Verify Hong Kong entry separately. If you return to mainland China, check the requirements for that crossing too.' },
  { city: 'macao', label: 'Macao entry rules', url: sources.macaoEntry,
    detail: 'Verify Macao entry separately. If you return to mainland China, check the requirements for that crossing too.' },
  { city: 'taipei', label: 'Taiwan entry rules', url: sources.taiwanEntry,
    detail: 'Verify Taiwan entry separately. A mainland visa or visa exemption is not valid there.' },
];
export type TaskStage = '30d' | '7d' | 'before_flight' | 'arrival';
export type Task = { id: string; label: string; detail: string; url?: string; link?: string; stage?: TaskStage; target?:string; forDate?:string };
export const essentialTasks: Task[] = [
  { id: 'entry', stage: '30d', label: 'Check your entry requirements', detail: 'Use your passport nationality, purpose of travel, dates and route to look up current requirements. Check the official arrival-card guidance before departure.', url: sources.entry, link: 'National Immigration Administration' },
  { id: 'data', stage: '7d', label: 'Set up mobile data', detail: 'Ask your carrier about roaming or check that your unlocked phone supports your chosen eSIM. Save your itinerary and the Chinese address of your first hotel before leaving.', url: sources.essential, link: 'Official visitor guide' },
  { id: 'alipay', stage: '7d', label: 'Set up Alipay or WeChat Pay', detail: 'Install your preferred app, verify your account if prompted and check eligibility for linking your international card. Carry some RMB or another payment option in case a payment fails.', url: sources.essential, link: 'Official payment instructions' },
  { id: 'passport', stage: 'before_flight', label: 'Keep your original passport handy', detail: 'Use the same passport details on bookings and carry the original to rail stations, hotels and reserved attractions.' },
];

export function tripTasks(trip: Trip, catalog = places, language: 'en' | 'zh' = 'en'): Task[] {
  const arrival = cities[trip.preferences.arrival];
  const ticketed = new Set<string>();
  const selected = trip.preferences.cities;
  const outsideMainland = selected.every(ownBorder);
  const month = nextDate(trip.preferences.start,-30);
  const entryTasks: Task[] = [
    ...separateEntry.filter(({ city }) => selected.includes(city)).map(({ city, label, detail, url }): Task =>
      ({ stage: '30d', id: 'entry-' + city, target: month, label, detail, url })),
    ...selected.includes('lhasa') ? [{ stage: '30d' as const, id: 'permit-tibet', target: nextDate(trip.preferences.start,-45), label: 'Arrange your Tibet permit',
      detail: 'Foreign visitors need a Tibet travel permit and a tour with a licensed agency. Send passport and visa copies 20 to 30 days ahead, and ask whether the region is open on your dates.' }] : [],
  ];
  const holidays = outsideMainland ? [] : holidayWarnings(trip.preferences.start, trip.days.at(-1)!.date, language === 'zh').filter(item => item.peak).slice(0, 1)
    .map((item): Task => ({ stage: '30d', id: 'holiday-' + item.id, target: nextDate(trip.preferences.start,-45),
      label: 'Plan around a busy holiday', detail: item.title + ' · ' + item.detail }));
  return [
    ...entryTasks,
    ...holidays,
    ...essentialTasks.filter(task => !outsideMainland || task.id === 'passport' || task.id === 'data')
      .map(task=>({...task,target:nextDate(trip.preferences.start,task.stage==='30d'?-30:task.stage==='7d'?-7:-1)})),
    ...hotelStays(trip).filter(stay=>stay.nights>0).map((stay):Task=>{
      const {city,first,checkIn,checkOut}=stay;
      const hotel=hotelFor(trip,stay);
      return {
        stage:'30d',id:'hotel-'+hotelKey(trip,first)+(sideTrip(trip.days,first)?.stage==='back'?'-'+checkIn:''),
        label:'Book a hotel in '+(stay.away?stay.area:cities[city].name),
        detail:checkIn+' → '+checkOut+' · '+(hotel?.area??cities[city].name)+'. Confirm your dates, check-in instructions and cancellation terms with the property.',
        url:hotel?.url||undefined,link:hotel?.url?'View hotel example':undefined,target:nextDate(checkIn,-30),forDate:checkIn,
      };
    }),
    ...trip.days.flatMap(day => day.rail ? [{
      stage: '7d' as const,
      id: 'rail-' + day.date, target:nextDate(day.date,-15), forDate:day.date, label: (day.rail.ferry ? 'Book the ferry or bridge bus to ' : flightOnly(day.rail) ? 'Book the flight to ' : day.rail.compareFlights ? 'Compare flights and trains to ' : 'Book the train to ') + cities[day.city].name,
      detail: formatDate(day.date, false, language) + ' · ' +
        (day.rail.sameDayReturn?(language==='zh'?'当天往返，请同时确认返程票。':'Same-day return. Check both tickets. '):'') + (day.rail.ferry ? 'Ferries leave through the day and the bridge bus runs around the clock. Allow time for both border checks.'
        : flightOnly(day.rail) ? 'There is no train. Compare direct flights for your dates and check the entry rules for the crossing.'
        : day.rail.compareFlights
        ? 'Compare direct flights for your dates. For rail, check transfers and both stations.'
        : day.rail.leaving + ' → ' + day.rail.arriving + ' · Search for the live train and confirm both stations on the ticket. Bring your original passport.'),
      ...(day.rail.ferry || flightOnly(day.rail) ? {} : { url: sources.train, link: 'Open 12306 in English' }),
    }] : []),
    ...trip.days.flatMap(day => day.stops.flatMap(id => {
      const place = catalog.find(item => item.id === id);
      if (!place?.reservation||ticketed.has(id)||fullyClosed(id,day.date)) return [];
      ticketed.add(id);
      return [{ stage: '7d' as const, id: 'book-' + id, target:nextDate(day.date,id==='tiananmen-square'?-7:id==='mount-emei'?-15:-14), forDate:day.date, label: 'Check entry for ' + place.name, detail: formatDate(day.date, false, language) + ' · ' + place.reservation, url: place.url, link: 'Check visitor information' }];
    })),
    {id:'offline',stage:'before_flight',target:nextDate(trip.preferences.start,-1),
      label:'Save your trip offline',detail:'Save a copy of the itinerary and your hotel address. Reopen both in airplane mode before you leave.'},
    { id: 'airport-' + arrival.id, stage: 'arrival', label: 'Plan your arrival in ' + arrival.name, detail: arrival.airport, url: arrival.source, link: 'City visitor information' },
  ];
}
export function templatePreferences(template: RouteTemplate, start?: string): Preferences {
  const preferences = defaultPreferences(template.days, [...template.cities], start);
  if (template.roundTrip) preferences.departure = preferences.arrival;
  if (template.split) preferences.allocation=[...template.split];
  if (template.pace) preferences.pace = template.pace;
  if (template.interests) preferences.interests = [...template.interests];
  return preferences;
}
