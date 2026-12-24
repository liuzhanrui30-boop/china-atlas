import { cities, classicCities, cityIds, places, sources, type CityId, type Interest, type Place } from './catalog';
import { hotelStays,hotelFor,hotelKey,type StayKey } from './overnights';
import {isNightSight,rank} from './signatures';
import { placesFor } from './sightNames';
import { ownBorder } from './catalogTypes';
import { daylightEnd, guideHours, minutes as clockMinutes } from './guideHours';
import { corridorHours, flightOnly, isShortRail, train, type Rail } from './rail';
import { fullyClosed } from './notices';
import { holidaysIn, holidayWarnings } from './holidays';
import { activityTime, shortDays, suitableStop, validAnswers, visitWindow, type TravelAnswers } from './travelPreferences';
import type { IconName } from './ui';
export { train, type Rail } from './rail';

export const interests: Interest[] = ['History', 'Food', 'Nature', 'Modern city'];
export const budgets = ['Value', 'Comfort', 'Premium'] as const;
export const paces = ['Relaxed', 'Balanced', 'Full'] as const;
export type Preferences = TravelAnswers & {
  people?: number;
  // Consecutive day counts in tripRoute order. A return to the first city has its own block.
  allocation?: number[];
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

export function chinaDate(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function nextDate(start: string, days: number): string {
  const date = new Date(start + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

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

export function defaultPreferences(days = 7, selected: CityId[] = [...classicCities]): Preferences {
  return { start: nextDate(chinaDate(), 14), days, cities: [...selected], arrival: selected[0]!, departure: selected[selected.length - 1]!, budget: 'Comfort', pace: days === 10 ? 'Relaxed' : 'Balanced', interests: ['History', 'Food'] };
}

export function setCities(previous: Preferences, selected: CityId[]): Preferences {
  const arrival = selected.includes(previous.arrival) ? previous.arrival : selected[0]!;
  const possibleEnds = selected.filter(city => city !== arrival);
  const roundTrip = previous.cities.length > 1 && previous.arrival === previous.departure;
  const departure = roundTrip ? arrival : possibleEnds.includes(previous.departure) ? previous.departure : possibleEnds.at(-1) ?? arrival;
  return { ...previous, allocation:undefined, cities: selected, arrival, departure };
}

export function minimumDays(count: number, roundTrip = false): number {
  return count <= 1 ? 1 : count * 2 + (roundTrip ? 0 : 1);
}

export const maxCities = 6;
export const planDraftKey = 'guided-plans-v1';

export function minimumTripDays(pref: Preferences): number {
  const roundTrip = pref.arrival === pref.departure;
  const route = tripRoute(pref);
  if(pref.cities.length>1&&validAllocation(pref))return route.length+(roundTrip?0:1);
  const allShort = route.slice(1).every((to, index) => isShortRail(route[index]!, to));
  return pref.cities.length > 1 && !roundTrip && allShort ? pref.cities.length * 2 : minimumDays(pref.cities.length, roundTrip);
}

export function preferencesError(pref: Preferences): string | undefined {
  if (!validAnswers(pref)) return 'Check your travel preferences.';
  if (pref.people!==undefined && (!Number.isInteger(pref.people) || pref.people<1 || pref.people>20)) return 'Choose between 1 and 20 travelers.';
  if (!validDate(pref.start)) return 'Enter a real date in YYYY-MM-DD format.';
  if (pref.start > '2100-12-01' || pref.start < '2000-01-01') return 'Pick a travel date between 2000 and 2100.';
  if (!pref.cities.length || new Set(pref.cities).size !== pref.cities.length || !pref.cities.every(city => cityIds.includes(city)) || !pref.cities.includes(pref.arrival) || !pref.cities.includes(pref.departure)) return 'Choose the cities where you arrive and depart.';
  if (pref.days < 1 || pref.days > 30 || !Number.isInteger(pref.days)) return 'Choose a trip of 1 to 30 days.';
  if (pref.cities.length > maxCities) return 'Choose up to 6 cities.';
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
export function openOn(place: Place, date: string) {
  if (fullyClosed(place.id,date) || !seasonFits(place,date)) return false;
  if (place.closure !== new Date(date + 'T00:00:00Z').getUTCDay()) return true;
  return place.id==='gy-jiaxiu' && (date<'2026-09-02' ||
    holidaysIn(Number(date.slice(0,4))).some(h=>h.official && h.from<=date && date<=h.to));
}

function dayCapacity(day: Day, pref: Preferences): number {
  if (day.rail) return day.rail.long || day.kind==='departure' || ownBorder(day.rail.from) || ownBorder(day.rail.to) ? 0 : 100;
  const full = pref.pace === 'Relaxed' ? 330 : pref.pace === 'Full' ? 485 : 425;
  const capacity = day.kind === 'explore' ? shortDays(pref) ? 240 : full : shortDays(pref) ? 90 : 110;
  return Math.min(capacity, visitWindow(day,pref));
}

function canAdd(place: Place, previous: Place[], day: Day, pref: Preferences): boolean {
  const capacity = dayCapacity(day,pref);
  if(day.rail&&capacity){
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
  return day.kind === 'explore' ? (pace === 'Full' ? 3 : 2) : 1;
}

function minimumBlock(route:CityId[],index:number):number{
  if(route.length===1)return 1;
  const loop=route[0]===route.at(-1);
  return loop&&(index===0||index===route.length-1)?1:2;
}
// Explicit stays may be a single night. Only a return to the starting
// city can end with a same-day transfer and no hotel.
function bookedMinimum(route:CityId[],i:number):number{
  return i===route.length-1&&route[0]!==route[i]?2:1;
}
export function validAllocation(pref:Preferences):boolean{
  const route=tripRoute(pref),days=pref.allocation;
  return Array.isArray(days)&&days.length===route.length&&days.every((count,i)=>Number.isInteger(count)
    &&count>=bookedMinimum(route,i))&&days.reduce((a,b)=>a+b,0)===pref.days;
}
function splitDays(pref:Preferences):number[]{
  if(validAllocation(pref))return [...pref.allocation!];
  const order=tripRoute(pref);
  const roundTrip=order.length>1&&pref.arrival===pref.departure;
  const counts=order.map((_,index)=>minimumBlock(order,index));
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
export function adjustStay(pref:Preferences,index:number,offset:1|-1):Preferences|undefined{
  if(preferencesError(pref))return;
  const allocation=splitDays(pref);
  if(allocation[index]===undefined)return;
  allocation[index]+=offset;
  const next={...pref,days:pref.days+offset,allocation};
  return preferencesError(next)?undefined:next;
}
// Changing total length keeps deliberate city choices where possible. Grow the last city
// first if it has no full day. Give a loop a buffer before the flight home.
export function withDuration(pref:Preferences,days:number):Preferences{
  if(!validAllocation(pref)||days<minimumTripDays(pref)||days>30||!Number.isInteger(days))return {...pref,days,allocation:undefined};
  const allocation=splitDays(pref),route=tripRoute(pref),last=route.length-1;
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

// Use the same allocated city dates in the must-see picker and the planner.
export function itineraryDays(pref:Preferences){
  const order = tripRoute(pref);
  const base = splitDays(pref);

  const days: Day[] = [];
  for (const [index, city] of order.entries()) {
    const previous = order[index - 1];
    const length = base[index]!;
    for (let offset = 0; offset < length; offset++) {
      const first = offset === 0;
      const last = index === order.length - 1 && offset === length - 1;
      days.push({
        date: nextDate(pref.start, days.length), city, stops: [],
        kind: pref.days === 1 ? 'explore' : last ? 'departure' : first ? previous ? 'rail' : 'arrival' : 'explore',
        rail: first && previous ? train(previous, city) : undefined,
      });
    }
  }
  return days;
}

export function buildTrip(pref: Preferences, catalog = places, priority?: string | readonly string[], reservedDays: number[] = [], reservedIds: string[] = []): Trip {
  const error = preferencesError(pref);
  if (error) throw new Error(error);
  const days=itineraryDays(pref);
  const used = new Set<string>();
  const requested = new Set(typeof priority === 'string' ? [priority] : priority);
  // With Dali in the route, its own guide covers the two sights also listed under Lijiang.
  const allowed = placesFor(!pref.cities.includes('dali'), catalog).filter(place => !pref.excluded?.includes(place.id) && !reservedIds.includes(place.id) && suitableStop(place,pref));
  const automatic = days.filter((_, index) => !reservedDays.includes(index));
  const eveningSlot=(day:Day)=>day.kind!=='departure'&&!day.rail?.long&&!day.stops.some(isNightSight)&&
    !(pref.days===1&&pref.departureTime)&&!(day.date===pref.start&&pref.arrivalTime&&pref.arrivalTime>'17:00')&&
    !(pref.startTime&&pref.startTime>'18:00');
  const pinned = allowed.filter(place => requested.has(place.id)&&!isNightSight(place.id)).map(place => ({
    place, options: automatic.filter(day => day.city === place.city && openOn(place, day.date)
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
    openOn(place,day.date)&&day.stops.length<stopLimit(day,pref.pace)&&
    canAdd(place,day.stops.map(id=>byId.get(id)!),day,pref);
  for(const place of preferred){
    const eligible=automatic.filter(day=>fits(day,place));
    // Keep longer visits off transfer days whenever a full day is available.
    const full=eligible.filter(d=>d.kind==='explore'&&!d.stops.length).length;
    const long=preferred.filter(p=>p.city===place.city&&p.minutes>150&&!used.has(p.id)).length;
    const needsFullDay=place.minutes>110&&(full>long||place.minutes>150&&full===long&&full>0);
    const room=(d:Day)=>d.kind!=='explore'&&(needsFullDay||place.id==='yc-rock'||place.id==='yc-tombs')?600:dayCapacity(d,pref);
    const pick=eligible.sort((a,b)=>room(a)-room(b)||a.stops.length-b.stops.length)[0];
    if(pick){pick.stops.push(place.id);used.add(place.id)}
    // On a Monday departure, give the museum the open Qujiang window.
    // Move the pagoda only if it still fits in full on another day.
    else if(place.id==='shaanxi-museum'&&!used.has(place.id)&&!requested.has('pagoda')){
      const pagoda=byId.get('pagoda');
      const slot=automatic.find(d=>d.stops.length===1&&d.stops[0]==='pagoda'&&
        openOn(place,d.date)&&canAdd(place,[],d,pref));
      const alternate=pagoda&&automatic.find(d=>d.city===place.city&&!d.stops.length&&
        openOn(pagoda,d.date)&&canAdd(pagoda,[],d,pref));
      if(slot&&alternate){slot.stops=[place.id];alternate.stops.push('pagoda');used.add(place.id)}
    }
  }
  // Travel west to east once. Keep the island visit on the hotel-change
  // day so a final beach morning starts beside the beach.
  const coast=['sy-nanshan','sy-wuzhizhou','sy-yalong'];
  const coastDays=automatic.filter(d=>d.kind==='explore'&&d.stops.length===1&&coast.includes(d.stops[0]!));
  const inOrder=coastDays.flatMap(d=>d.stops).sort((a,b)=>coast.indexOf(a)-coast.indexOf(b));
  if(coastDays.every((d,i)=>openOn(byId.get(inOrder[i]!)!,d.date))){
    coastDays.forEach((d,i)=>d.stops=[inOrder[i]!]);
  }
  const fill = (day: Day) => {
    const maxStops = stopLimit(day, pref.pace);
    const candidates = allowed.filter(place => !isNightSight(place.id)&&fits(day,place)&&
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
    const options=automatic.filter(d=>d.city===place.city&&eveningSlot(d)&&openOn(place,d.date)&&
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

export function tripRoute(pref: Preferences): CityId[] {
  if (pref.cities.length === 1) return [...pref.cities];
  return [pref.arrival, ...pref.cities.filter(city => city !== pref.arrival && city !== pref.departure), pref.departure];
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
  const route=tripRoute(pref),original=splitDays(pref);
  const need=new Set(catalog.filter(p=>missing.includes(p.id)).map(p=>p.city));
  const order=route.map((_,i)=>i).sort((a,b)=>Number(need.has(route[b]!))-Number(need.has(route[a]!)));
  for(const to of order)for(let from=0;from<route.length;from++){
    if(route[to]===route[from]||original[from]!<=minimumBlock(route,from))continue;
    // Do not trade away the night protecting a departure on a loop.
    if(from===route.length-1&&pref.arrival===pref.departure&&original[from]===2)continue;
    const allocation=original.map((n,i)=>n+Number(i===to)-Number(i===from));
    const plan={...pref,allocation};
    if(!unresolved(plan).length)return {missing,move:{from:route[from]!,to:route[to]!,plan}};
  }
  for(let days=pref.days+1;days<=Math.min(30,pref.days+7);days++){
    if(!unresolved(withDuration(pref,days)).length)return {missing,suggestion:days};
  }
  return {missing};
}

function fitsDay(trip:Trip,day:Day,place:Place,previous:Place[]){
  if(trip.firstVisit&&isNightSight(place.id))return !(trip.preferences.days===1&&trip.preferences.departureTime)&&day.kind!=='departure'&&!day.rail?.long&&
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
      fits: fitsDay(trip,day,place,selected) }));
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
    openOn(place, day.date) && fitsDay(trip,day,place,remaining));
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
        stage:'30d',id:'hotel-'+hotelKey(trip,first),label:'Book a hotel in '+cities[city].name,
        detail:checkIn+' → '+checkOut+' · '+(hotel?.area??cities[city].name)+'. Confirm your dates, check-in instructions and cancellation terms with the property.',
        url:hotel?.url,link:'View hotel example',target:nextDate(checkIn,-30),forDate:checkIn,
      };
    }),
    ...trip.days.flatMap(day => day.rail ? [{
      stage: '7d' as const,
      id: 'rail-' + day.date, target:nextDate(day.date,-15), forDate:day.date, label: (day.rail.ferry ? 'Book the ferry or bridge bus to ' : flightOnly(day.rail) ? 'Book the flight to ' : day.rail.compareFlights ? 'Compare flights and trains to ' : 'Book the train to ') + cities[day.city].name,
      detail: formatDate(day.date, false, language) + ' · ' + (day.rail.ferry ? 'Ferries leave through the day and the bridge bus runs around the clock. Allow time for both border checks.'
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
      return [{ stage: '7d' as const, id: 'book-' + id, target:nextDate(day.date,-14), forDate:day.date, label: 'Check entry for ' + place.name, detail: formatDate(day.date, false, language) + ' · ' + place.reservation, url: place.url, link: 'Check visitor information' }];
    })),
    {id:'offline',stage:'before_flight',target:nextDate(trip.preferences.start,-1),
      label:'Save your trip offline',detail:'Save a copy of the itinerary and your hotel address. Reopen both in airplane mode before you leave.'},
    { id: 'airport-' + arrival.id, stage: 'arrival', label: 'Plan your arrival in ' + arrival.name, detail: arrival.airport, url: arrival.source, link: 'City visitor information' },
  ];
}
export const routeCategories = ['All', 'Classic', 'Nature', 'Food & City', 'Culture'] as const;
export type RouteTemplate = {
  cover: string; split?: readonly number[];
  name: string; description: string; days: number; cities: readonly CityId[]; icon: IconName;
  category: Exclude<typeof routeCategories[number], 'All'>; roundTrip?: true;
  pace?: Preferences['pace']; interests?: Interest[];
};

export const templates: readonly RouteTemplate[] = [
  { days: 7, cover: 'palace', split: [3,2,2], name: 'The first-timer’s classic', description: 'Imperial palaces, the Terracotta Army and the Bund.', icon: 'landmark', cities: classicCities, category: 'Classic' },
  { days: 6, cover: 'shantang', split: [1,2,2,1], name: 'Gardens of Jiangnan', description: 'Canal lanes, classical gardens and West Lake.', icon: 'walk', cities: ['shanghai', 'suzhou', 'hangzhou'], roundTrip: true, category: 'Culture' },
  { days: 6, cover: 'panda-base', split: [3,3], name: 'Pandas & 8D Chongqing', description: 'Panda mornings, riverside night views and Sichuan spice.', icon: 'pin', cities: ['chengdu', 'chongqing'], category: 'Food & City', interests: ['Nature', 'Food'] },
  { days: 7, cover: 'wulingyuan', split: [3,4], name: 'Avatar Peaks & Karst Rivers', description: 'Sandstone pillars, river bends and Yangshuo villages.', icon: 'walk', cities: ['zhangjiajie', 'guilin'], category: 'Nature', interests: ['Nature'] },
  { days: 5, cover: 'bell', split: [2,3], name: 'Two ancient capitals', description: 'Palace courtyards, old walls and Xi’an food lanes.', icon: 'landmark', cities: ['beijing', 'xian'], category: 'Culture' },
  { days: 6, cover: 'victoria-harbour', split: [2,2,2], name: 'Greater Bay Food & Skyline', description: 'Dim sum, coastal walks and the Victoria Harbour ferry.', icon: 'train', cities: ['guangzhou', 'shenzhen', 'hongkong'], category: 'Food & City', interests: ['Food', 'Modern city'] },
  { days: 7, cover: 'crescent-lake', split: [2,2,3], name: 'Ancient Silk Road', description: 'Imperial history, cave art and Xinjiang bazaars.', icon: 'landmark', cities: ['xian', 'dunhuang', 'urumqi'], category: 'Culture' },
  { days: 5, cover: 'jade-dragon', split: [5], name: 'Yunnan Slow Mountains', description: 'Lijiang old towns, snowy peaks and time for a slower walk.', icon: 'walk', cities: ['lijiang'], category: 'Nature', pace: 'Relaxed', interests: ['Nature', 'History'] },
  { days: 7, cover: 'gulangyu', split: [2,2,3], name: 'History, Canals & Coast', description: 'Shanghai lanes, Nanjing walls and Xiamen island walks.', icon: 'train', cities: ['shanghai', 'nanjing', 'xiamen'], category: 'Culture' },
  { days: 7, cover: 'saint-sophia', split: [3,4], name: 'Winter Ice & Imperial North', description: 'Beijing’s palaces and Harbin’s seasonal ice sculptures.', icon: 'pin', cities: ['beijing', 'harbin'], category: 'Nature', interests: ['History', 'Nature'] },
  { days: 14, cover: 'li-river', split: [3,2,2,2,3,2], name: 'Grand China Two-Week Loop', description: 'Five cities from Beijing’s hutongs to Shanghai’s Bund.', icon: 'globe', cities: ['beijing', 'xian', 'chengdu', 'guilin', 'shanghai'], roundTrip: true, category: 'Classic' },
  { days: 10, cover: 'yuyuan', split: [4,3,3], name: 'China at an easy pace', description: 'Slower mornings and more time for local food and neighbourhoods.', icon: 'timer', cities: classicCities, category: 'Classic', pace: 'Relaxed' },
  { days: 8, cover: 'ls-potala', split: [3,5], name: 'Railway to the Roof of the World', description: 'Qinghai Lake, then the train across the plateau to Lhasa.', icon: 'globe', cities: ['xining', 'lhasa'], category: 'Nature', pace: 'Relaxed', interests: ['Nature', 'History'] },
  { days: 8, cover: 'km-stone-forest', split: [2,3,3], name: 'Yunnan from Lakes to Snow Peaks', description: 'Kunming’s stone forest, Dali’s lake villages and Lijiang old town.', icon: 'walk', cities: ['kunming', 'dali', 'lijiang'], category: 'Nature', interests: ['Nature', 'History'] },
  { days: 9, cover: 'dt-yungang', split: [3,3,3], name: 'Beijing and Old Shanxi', description: 'Cliffside Buddhas, a hanging temple and a walled town of bankers.', icon: 'landmark', cities: ['beijing', 'datong', 'pingyao'], category: 'Culture', interests: ['History'] },
  { days: 8, cover: 'hs-mountain', split: [2,3,3], name: 'Yellow Mountain and Porcelain', description: 'West Lake, granite peaks above the clouds and a working kiln town.', icon: 'walk', cities: ['hangzhou', 'huangshan', 'jingdezhen'], category: 'Nature', interests: ['Nature', 'History'] },
  { days: 7, cover: 'ly-longmen', split: [3,4], name: 'Xi’an, Luoyang and Shaolin', description: 'The Terracotta Army, Longmen’s stone Buddhas and Shaolin kung fu.', icon: 'landmark', cities: ['xian', 'luoyang'], category: 'Culture', interests: ['History'] },
  { days: 5, cover: 'gy-huangguoshu', split: [5], name: 'Waterfalls and Villages of Guizhou', description: 'Huangguoshu’s curtain of water and Miao hillside villages.', icon: 'walk', cities: ['guiyang'], category: 'Nature', interests: ['Nature', 'History'] },
  { days: 5, cover: 'sy-bay', split: [5], name: 'Beach Days in Sanya', description: 'Warm sea, rainforest walks and seafood in the south of Hainan.', icon: 'pin', cities: ['sanya'], category: 'Nature', pace: 'Relaxed', interests: ['Nature', 'Food'] },
  { days: 6, cover: 'mo-senado', split: [3,3], name: 'Two Harbours: Hong Kong and Macao', description: 'Peak views and ferries, then Portuguese tiles and egg tarts.', icon: 'train', cities: ['hongkong', 'macao'], category: 'Food & City', interests: ['Food', 'Modern city'] },
  { days: 8, cover: 'kg-old-city', split: [2,6], name: 'Xinjiang and Old Kashgar', description: 'Ürümqi’s museum, then tea houses, bazaars and the Pamir road.', icon: 'globe', cities: ['urumqi', 'kashgar'], category: 'Culture', interests: ['History', 'Nature'] },
];

export function templatePreferences(template: RouteTemplate): Preferences {
  const preferences = defaultPreferences(template.days, [...template.cities]);
  if (template.roundTrip) preferences.departure = preferences.arrival;
  if (template.split) preferences.allocation=[...template.split];
  if (template.pace) preferences.pace = template.pace;
  if (template.interests) preferences.interests = [...template.interests];
  return preferences;
}
