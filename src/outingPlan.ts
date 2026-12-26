import {boundaryJourney} from './outingTransport';
import records from './attractions.json';
import type {Place} from './catalogTypes';
import type {TravelAnswers} from './travelPreferences';
import type {Day,Preferences,Trip} from './planner';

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

export const shortStay = (place:Place) => ['emei','zhuhai'].includes(place.outing?.stay??'');
// A single day in the base is an existing local visit. For an overnight
// outing, add a separate day for each journey that cannot share an edge.
export function outingDaysNeeded(place:Place,answers:TravelAnswers={}){
  if(!place.outing?.stay)return 1;
  if(!shortStay(place))return 5;
  return 3+Number(!boundaryJourney(place,true,answers,false).fits)+Number(!boundaryJourney(place,false,answers,false).fits);
}
export function travelDate(day:Day,place:Place,out:boolean,pref?:Preferences){
  if(day.rail||day.city!==place.city)return false;
  if(day.kind==='explore')return true;
  // Without preferences this is structural recognition of a saved trip.
  // Re-check feasibility only when placing a new visit.
  return shortStay(place)&&day.kind===(out?'arrival':'departure')&&
    (!pref||boundaryJourney(place,out,pref,false).fits);
}

// A ranged opening season does not establish which season a date is in.
// Use only the shared window for planning, and still ask the visitor to check.
export function commonHours(id:string){
  if(id==='mount-qingcheng')return {open:510,close:1020};
  if(id==='ming-tombs')return {open:510,close:990};
}
export function outingLunch(start:number,length:number,park:boolean){
  if(start>=750||start+length<=810&&!park)return 0;
  return length>Math.max(30,750-start)?park?60:50:0;
}

// Front mountain first, using the later of its two published opening times.
// 08:30 + 5 h + lunch and a connection buffer + 3 h = 18:00.
// Never count on summer hours or a short connection in the opposite order.
export function pairedDay(ids:string[],date:string,pref:Preferences){
  return ids.length===2&&ids[0]==='mount-qingcheng'&&ids[1]==='dujiangyan'&&date.slice(5)>='03-01'&&
    pref.pace!=='Relaxed'&&!pref.mobility&&!pref.childAges?.length&&(!pref.startTime||pref.startTime<='08:30');
}

export function sideTrip(days:Day[],index:number){
  const day=days[index];
  if(!day||day.rail)return;
  const sight=overnightVisit(day);
  if(sight)return {place:sight,stage:'visit' as const};
  if(day.stops.length)return;
  const next=overnightVisit(days[index+1]),prior=overnightVisit(days[index-1]);
  if(next&&travelDate(day,next,true))return {place:next,stage:'out' as const};
  if(prior&&travelDate(day,prior,false))return {place:prior,stage:'back' as const};
}

// An extension has a free day for each journey and a full day per sight.
// Two consecutive visits in the same area can share the journeys.
export function clearTravelDays(trip:Trip,index:number,place:Place){
  const {days}=trip;
  if(!place.outing?.stay)return !sideTrip(days,index);
  return [-1,1].every(offset=>{
    const i=index+offset,d=days[i];
    if(!d||!travelDate(d,place,offset<0,trip.preferences)||d.custom?.length||d.editedStops||
        d.agent?.note||Object.keys(d.timing??{}).length)return false;
    const stop=overnightVisit(d);
    if(stop)return stop.outing!.stay===place.outing!.stay;
    return !d.stops.length&&!sideTrip(days,i);
  });
}

export function travelLabel(days:Day[],index:number,zh:boolean){
  const trip=sideTrip(days,index);
  if(!trip)return;
  // The two Aba sights share a hotel district. A day label names only
  // the actual destination on that day.
  const valley=trip.place.id==='jiuzhaigou',aba=trip.place.outing!.stay==='aba';
  const area=aba?valley?'Jiuzhaigou':'Huanglong':trip.place.zone;
  const cn=aba?valley?'九寨沟':'黄龙':trip.place.outing!.stay==='emei'?'峨眉山':
    trip.place.outing!.stay==='zhuhai'?'珠海':'张掖';
  if(trip.stage==='out'&&days[index]!.kind==='arrival')return zh?'抵达后前往'+cn:'Arrival · Travel to '+area;
  if(trip.stage==='back'&&days[index]!.kind==='departure')return zh?'从'+cn+'返回并离程':'Return from '+area+' · Departure';
  if(trip.stage==='out')return zh?'前往'+cn:'Travel to '+area;
  if(trip.stage==='back')return zh?'从'+cn+'返回':'Return from '+area;
  return zh?cn:area;
}
