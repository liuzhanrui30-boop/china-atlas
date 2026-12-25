import {amountRange} from './numberText';
import { cities, type CityId, type Place } from './catalog';
import { ownBorder } from './catalogTypes';
import { hotelStays, staysFor } from './overnights';
import { type Trip, type Rail, type Preferences } from './planner';
import { corridorHours, flightOnly } from './rail';

export type Band = readonly [low:number, high:number];
const zero:Band=[0,0];
const times=([l,h]:Band,n:number):Band=>[Math.round(l*n),Math.round(h*n)];
const sum=(...parts:Band[]):Band=>parts.reduce<Band>((a,v)=>[a[0]+v[0],a[1]+v[1]],zero);
export function rangeCny(range:Band,zh=false){
  return '¥'+amountRange(range,zh);
}
export function shareOf(range:Band,people:number):Band {
  return times(range,1/Math.max(1,people));
}

// Editable planning assumptions in CNY, not claims about inventory or live fares.
// Relative buffers anchored to the existing room tiers. Reserve more for
// dining and travel in costlier hubs, with a smaller spread than hotel prices.
// These are planning assumptions, not measured cost-of-living indices.
export function cityFactors(city:CityId){
 if(city==='hongkong')return {room:1.9,meal:1.65,ride:1.6};
 if(city==='macao')return {room:1.9,meal:1.5,ride:1.2};
 if(city==='taipei')return {room:1.5,meal:1.2,ride:1.3};
 if(city==='sanya')return {room:1.4,meal:1.2,ride:1.2};
 if(['beijing','shanghai','shenzhen'].includes(city))return {room:1.25,meal:1.2,ride:1.25};
 if(city==='guangzhou')return {room:1.1,meal:1.1,ride:1.15};
 return {room:1,meal:1,ride:1};
}
export const rates:Record<Preferences['budget'],{room:Band;meals:Band;local:Band}>={
  Value:{room:[160,320],meals:[65,120],local:[20,50]},
  Comfort:{room:[350,720],meals:[110,210],local:[40,100]},
  Premium:{room:[850,1700],meals:[230,480],local:[110,250]},
};
export function roomRate(city:CityId,tier:Preferences['budget']):Band {
  return times(rates[tier].room,cityFactors(city).room);
}

export function rideBand(leg:Rail):Band|undefined{
  if(flightOnly(leg))return [900,2600];
  const hours=corridorHours(leg.from,leg.to);
  if(hours===undefined)return;
  // These are intentionally broad reserves, not train or flight quotes.
  if(leg.compareFlights)return [420,1400];
  if(leg.ferry)return [150,220];
  if(leg.from==='hongkong'||leg.to==='hongkong')return hours<=2?[60,290]:[200,780];
  if(hours<=1)return [25,110];
  if(hours<=2.5)return [50,220];
  if(hours<=4.5)return [130,420];
  if(hours<=6)return [240,680];
  if(hours<=9)return [300,850];
  return [350,1100];
}

// The catalog remains authoritative for admission notes. No currency conversion by guessing.
export function visitBand(place:Place):Band|undefined {
  // Keep child fares, upgrades and promotional starting prices out of adult estimates.
  if(place.outing)return place.outing.band;
  const entry=place.ticketCny?.trim()??'';
  if(place.id==='golden-whip')return zero;
  if(place.id==='tianchi')return [95,155];
  if(place.id==='black-dragon'||place.id==='m-plus')return;
  if(/^Free\b/i.test(entry)||(!entry&&place.free))return zero;
  const amounts=Array.from(entry.matchAll(/¥\s*(\d+(?:\.\d+)?)(?:[–-](\d+(?:\.\d+)?))?/g))
    .flatMap(match=>match[2]?[Number(match[1]),Number(match[2])]:[Number(match[1])]);
  if(!amounts.length)return;
  if(place.id==='great-wall')return [45,230];
  if(place.id==='jade-dragon')return [100,340];
  if(place.id==='wulingyuan')return [227,410];
  if(place.id==='gulangyu')return [35,70];
  // Admission plus the shuttle or cable car that nearly everyone needs.
  if(place.id==='hs-mountain')return [350,390];
  if(place.id==='gy-huangguoshu')return [200,240];
  // For open-ended package or starting prices, hold extra spending room.
  const low=Math.min(...amounts),high=Math.max(...amounts);
  return [low,/\bfrom\b/i.test(entry)?Math.ceil(high*1.6):high];
}

export type ExpenseOverrides=NonNullable<Trip['costs']>;
export function partyBreakdown(people:number,{children=0,seniors=0}:Pick<ExpenseOverrides,'children'|'seniors'>={}){
  children=Math.min(people,children);
  seniors=Math.min(people-children,seniors);
  return {children,seniors,adults:people-children-seniors};
}
export function estimateTrip(trip:Trip,catalog:Place[],opts:{
  people?:number;budget?:Preferences['budget'];rooms?:number;costs?:ExpenseOverrides
}={}){
  const budget=opts.budget??trip.preferences.budget;
  const people=opts.people??trip.preferences.people??1;
  const nights=Math.max(0,trip.days.length-1);
  const costs=opts.costs??trip.costs;
  const rooms=Math.max(Math.ceil(people/2),Math.min(people,opts.rooms??costs?.rooms??Math.ceil(people/2)));
  const bases=staysFor(trip.days).filter(s=>s.nights>0);
  const stays=hotelStays(trip).filter(s=>s.nights>0);
  const away=stays.filter(s=>s.away);
  const priced=away.length?stays.filter(s=>!s.away):bases;
  const lodging=sum(...priced.map(s=>times(roomRate(s.city,trip.preferences.hotel ?? budget),s.nights*rooms)));
  const {adults,children,seniors}=partyBreakdown(people,costs);
  // The floor assumes individual street meals. Only shared sit-down meals get cheaper.
  const saving=Math.min(12,(people-1)*4);
  const cars=Math.ceil(people/4);
  const [low,high]=rates[budget].meals;
  const cabShare={Value:0.3,Comfort:0.5,Premium:0.8}[budget];
  let food:Band=zero,transit:Band=zero,taxi:Band=zero;
  for(const day of trip.days){
    const {meal,ride}=cityFactors(day.city);
    food=sum(food,[Math.round(low*meal)*people,Math.round(high*meal*people*(1-saving/100))]);
    const daily=times(rates[budget].local,ride);
    const cab=times(daily,cabShare);
    transit=sum(transit,times([daily[0]-cab[0],daily[1]-cab[1]],people));
    taxi=sum(taxi,times(cab,cars));
  }
  const local=sum(transit,taxi);
  // Model concessions only on the low end. Keep flights and senior rail at full fare.
  const admissionUnits=adults+(children+seniors)*0.5;
  const allowance=([lo,hi]:Band,units:number):Band=>[Math.round(lo*units),hi*people];
  const missingRides:Rail[]=[],missingSights:Place[]=[];
  const byId=new Map(catalog.map(p=>[p.id,p]));
  let fare:Band=zero,admission:Band=zero;
  let parkPass=false;
  for(const day of trip.days){
    if(day.rail){
      const range=rideBand(day.rail);
      if(range)fare=sum(fare,times(allowance(range,day.rail.compareFlights?people:people-children*0.5),day.rail.sameDayReturn?2:1));
      else missingRides.push(day.rail);
    }
    for(const id of day.stops){
      const place=byId.get(id);
      if(!place)continue;
      if(id==='wulingyuan'||id==='golden-whip'){
        if(parkPass)continue;
        parkPass=true;
        admission=sum(admission,allowance([227,410],admissionUnits));continue;
      }
      const item=visitBand(place);
      if(item)admission=sum(admission,allowance(item,admissionUnits));
      else missingSights.push(place);
    }
  }
  const fixed=(key:'intercity'|'tickets'|'lodging')=>!!costs&&((costs[key]??0)>0||!!costs.fixed?.includes(key));
  const replace=(key:'intercity'|'tickets'|'lodging',fallback:Band):Band=>{
    const value=costs?.[key]??0;
    return fixed(key)?[value,value]:fallback;
  };
  const hotel=replace('lodging',lodging),intercity=replace('intercity',fare);
  const tickets=replace('tickets',admission),other=costs?.other??0;
  const shared=sum(hotel,taxi),personal=sum(food,transit,intercity,tickets);
  const total=sum(shared,personal,[other,other]);
  const unpriced=[
    ...away.flatMap(s=>[
      ...(fixed('intercity')?[]:[cities[s.city].name+' ↔ '+s.area]),
      ...(fixed('lodging')?[]:[s.area+' · Separate lodging']),
    ]),
    ...(fixed('intercity')?[]:missingRides.map(r=>cities[r.from].name+' → '+cities[r.to].name)),
    ...(fixed('tickets')?[]:missingSights.map(p=>p.name)),
  ];
  return {people,adults,children,seniors,saving,cars,cabShare,taxi,transit,shared,personal,budget,nights,rooms,hotel,intercity,tickets,food,local,other,total,perPerson:shareOf(total,people),
    unpriced,preliminary:unpriced.length>0,foreign:[...new Set(trip.days.map(day=>day.city).filter(ownBorder))],
    raw:{lodging,intercity:fare,tickets:admission}};
}
export type TripEstimate=ReturnType<typeof estimateTrip>;
