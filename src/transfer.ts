import { z } from 'zod';
import { cityIds, type Place } from './catalog';
import {needsOwnDay,outingFor} from './outingPlan';
import {clock} from './guideHours';
import {schedule} from './agent';
import { budgets, buildTrip, cityBlocks, initialSplit, interests, paces, preferencesError, type Day,type Trip } from './planner';

const city = z.enum(cityIds);
const shared = z.strictObject({
  v:z.union([z.literal(1),z.literal(2)]),
  blocks:z.array(z.number().int().min(1).max(30)).min(1).max(7).optional(),
  times:z.array(z.string().regex(/^(?:0[5-9]|1[0-9]|20):[0-5][0-9]$/).nullable()).max(30).optional(),
  preferences: z.strictObject({
    dayTrip:z.boolean().optional(),
    allocation:z.array(z.number().int().min(1).max(30)).min(1).max(7).optional(),
    people:z.number().int().min(1).max(20).optional(),
    start: z.iso.date(), days: z.number().int(),
    cities: z.array(city).min(1).max(cityIds.length), arrival: city, departure: city,
    budget: z.enum(budgets), pace: z.enum(paces), interests: z.array(z.enum(interests)).max(interests.length),
    excluded: z.array(z.string().max(80)).max(150).optional(),
  }),
  stops: z.array(z.array(z.string().max(80)).max(25)).max(30),
  mustSee: z.array(z.string().max(80)).max(90).optional(),
});

// Only share the first planned activity time by explicit choice. Nothing
// comes from the booking wallet, notes, hotel addresses or the spending book.
export function plannedStart(day:Day,trip:Trip){
  const first=day.stops[0];
  if(!first)return null;
  const at=day.timing?.['visit:'+first]?.at;
  if(needsOwnDay(outingFor(first))&&at!==undefined&&Number.isInteger(at)&&at>=300&&at<1260)return clock(at);
  if(!day.agent)return null;
  if(day.agent.startTime&&/^(?:0[5-9]|1[0-9]|20):[0-5][0-9]$/.test(day.agent.startTime))return day.agent.startTime;
  const hour=day.agent.hour;
  if(day.rail||day.kind!=='explore'||hour===(trip.preferences.pace==='Relaxed'?10:9)||!Number.isInteger(hour)||hour<6||hour>12)return null;
  return String(hour).padStart(2,'0')+':00';
}
export function tripCode(trip:Trip,includeTimes=false):string{
  const times=includeTimes?trip.days.map(d=>plannedStart(d,trip)):undefined;
  const timed=!!times?.some(Boolean);
  const {start,days,cities,arrival,departure,budget,pace,interests,people,allocation,dayTrip,excluded}=trip.preferences;
  const actual=cityBlocks(trip.days);
  const blocks=allocation===undefined&&(dayTrip||actual.join()!==initialSplit(trip.preferences,true).join())?actual:undefined;
  return '#trip='+encodeURIComponent(JSON.stringify({
    v:timed?2:1,blocks,preferences:{start,days,cities,arrival,departure,budget,pace,interests,people,allocation,dayTrip,excluded},
    stops:trip.days.map(day=>day.stops),mustSee:trip.mustSee,...(timed?{times}:{}),
  }));
}

export function readSharedTrip(hash: string, catalog: Place[]): Trip | undefined {
  if (!hash.startsWith('#trip=') || hash.length > 9000) return;
  try {
    const { v,preferences, stops, mustSee,times,blocks } = shared.parse(JSON.parse(decodeURIComponent(hash.slice(6))));
    if (new Set(preferences.cities).size !== preferences.cities.length || preferencesError(preferences)) return;
    // Old links without counts used the original deterministic split.
    // New links carry counts whenever their split differs from that one.
    if(blocks&&preferences.allocation)return;
    const allocation=blocks??preferences.allocation??(preferences.dayTrip?undefined:initialSplit(preferences,true));
    const trip = buildTrip({...preferences,allocation}, catalog);
    if (stops.length !== trip.days.length) return;
    if(v===1?!!times:!times?.some(Boolean)||times.length!==stops.length)return;
    const byId = new Map(catalog.map(place => [place.id, place.city]));
    const all = stops.flat();
    if (preferences.excluded?.some(id => !byId.has(id) || all.includes(id))) return;
    if (mustSee?.some(id => !all.includes(id))) return;
    if (new Set(all).size !== all.length || stops.some((ids, day) => ids.some(id => byId.get(id) !== trip.days[day]?.city))) return;
    const hour=preferences.pace==='Relaxed'?10:9;
    const days:Day[]=trip.days.map((day,index)=>{
      const ids=stops[index]!,startTime=times?.[index];
      return {...day,stops:ids,...(startTime?{agent:{hour,startTime,original:[...ids]}}:{})};
    });
    if(days.some(d=>d.agent&&(!d.stops.length||schedule(d,catalog,hour).some(r=>r.end>=1440))))return;
    return {...trip,preferences,...(mustSee?{mustSee:[...new Set(mustSee)]}:{}),days};
  } catch {
    return undefined;
  }
}
