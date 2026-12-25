import {sideTrip} from './outingPlan';
import {places} from './catalog';
import indoor from './indoorPlaces.json';
import {accessFor,possibleClosure,regionalClosure} from './regionAccess';
import {nextDate,openOn,type Trip} from './planner';
import type {Booking} from './bookings';
import {regionalGuide,regionalDays,validRegionPreferences,visitIssues,visitName,type RegionId,type RegionalPreferences} from './regionPlan';
import type {Language} from './language';

export function reservedDate(date:string,bookings?:Booking[]){
  return !!bookings?.some(b=>b.date===date||b.overnight&&nextDate(b.date,1)===date);
}
export function protectedCityDay(trip:Trip,index:number,bookings?:Booking[]){
  const day=trip.days[index];
  return !day||!!day.rail||!!sideTrip(trip.days,index)||reservedDate(day.date,bookings)||!!day.custom?.length||
    day.stops.some(id=>trip.visited?.includes(id)||trip.mustSee?.includes(id)||trip.checked.includes('book-'+id));
}

export function indoorChoice(id:RegionId,base:number,date:string,lang:Language){
  const {stops}=regionalGuide(id);
  const museum=stops[3]!;
  if(museum.base===base&&!regionalClosure(museum.key,date)){
    const info=accessFor(museum.key,date,lang);
    const closed=possibleClosure(museum.key,date)||!!museum.partner&&!openOn(museum.partner,date);
    return {title:visitName(museum,lang),pin:museum.pin,
      note:info?.detail??(lang==='zh'?museum.zh:museum.en),url:info?.url??museum.location.url,
      closed,order:3};
  }
  if(museum.key==='ha3'&&museum.base===base){
    const site=places.find(p=>p.id==='ly-yingtian');
    if(site&&openOn(site,date))return {title:lang==='zh'?'应天门遗址博物馆':site.name,pin:site.address,
      note:lang==='zh'?'到馆内看城门遗址。':'See the gate remains inside the site museum.',url:site.url,closed:false,order:undefined};
  }
  const key=(id+base) as keyof typeof indoor;
  const spot=Object.hasOwn(indoor,key)?indoor[key]:undefined;
  return spot?{title:lang==='zh'?spot.pin:spot.title,pin:spot.pin,note:spot[lang],url:spot.url,closed:false,order:undefined}:undefined;
}

type RainReason='past'|'planned'|'different'|'closed'|'tour'|'protected'|'transfer'|'structure'|'no-venue';
export type RainOption={reason:RainReason;next?:undefined}|{reason?:undefined;next:RegionalPreferences;removed:number;swapDate?:string};
export function regionalRainOption(plan:RegionalPreferences,index:number,done:string[],bookings:Booking[],today:string):RainOption{
  const days=regionalDays(plan),day=days.find(d=>d.picks.includes(index));
  if(!day)return {reason:'no-venue'};
  if(day.date<today)return {reason:'past'};
  if(plan.id==='xz')return {reason:'tour'};
  if(day.base!==day.end)return {reason:'transfer'};
  if(day.picks.includes(3))return {reason:'planned'};
  const venue=indoorChoice(plan.id,day.base,day.date,'en');
  if(!venue)return {reason:'no-venue'};
  if(venue.closed)return {reason:'closed'};
  if(venue.order===undefined)return {reason:'different'};
  const later=days.find(d=>d.picks.includes(3));
  if(later&&later.date<day.date)return {reason:'planned'};
  if([day,later].some(d=>d&&(reservedDate(d.date,bookings)||d.picks.some(i=>done.includes(d.date+'/'+i)||done.includes('stop-'+i+'-'+d.date+'-'+plan.people)))))return {reason:'protected'};
  // No hotel change, added day, shifted visit, new transfer or hidden drop
  // of other stops. An existing later visit can exchange days in place.
  const swap=(i:number)=>i===index?3:i===3?index:i;
  const next={...plan,order:plan.order.map(swap),extra:plan.extra.map(swap)};
  if(!validRegionPreferences(next))return {reason:'structure'};
  const draft=regionalDays(next);
  if(days.length!==draft.length||days.some((d,i)=>{
    const n=draft[i]!;
    return d.base!==n.base||d.end!==n.end||d.kind!==n.kind||d.date!==n.date||d.picks.map(swap).join()!==n.picks.join();
  }))return {reason:'structure'};
  const conflict=visitIssues(next,draft).some(v=>v.date===day.date||v.date===later?.date);
  if(conflict)return {reason:'closed'};
  return {next,removed:index,swapDate:later?.date};
}
