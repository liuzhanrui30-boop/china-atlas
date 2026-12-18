import {cities,type CityId,type Place} from './catalog';
import {availableStopsForDay,chinaDate,nextDate,openOn,type Trip} from './planner';

import config from './publicConfig.json';
export function forecastUrl(city:CityId,endpoint=config.cloud+'/api/weather'){
 return endpoint+'?city='+encodeURIComponent(city);
}
export function directions(address:string,mode:'transit'|'walking'|'driving',origin=''){
 return 'https://www.google.com/maps/dir/?api=1&destination='+encodeURIComponent(address)+'&travelmode='+mode+(origin?'&origin='+encodeURIComponent(origin):'');
}
export function stayUrl(area:string,start:string,end:string,adults:number){
 if(!/^\d{4}-\d\d-\d\d$/.test(start)||!/^\d{4}-\d\d-\d\d$/.test(end)||start<chinaDate()||start>=end||!Number.isInteger(adults)||adults<1||adults>8)return;
 try {if(nextDate(start,0)!==start||nextDate(end,0)!==end)return;}catch{return;}
 return 'https://www.booking.com/searchresults.html?ss='+encodeURIComponent(area)+'&checkin='+start+'&checkout='+end+'&group_adults='+adults+'&no_rooms=1';
}
export function stayDates(city:CityId,trip?:Trip){
 const first=trip?.days.findIndex(day=>day.city===city)??-1;
 const start=first>=0?trip!.days[first]!.date:nextDate(chinaDate(),14);
 return [start,first<0?nextDate(start,2):trip!.days.slice(first+1).find(d=>d.city!==city)?.date??(trip!.days.at(-1)!.date>start?trip!.days.at(-1)!.date:nextDate(start,1))] as const;
}
export function rainyPlan(trip:Trip,index:number,catalog:Place[],rain:number|boolean){
 const day=trip.days[index];
 if(!day||(typeof rain==='boolean'?!rain:!Number.isFinite(rain)||rain<60||rain>100)||!day.stops.length||day.rail||day.stops.some(id=>trip.visited?.includes(id)||trip.mustSee?.includes(id)||trip.checked.includes('book-'+id)))return;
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
 return catalog.filter(p=>p.city===place.city&&p.zone===place.zone&&p.id!==place.id&&p.minutes+place.minutes+25<=425)
   .sort((a,b)=>a.minutes-b.minutes).slice(0,2);
}
