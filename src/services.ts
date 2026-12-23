import {tripCityId,type AddedCityId,type Hotel} from './catalogTypes';
import {staysFor} from './overnights';
import {cities,type CityId,type Place} from './catalog';
import {availableStopsForDay,chinaDate,nextDate,openOn,type Trip} from './planner';

import config from './publicConfig.json';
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
export function stayUrl(area:string,start:string,end:string,adults:number,roomInput?:number){
 // Large groups must specify the room split. Never fall back to an undated query.
 if(!area.trim()||(adults>8&&roomInput===undefined))return;
 const rooms=roomInput??Math.ceil(adults/2);
 if(!/^\d{4}-\d\d-\d\d$/.test(start)||!/^\d{4}-\d\d-\d\d$/.test(end)||start<chinaDate()||start>=end||!Number.isInteger(adults)||adults<1||adults>20||!Number.isInteger(rooms)||rooms<Math.ceil(adults/2)||rooms>adults)return;
 try {if(nextDate(start,0)!==start||nextDate(end,0)!==end)return;}catch{return;}
 return 'https://www.booking.com/searchresults.html?ss='+encodeURIComponent(area)+'&checkin='+start+'&checkout='+end+'&group_adults='+adults+'&no_rooms='+rooms+'&group_children=0';
}

// Trip.com emits these filters in shareable search URLs. Only use location IDs
// observed on the platform. Elsewhere, searchWord is a hint, not a boundary.
const wangfujing='50~50~4189410*50*39.9148241~116.4111919~Wangfujing~4189410~2';
const stars={Value:[2,3],Comfort:[3,4],Premium:[4,5]};
export function stayLinks(city:CityId,hotel:Hotel|undefined,start:string,end:string,adults:number,rooms:number){
 const name=cities[city].name,tier=hotel?.tier;
 const area=hotel?.area;
 const query=area?area+', '+name:name;
 const booking=stayUrl(query,start,end,adults,rooms);
 if(!booking)return;
 const diamond=tier?{Value:3,Comfort:4,Premium:5}[tier]:undefined;
 const tripFilters=diamond?['16~'+diamond+'*16*'+diamond]:[];
 if(city==='beijing'&&area==='Wangfujing')tripFilters.push(wangfujing);
 const classes=tier?stars[tier]:[];
 const filters=classes.map(s=>'class='+s).join(';');
 const trip='https://www.trip.com/hotels/list?city='+tripCityId(city)+'&searchWord='+encodeURIComponent(query)
   +'&checkin='+start.replace(/-/g,'/')+'&checkout='+end.replace(/-/g,'/')+'&adult='+adults+'&crn='+rooms+'&children=0'
   +(tripFilters.length?'&listFilters='+encodeURIComponent(tripFilters.join(',')):'');
 return {booking:booking+(filters?'&nflt='+encodeURIComponent(filters):''),trip,diamond,classes,
   example:hotel?stayUrl(hotel.example+', '+name,start,end,adults,rooms):undefined};
}
export function stayDates(city:CityId,trip?:Trip){
 const base=trip&&staysFor(trip.days).find(b=>b.city===city);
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
 return catalog.filter(p=>p.city===place.city&&p.zone===place.zone&&p.id!==place.id&&p.minutes+place.minutes+25<=425)
   .sort((a,b)=>a.minutes-b.minutes).slice(0,2);
}
