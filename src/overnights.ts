import type { CityId } from './catalogTypes';
import { cities } from './catalog';
import type { Trip, Preferences } from './planner';

type CityStay = CityId|`${CityId}-return`;
export type StayKey = CityStay|`${CityStay}-${1|2}`;
function overnight(day:Trip['days'][number]){
  return day.rail?.sameDayReturn?day.rail.from:day.city;
}

export function stayKey(days:Trip['days'],index:number):StayKey{
  const city=overnight(days[index]!);
  return days[0]?.city===city&&days.slice(0,index).some(d=>overnight(d)!==city)?city+'-return' as StayKey:city;
}
export function staysAt(trip:Trip,index:number){
  return trip.stays?.[hotelKey(trip,index)];
}
export function preservedAddresses(original:Trip,days:Trip['days']):NonNullable<Trip['stays']>{
  const next={...original,days};
  const valid=new Set(hotelStays(next).filter(b=>b.nights>0).map(b=>hotelKey(next,b.first)));
  return Object.fromEntries(Object.entries(original.stays??{}).filter(([key])=>valid.has(key as StayKey)));
}

export type BaseStay = {area?:string;city:CityId; first:number; last:number; checkIn:string; checkOut:string; nights:number};

// A day belongs to the destination reached that day. The final departure never adds a night.
export function staysFor(days:Trip['days']):BaseStay[] {
  const stays:BaseStay[]=[];
  for(let first=0;first<days.length;){
    const arrival=days[first]!;
    let last=first;
    while(last+1<days.length && overnight(days[last+1]!)===arrival.city)last++;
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

// City allocations stay separate from bookings. A cruise can move the
// overnight district without adding a rail leg or changing the city count.
export function hotelStays(trip:Trip):BaseStay[]{
  return staysFor(trip.days).flatMap(b=>{
    const {city,first,last,nights}=b;
    const key=stayKey(trip.days,first);
    const address=trip.stays?.[key];
    const district=(value?:string)=>cities[city].hotels.find(h=>h.area===value||h.example===value)?.area;
    if(!trip.firstVisit||!nights||trip.preferences.dayTrip)return [b];
    if(address)return [{...b,area:district(address)}];
    const block=trip.days.slice(first,last+1);
    const ids=block.flatMap(d=>d.stops);
    const split=(id:string,before:string,after:string)=>{
      const at=block.findIndex(d=>d.stops.includes(id));
      if(at<=0||at>=nights)return;
      const change=first+at,date=trip.days[change]!.date;
      return [{...b,area:district(trip.stays?.[key+'-1' as StayKey])??before,last:change-1,nights:at,checkOut:date},
        {...b,area:district(trip.stays?.[key+'-2' as StayKey])??after,first:change,nights:nights-at,checkIn:date}];
    };
    if(city==='guilin'){
      const cruise=split('li-river','Guilin centre','Yangshuo');
      if(cruise)return cruise;
      if(!ids.some(id=>['yulong-river','west-street','xingping'].includes(id)))return [{...b,area:'Guilin centre'}];
    }
    if(city==='huangshan'){
      const village=split('hs-hongcun','Tunxi Old Street','Hongcun');
      if(village)return village;
    }
    if(city==='sanya'&&ids.indexOf('sy-yalong')>ids.indexOf('sy-wuzhizhou')&&ids.indexOf('sy-nanshan')<ids.indexOf('sy-wuzhizhou')){
      const island=split('sy-wuzhizhou','Sanya Bay','Yalong Bay');
      if(island)return island;
    }
    // Only override the tier default where districts are far enough apart
    // to turn sightseeing into a long commute. No map data at startup.
    const near=city==='zhangjiajie'?(ids.includes('wulingyuan')?'Wulingyuan':'Yongding'):
      city==='yanji'||city==='datong'&&block[0]?.rail?'City centre':
      city==='huangshan'?'Tunxi Old Street':
      city==='dali'?'Old town':
      city==='luoyang'?'Old Town':
      city==='nanjing'&&block[0]?.stops.includes('zhonghua-gate')?'Fuzimiao':
      city==='jingdezhen'&&block[0]?.stops.includes('jd-taoxichuan')?'Taoxichuan':
      city==='shenzhen'&&block[0]?.stops.includes('oct-loft')?'OCT':
      city==='sanya'?'Sanya Bay':
      city==='lijiang'?'Lijiang Old Town':
      city==='yinchuan'&&ids.includes('yc-tombs')?'Jinfeng':undefined;
    return [{...b,area:near}];
  });
}
export function hotelKey(trip:Trip,index:number):StayKey{
  const key=stayKey(trip.days,index) as CityStay;
  if(!trip.firstVisit||trip.stays?.[key])return key;
  const blocks=hotelStays(trip).filter(b=>stayKey(trip.days,b.first)===key);
  return blocks.length>1?(index<blocks[1]!.first?`${key}-1`:`${key}-2`):key;
}
export function hotelFor(trip:Trip,stay:BaseStay){
  const tier=trip.preferences.hotel??trip.preferences.budget;
  const hotels=cities[stay.city].hotels;
  const area=trip.helper?.areas[stay.checkIn]??stay.area;
  return hotels.find(h=>h.area===area&&h.tier===tier)??hotels.find(h=>h.area===area)??
    preferredHotel(stay.city,tier,trip.days.slice(stay.first,stay.last+1).flatMap(d=>d.stops));
}
