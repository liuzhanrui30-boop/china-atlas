import type { CityId } from './catalogTypes';
import { cities } from './catalog';
import type { Trip, Preferences } from './planner';

export type StayKey = CityId|`${CityId}-return`;
export function stayKey(days:Trip['days'],index:number):StayKey{
  const city=days[index]!.city;
  return days[0]?.city===city&&days.slice(0,index).some(d=>d.city!==city)?city+'-return' as StayKey:city;
}
export function staysAt(trip:Trip,index:number){
  return trip.stays?.[stayKey(trip.days,index)];
}
export function preservedAddresses(original:Trip,days:Trip['days']):NonNullable<Trip['stays']>{
  const valid=new Set(staysFor(days).filter(b=>b.nights>0).map(b=>stayKey(days,b.first)));
  return Object.fromEntries(Object.entries(original.stays??{}).filter(([key])=>valid.has(key as StayKey)));
}

export type BaseStay = {city:CityId; first:number; last:number; checkIn:string; checkOut:string; nights:number};

// A day belongs to the destination reached that day. The final departure never adds a night.
export function staysFor(days:Trip['days']):BaseStay[] {
  const stays:BaseStay[]=[];
  for(let first=0;first<days.length;){
    const arrival=days[first]!;
    let last=first;
    while(last+1<days.length && days[last+1]!.city===arrival.city)last++;
    const end=Math.min(days.length-1,last+1);
    stays.push({city:arrival.city,first,last,checkIn:arrival.date,checkOut:days[end]!.date,nights:end-first});
    first=last+1;
  }
  return stays;
}

export function preferredHotel(city:CityId,budget:Preferences['budget'],stops:string[]){
  const options=cities[city].hotels;
  if(city==='guilin'&&stops.includes('li-river'))return options.find(h=>h.area==='Guilin centre')??options[0]!;
  if(city==='zhangjiajie'&&stops[0]==='wulingyuan')return options.find(h=>h.area==='Wulingyuan'&&h.tier===budget)??options.find(h=>h.area==='Wulingyuan')??options[0]!;
  return options.find(h=>h.tier===budget)??options[0]!;
}
