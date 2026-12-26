import {commonHours,needsOwnDay,outingLunch} from './outingPlan';
import {guideHours} from './guideHours';
import {isNightSight} from './signatures';
import { z } from 'zod';
import { cities, cityIds, places, type Place } from './catalog';
import { addStopToDay, budgets, buildTrip, chinaDate, defaultPreferences, interests, paces, preferencesError, tripRoute, type Trip } from './planner';
import { missingStops } from './journey';

const ids = z.array(z.string().min(1).max(70)).max(90);
export const dayRule = z.strictObject({
  day: z.number().int().min(1).max(30),
  startTime: z.string().regex(/^(?:0[5-9]|1[0-9]|20):[0-5][0-9]$/).optional().describe('Local HH:MM for first activity if needed, including a late arrival. Never invent transport schedules.'),
  stops: ids.max(3).optional().describe('Ordered sight IDs for this day only. Empty means a free day. Omit to keep automatic scheduling.'),
  note: z.string().trim().max(360).optional().describe('Specific local food, transport, access, rest or rain alternative. No URLs.'),
});
export const planSchema = z.strictObject({
  cities: z.array(z.enum(cityIds)).min(1).max(6).describe('In travel order without repeating the return city'),
  dayTrip:z.boolean().optional().describe('Two nearby cities, return to the first hotel on the same day. Use a round trip of at least 3 days. Leave the split to the planner.'),
  allocation:z.array(z.number().int().min(1).max(30)).min(1).max(7).optional().describe('Days per consecutive city in travel order. Sum equals days. On a loop include a separate final block in the origin. Keep existing split unless dates or route change.'),
  people:z.number().int().min(1).max(20).optional().describe('Total number of travelers, when specified.'),
  children:z.number().int().min(0).max(19).optional().describe('Count within people, only when explicitly supplied. Do not request birth dates.'),
  seniors:z.number().int().min(0).max(20).optional().describe('Count within people, only when specified.'),
  start: z.iso.date(), days: z.number().int().min(1).max(30), roundTrip: z.boolean(),
  pace: z.enum(paces), budget: z.enum(budgets), interests: z.array(z.enum(interests)).max(4),
  mustSee: ids.describe('Required sight IDs. Include every explicit request even if also present in details. Keep prior choices unless the user changes them.'),
  excluded: ids.describe('Sight IDs the traveler wants to skip. Preserve prior exclusions until changed.'), startHour: z.number().int().min(6).max(12).describe('Preferred start hour on full sightseeing days'),
  details: z.array(dayRule).max(30).describe('Per-day customization. Use notes without stops to keep the generated route.'),
});
export type PlanSpec = z.infer<typeof planSchema>;
export type DayRule = z.infer<typeof dayRule>;
export type ChatLine = { role: 'user' | 'assistant'; content: string };
type RegionPlan=import('./regionPlan').RegionalPreferences;
export type ChatSession = {
  previewAt?:number;regional?:RegionPlan;previousRegion?:RegionPlan;lines: ChatLine[]; draft?: PlanSpec;
  undo?: PlanSpec; saved?: boolean; detached?:boolean; applied?:import('./helperApply').Applied;
  source?:{key:string;updated:number};proposal?:import('./helperTrip').TripProposal;
  alternativeBase?:import('./helperTrip').TripProposal['trip'];
};
export { emptyChat } from './emptyChat';

// Explicit allowlist. Never send the stored trip object or its custom notes to the provider.
export function tripSpec(trip: Trip, includeStops = true): PlanSpec {
  const p = trip.preferences;
  return { ...(p.dayTrip?{dayTrip:true}:{}), ...(p.allocation?{allocation:[...p.allocation]}:{}), ...(p.people?{people:p.people}:{}), cities: [...new Set(tripRoute(p))], days: p.days, start: p.start, roundTrip: p.cities.length > 1 && p.arrival === p.departure,
    budget: p.budget, pace: p.pace, interests: p.interests, mustSee: trip.mustSee ?? [], excluded: p.excluded ?? [],
    startHour: trip.days[0]?.agent?.hour ?? 9, details: includeStops ? trip.days.map((d,i) => ({ day: i+1, stops: [...d.stops],
      ...(d.agent?.startTime ? {startTime:d.agent.startTime} : {}) })) : [] };
}

export function schedule(day: Trip['days'][number], catalog: Place[], hour: number, firstVisit=true) {
  let time = (day.kind === 'arrival' ? 15 : day.kind === 'departure' ? 8 : hour) * 60;
  if (day.agent?.startTime) time = Number(day.agent.startTime.slice(0,2))*60 + Number(day.agent.startTime.slice(3));
  const clock = (m: number) => String(Math.floor(m / 60)).padStart(2,'0') + ':' + String(m % 60).padStart(2,'0');
  const paired=day.stops.length===2&&day.stops[0]==='mount-qingcheng'&&day.stops[1]==='dujiangyan';
  return day.stops.map((id,i) => {
    const place = catalog.find(p => p.id === id)!;
    if(paired&&i)time+=90;
    else if (i) {
      time += 25;
      if (time >= 11 * 60 + 30 && time < 14 * 60) time += 60;
    }
    if(firstVisit&&isNightSight(place.id)&&day.kind!=='departure')time=Math.max(time,19*60);
    if(place.outing&&!day.agent?.startTime){
      if(!i&&hour===9&&paired)time=510;
      if(!i&&hour===9&&place.outing.park)time=585;
      time=Math.max(time,guideHours(place,day.date)?.open??commonHours(place.id)?.open??0);
    }
    const start = time;
    time += place.minutes+(needsOwnDay(place)&&!paired?outingLunch(start,place.minutes,!!place.outing?.park):0);
    return { place, start, when: day.rail && !day.agent?.startTime ? 'After arrival' : clock(start) + ' – ' + clock(time), end: time };
  });
}

export function makePlan(input: unknown, catalog = places): Trip {
  const spec = planSchema.parse(input);
  const p = defaultPreferences(spec.days, spec.cities);
  p.start = spec.start;
  if(spec.people)p.people=spec.people;
  if((spec.children??0)+(spec.seniors??0)>(spec.people??0)||(spec.children&&spec.children===spec.people))
    throw Error('Check the group size and number of children.');
  if(spec.children)p.childAges=Array(spec.children).fill(null);
  if(spec.seniors)p.seniors=spec.seniors;
  if(spec.dayTrip)p.dayTrip=true;
  if(spec.allocation)p.allocation=[...spec.allocation];
  if (spec.roundTrip) p.departure = p.arrival;
  p.pace = spec.pace; p.budget = spec.budget; p.interests = spec.interests;
  if (spec.excluded.length) p.excluded = spec.excluded;
  const issue = preferencesError(p);
  if (issue) throw Error(issue);
  if (p.start < chinaDate()) throw Error('Choose today or a future arrival date.');
  const known = new Map(catalog.map(place => [place.id, place]));
  if (spec.excluded.some(id => !known.has(id)) || spec.mustSee.some(id => !p.cities.includes(known.get(id)?.city!) || spec.excluded.includes(id)))
    throw Error('Check the required and excluded sights against your cities.');
  const changed = new Set(spec.details.map(x => x.day));
  if (changed.size !== spec.details.length || spec.details.some(x => x.day > p.days)) throw Error('Check the day numbers in your plan.');
  const fixed = spec.details.flatMap(rule => rule.stops ?? []);
  if (new Set(fixed).size !== fixed.length) throw Error('Do not schedule the same place twice.');
  // Reserve explicit days and stops before filling the remaining days automatically.
  const held=spec.details.filter(r=>r.stops).flatMap(r=>{
    const index=r.day-1;
    return r.stops?.some(id=>known.get(id)?.outing?.stay)?[index-1,index,index+1]:[index];
  });
  let trip = buildTrip(p, catalog, spec.mustSee, held, fixed);
  if(spec.children||spec.seniors)trip.costs={intercity:0,tickets:0,other:0,children:spec.children,seniors:spec.seniors};
  for (const rule of spec.details) {
    const index = rule.day - 1;
    for (const id of rule.stops ?? []) {
      const next = addStopToDay(trip, index, id, catalog);
      if (next === trip) throw Error('Day ' + rule.day + ' (' + trip.days[index]!.city + '): ' + id.slice(0,70) + ' does not fit. Check the city, opening day, pace and transfer time.');
      trip = next;
    }
  }
  const missing = missingStops(trip);
  if (missing.length) throw Error('Could not fit: ' + missing.join(', ') + '. Check dates, city and pace or deselect a stop.');
  trip.days.forEach((day,index) => {
    const detail = spec.details.find(rule => rule.day === index + 1);
    day.agent = { hour: spec.startHour, note: detail?.note, startTime: detail?.startTime, original: [...day.stops] };
    const planned=schedule(day,catalog,spec.startHour);
    for(const {place,start,end} of planned)if(place.outing){
      const hours=guideHours(place,day.date),window=hours??commonHours(place.id);
      if(window&&(start<window.open||start>(hours?.entry??1440)||end>window.close))
        throw Error('Day '+(index+1)+': '+place.id+' does not fit. Check the city, opening day, pace and transfer time.');
    }
    if (planned.some(row => row.end >= 24*60)) throw Error('Activities run past midnight. Choose an earlier start or fewer stops.');
  });
  return trip;
}

export function reviseDay(spec: PlanSpec, input: DayRule, catalog = places) {
  const rule = dayRule.parse(input);
  const trip = makePlan(spec, catalog);
  const details = trip.days.map((day,i) => {
    const prior = spec.details.find(x => x.day === i+1);
    const replacing = i+1 === rule.day && rule.stops !== undefined;
    return { day: i+1, stops: day.stops, ...(prior?.note && !replacing ? {note:prior.note} : {}),
      ...(prior?.startTime ? {startTime:prior.startTime} : {}), ...(i+1 === rule.day ? rule : {}) };
  });
  if (rule.day > spec.days) throw Error('Check the day numbers in your plan.');
  // A manual replacement or free day must survive the next automatic draft.
  // Leave protected must-sees in place for makePlan's normal validation.
  const removed=rule.stops?trip.days[rule.day-1]!.stops.filter(id=>!rule.stops!.includes(id)&&!spec.mustSee.includes(id)):[];
  const next = { ...spec, details, excluded:[...new Set([...spec.excluded,...removed])] };
  makePlan(next, catalog);
  return next;
}

export function compactPlan(spec: PlanSpec,trip=makePlan(spec)) {
  return trip.days.map((day,index) => ({ day:index+1, date:day.date, city:cities[day.city].name,
    transfer:day.rail?.estimate, ...(day.rail?.sameDayReturn?{returnTo:day.rail.from}:{}), kind:day.kind, stops:day.stops, times:schedule(day,places,spec.startHour).map(row=>row.when), suggestion:day.agent?.note }));
}
