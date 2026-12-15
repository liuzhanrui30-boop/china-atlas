import {cities,type CityId,type Place} from './catalog';
import {availableStopsForDay,chinaDate,nextDate,openOn,type Trip} from './planner';

const centers:Record<CityId,[number,number]>={
 beijing:[39.9,116.4],xian:[34.26,108.94],shanghai:[31.23,121.47],suzhou:[31.3,120.59],hangzhou:[30.27,120.15],
 chengdu:[30.57,104.07],chongqing:[29.56,106.55],guilin:[25.27,110.29],zhangjiajie:[29.12,110.48],lijiang:[26.87,100.23],
 guangzhou:[23.13,113.26],shenzhen:[22.54,114.06],hongkong:[22.32,114.17],nanjing:[32.06,118.8],xiamen:[24.48,118.09],
 harbin:[45.8,126.53],dunhuang:[40.14,94.66],urumqi:[43.83,87.62]
};
export function forecastUrl(city:CityId){
 const [lat,lon]=centers[city];
 return 'https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+'&daily=precipitation_probability_max,temperature_2m_max&timezone=Asia%2FShanghai&forecast_days=14';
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
export function rainyPlan(trip:Trip,index:number,catalog:Place[],rain:number){
 const day=trip.days[index];
 if(!day||!Number.isFinite(rain)||rain<60||rain>100||!day.stops.length||day.rail||day.stops.some(id=>trip.visited?.includes(id)||trip.mustSee?.includes(id)||trip.checked.includes('book-'+id)))return;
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
