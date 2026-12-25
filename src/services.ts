import type {AddedCityId,Hotel} from './catalogTypes';
import {plainStayLinks} from './partnerLinks';
export {stayUrl} from './partnerLinks';
import {needsOwnDay} from './outingPlan';
import {hotelStays} from './overnights';
import {cities,type CityId,type Place} from './catalog';
import {availableStopsForDay,chinaDate,nextDate,openOn,type Trip} from './planner';

import {config} from './hosting';
import {protectedCityDay} from './rainPlans';
import type {Booking} from './bookings';
import type {ForecastId} from './forecastPoints';
import {addedForecasts} from './moreCities';
// The hosted service answers for the first 18 cities and for regional stops, so a
// newer city asks for the stop at its centre.
export function forecastUrl(city:ForecastId,endpoint=config.cloud+'/api/weather'){
 const id=Object.hasOwn(addedForecasts,city)?addedForecasts[city as AddedCityId]:city;
 return endpoint+'?city='+encodeURIComponent(id);
}
export function directions(address:string,mode:'transit'|'walking'|'driving',origin=''){
 return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(address)+'&travelmode='+mode+(origin?'&origin='+encodeURIComponent(origin):'');
}
export function stayLinks(city:CityId,hotel:Hotel|undefined,start:string,end:string,adults:number,rooms:number){
 return plainStayLinks(cities[city],hotel,start,end,adults,rooms);
}
export function stayDates(city:CityId,trip?:Trip){
 const base=trip&&hotelStays(trip).find(b=>b.city===city);
 if(base)return [base.checkIn,base.checkOut] as const;
 const start=nextDate(chinaDate(),14);
 return [start,nextDate(start,2)] as const;
}
export function rainyPlan(trip:Trip,index:number,catalog:Place[],rain:number|boolean,bookings?:Booking[]){
 const day=trip.days[index];
 if(!day||(typeof rain==='boolean'?!rain:!Number.isFinite(rain)||rain<60||rain>100)||!day.stops.length||protectedCityDay(trip,index,bookings))return;
 const indoor=(p:Place)=>/museum|gallery|aquarium|exhibition/i.test(p.name)&&p.id!=='palace';
 if(catalog.some(p=>day.stops.includes(p.id)&&indoor(p)))return;
 const empty={...trip,days:trip.days.map((item,i)=>i===index?{...item,stops:[],agent:undefined}:item)};
 const alternative=availableStopsForDay(empty,index,catalog).find(p=>indoor(p)&&p.fits&&!p.closed);
 if(!alternative)return;
 return {alternative,trip:{...empty,days:empty.days.map((item,i)=>i===index?{...item,stops:[alternative.id]}:item)}};
}
export function visitCheck(place:Place,date:string){
 try{if(!/^\d{4}-\d\d-\d\d$/.test(date)||nextDate(date,0)!==date||date<chinaDate())return 'invalid';}catch{return 'invalid'}
 return openOn(place,date)?'verify':'closed';
}
export function pairing(place:Place,catalog:Place[]){
 if(needsOwnDay(place))return [];
 const priority=(p:Place)=>place.id==='tiananmen-square'&&p.id==='palace'?0:p.minutes;
 return catalog.filter(p=>!needsOwnDay(p)&&p.city===place.city&&p.zone===place.zone&&p.id!==place.id&&p.minutes+place.minutes+25<=425)
   .sort((a,b)=>priority(a)-priority(b)).slice(0,2);
}
