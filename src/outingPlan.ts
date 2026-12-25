import records from './attractions.json';
import type {Place} from './catalogTypes';
import type {Day,Trip} from './planner';

// The city is a planning base, not a location for these trips. Derive the
// travel days from the saved visit IDs. No extra IDs or migration on load.
const outings = new Map((records as Place[]).map(p=>[p.id,p]));
export const outingFor = (id:string) => outings.get(id);

// A confirmed location is independent of a usable connection. Even
// mapped parks need a clear day until a local itinerary is supported.
export const needsOwnDay = (place?:Place) => !!place?.outing&&!place.outing.cityVisit;
export const overnightVisit = (day?:Day) => {
  const place=day?.stops.length===1?outingFor(day.stops[0]!):undefined;
  return place?.outing?.stay?place:undefined;
};

export function sideTrip(days:Day[],index:number){
  const day=days[index];
  if(!day||day.kind!=='explore'||day.rail)return;
  const sight=overnightVisit(day);
  if(sight)return {place:sight,stage:'visit' as const};
  if(day.stops.length)return;
  const next=overnightVisit(days[index+1]),prior=overnightVisit(days[index-1]);
  if(next?.city===day.city)return {place:next,stage:'out' as const};
  if(prior?.city===day.city)return {place:prior,stage:'back' as const};
}

// An extension has a free day for each journey and a full day per sight.
// Two consecutive visits in the same area can share the journeys.
export function clearTravelDays(trip:Trip,index:number,place:Place){
  const {days}=trip;
  if(!place.outing?.stay)return !sideTrip(days,index);
  return [-1,1].every(offset=>{
    const i=index+offset,d=days[i];
    if(!d||d.city!==place.city||d.kind!=='explore'||d.rail||d.custom?.length||d.editedStops||
        d.agent?.note||Object.keys(d.timing??{}).length)return false;
    const stop=overnightVisit(d);
    if(stop)return stop.outing!.stay===place.outing!.stay;
    return !d.stops.length&&!sideTrip(days,i);
  });
}

export function travelLabel(days:Day[],index:number,zh:boolean){
  const trip=sideTrip(days,index);
  if(!trip)return;
  const area=trip.place.zone;
  const cn=trip.place.outing!.stay==='aba'?'九寨沟与黄龙':trip.place.outing!.stay==='emei'?'峨眉山':
    trip.place.outing!.stay==='zhuhai'?'珠海':'张掖';
  if(trip.stage==='out')return zh?'前往'+cn:'Travel to '+area;
  if(trip.stage==='back')return zh?'从'+cn+'返回':'Return from '+area;
  return zh?cn:area;
}
