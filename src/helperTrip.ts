import {z} from 'zod';
import {cities,cityIds,places,type CityId} from './catalog';
import {readDayTimes,readTiming,type DayTimes} from './dayTiming';
import {hotelKey,hotelStays,staysAt} from './overnights';
import {budgets,chinaDate,interests,nextDate,paces,preferencesError,type Preferences} from './planner';
import {regionalDays,regionalGuide,regionalIds,regionalStays,validRegionPreferences,type RegionalPreferences} from './regionPlan';
import {bookingId} from './regionTasks';
import {foodNeeds} from './travelPreferences';
import type {HubTrip,TripSource} from './tripHub';
import type {ChatSession} from './agent';

// This is the only saved-trip representation accepted by the helper. Never
// serialize a saved record or spread its fields into a network request.
const sights=new Map(places.map(p=>[p.id,p]));
const regionalKeys=new Set(regionalIds.flatMap(id=>[0,1,2,3].map(i=>id+i)));
const publicId=(id:string)=>sights.has(id)||regionalKeys.has(id);
const rows=new Set(['breakfast','lunch','dinner','leave','rest','evening','local','pack','bags','checkin','checkout','return','hotel','pickup','day-bag','journey','terminal','out','arrival','night','dinner-area','after-night','home','bags-return']);
function timelineStop(id:string){
  if(publicId(id))return true;
  const area=/^(?:area|indoor)-([a-z]{2}[0-3])$/.exec(id);
  if(area)return regionalKeys.has(area[1]!);
  const local=/^(?:food-([a-z]+)|(?:walk|lane)-([a-z]+)-\d{1,2})$/.exec(id);
  return !!local&&cityIds.includes((local[1]??local[2]) as CityId);
}
function publicRow(key:string){
  if(key.length>80)return false;
  const [kind,id,...rest]=key.split(':');
  if(kind==='extra'&&id&&rest.length){
    const dest=rest.pop()!;
    return timelineStop(dest)&&(rest.length===0?rows.has(id)||id==='rain':
      rest.length===1&&['move','visit','resume'].includes(id)&&timelineStop(rest[0]!));
  }
  return rows.has(key)||!!id&&!rest.length&&['move','visit','resume'].includes(kind!)&&timelineStop(id);
}
const clock=z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
const date=z.iso.date();
const timing=z.record(z.string().refine(publicRow),z.strictObject({
  at:z.int().min(0).max(1439).optional(),minutes:z.int().min(5).max(720).optional(),
  omitted:z.boolean().optional(),first:z.boolean().optional()
})).refine(v=>Object.keys(v).length<=40);
const sight=z.string().refine(id=>sights.has(id));
const needs=z.strictObject({children:z.int().min(0).max(20),seniors:z.int().min(0).max(20),
    lessWalking:z.boolean(),wheelchair:z.boolean(),rain:z.boolean(),
    interests:z.array(z.enum(interests)).max(4),foodNeeds:z.array(z.enum(foodNeeds)).max(4)});
const shared={
  lockedDates:z.array(date).max(30),mustSee:z.array(z.string().refine(publicId)).max(120),
  times:z.record(date,timing),areas:z.record(date,z.string().max(100)),needs
};
const cityTrip=z.strictObject({...shared,kind:z.literal('city'),
  plan:z.strictObject({start:date,people:z.int().min(1).max(20),budget:z.enum(budgets),pace:z.enum(paces),
    excluded:z.array(sight).max(500),startTime:clock.optional(),arrivalTime:clock.optional(),departureTime:clock.optional(),
    dayTrip:z.boolean().optional(),hotel:z.enum(budgets).optional()}),
  firstVisit:z.boolean(),fillGaps:z.boolean(),
  days:z.array(z.strictObject({city:z.enum(cityIds),stops:z.array(sight).max(20),edited:z.boolean().optional(),
    hour:z.int().min(0).max(23).optional(),startTime:clock.optional()})).min(1).max(30)
});
const regionTrip=z.strictObject({...shared,kind:z.literal('region'),plan:z.custom<RegionalPreferences>(validRegionPreferences),
  dayPace:z.enum(['Relaxed','Balanced']).optional()});
export type HelperTrip=z.infer<typeof cityTrip>|z.infer<typeof regionTrip>;
export function helperAnswers({needs:n}:HelperTrip){
  return {childAges:Array(n.children).fill(null),seniors:n.seniors,foodNeeds:n.foodNeeds,
    mobility:n.wheelchair?'wheelchair' as const:n.lessWalking?'limited' as const:undefined};
}
export function cityPreferences(t:z.infer<typeof cityTrip>):Preferences{
  const route:CityId[]=[],allocation:number[]=[];
  for(const {city} of t.days){
    if(city!==route.at(-1)){route.push(city);allocation.push(1)}
    else allocation[allocation.length-1]!++;
  }
  return {...t.plan,...helperAnswers(t),days:t.days.length,arrival:route[0]!,departure:route.at(-1)!,
    cities:[...new Set(route)],allocation,interests:t.needs.interests};
}

export function helperAreas(t:HelperTrip,index:number){
  const hotels=(city?:CityId)=>city?cities[city].hotels.map(h=>h.area):[];
  if(t.kind==='city')return [...new Set(hotels(t.days[index]!.city))];
  const {data}=regionalGuide(t.plan.id),base=data.bases[regionalDays(t.plan)[index]!.end]!;
  return [...new Set([base.area,...hotels(cityIds.find(id=>cities[id].chinese===base.zh))])];
}

function validTrip(t:HelperTrip){
  if(t.needs.children+t.needs.seniors>t.plan.people)return false;
  let dates:string[];
  if(t.kind==='city'){
    if(preferencesError(cityPreferences(t))||t.days.some(d=>d.stops.some(id=>sights.get(id)?.city!==d.city))||
        t.mustSee.some(id=>!sights.has(id)))return false;
    dates=t.days.map((_,i)=>nextDate(t.plan.start,i));
  }else{
    if(t.mustSee.some(id=>!regionalGuide(t.plan.id).stops.some(s=>s.key===id)))return false;
    dates=regionalDays(t.plan).map(d=>d.date);
  }
  return dates.length<=30&&[...t.lockedDates,...Object.keys(t.times)].every(d=>dates.includes(d))&&
    Object.entries(t.areas).every(([d,area])=>dates.includes(d)&&helperAreas(t,dates.indexOf(d)).includes(area));
}
// A protected day's automatic stops, food and times depend on earlier days.
// Retain one public, validated baseline across follow-ups, never a saved record
// or a chain of previous proposals.
export const helperTripSchema=z.discriminatedUnion('kind',[
  cityTrip.extend({baseline:cityTrip.optional()}),regionTrip.extend({baseline:regionTrip.optional()})
]).refine(t=>validTrip(t)&&(!t.baseline||validTrip(t.baseline)));
export const proposalSchema=z.strictObject({trip:helperTripSchema,changes:z.array(z.string().min(1).max(1200)).min(1).max(100)});
export type TripProposal=z.infer<typeof proposalSchema>;

function publicTrip(source:TripSource):HelperTrip{
  const locked=new Set<string>(),times:DayTimes={},areas:Record<string,string>={};
  for(const b of source.item.bookings??[]){
    locked.add(b.date);
    if(b.overnight)locked.add(nextDate(b.date,1));
  }
  function keepTiming(date:string,value:unknown){
    const entries=Object.entries(readTiming(value));
    // An unsupported local activity can't be reconstructed safely.
    if(entries.some(([id])=>!publicRow(id)))locked.add(date);
    const safe=entries.filter(([id])=>publicRow(id));
    if(safe.length)times[date]=Object.fromEntries(safe);
  }
  if(source.kind==='region'){
    const {plan:p,times:raw,done,visits}=source.item;
    const {id,start,order,people,budget,edges,relaxed,extra}=p;
    const days=regionalDays(p),dates=days.map(d=>d.date),edits=readDayTimes(raw,dates);
    const confirmed=regionalStays(days).filter(s=>done.includes(bookingId(p,s)));
    for(const d of days){
      if(d.picks.some(i=>visits?.includes(d.date+'/'+i)||done.includes('stop-'+i+'-'+d.date+'-'+people))||
        confirmed.some(s=>s.checkIn<=d.date&&d.date<=s.checkOut)||
        done.some(task=>task.startsWith('rooms-20')||task.startsWith('rides-')&&d.kind!=='visit'))locked.add(d.date);
      keepTiming(d.date,edits?.[d.date]);
    }
    return helperTripSchema.parse({kind:'region',plan:{id,start,order:[...order],people,budget,edges,relaxed,extra:[...extra]},
      needs:source.item.helper?.needs??{children:0,seniors:0,lessWalking:false,wheelchair:false,rain:false,foodNeeds:[],interests:[]},
      dayPace:source.item.helper?.dayPace,times,areas:source.item.helper?.areas??areas,lockedDates:dates.filter(d=>locked.has(d)),mustSee:[]});
  }
  const {trip}=source.item,{preferences:p}=trip;
  for(const stay of hotelStays(trip)){
    if(!trip.checked.includes('hotel-'+hotelKey(trip,stay.first)))continue;
    for(const d of trip.days)if(stay.checkIn<=d.date&&d.date<=stay.checkOut)locked.add(d.date);
  }
  const days=trip.days.map((d,i)=>{
    if(d.custom?.length||d.agent?.note||trip.checked.includes('rail-'+d.date)||d.stops.some(id=>trip.checked.includes('book-'+id)||trip.visited?.includes(id)))locked.add(d.date);
    keepTiming(d.date,d.timing);
    const stay=staysAt(trip,i);
    const area=stay&&cities[d.city].hotels.find(h=>h.area===stay||h.example===stay)?.area;
    const chosen=trip.helper?.areas[d.date]??area;
    if(chosen&&cities[d.city].hotels.some(h=>h.area===chosen))areas[d.date]=chosen;
    return {city:d.city,stops:d.stops,edited:d.custom?.length||d.agent?.note?true:d.editedStops,hour:d.agent?.hour,startTime:d.agent?.startTime};
  });
  const {start,people=1,budget,pace,excluded=[],startTime,arrivalTime,departureTime,hotel}=p;
  return helperTripSchema.parse({kind:'city',plan:{start,people,budget,pace,excluded,startTime,arrivalTime,departureTime,hotel,...(p.dayTrip?{dayTrip:true}:{})},
    needs:{children:p.childAges?.length??trip.costs?.children??0,seniors:p.seniors??trip.costs?.seniors??0,
      lessWalking:!!p.mobility,wheelchair:p.mobility==='wheelchair',rain:!!trip.helper?.needs.rain,foodNeeds:p.foodNeeds??[],interests:p.interests},
    days,times,areas,lockedDates:trip.days.map(d=>d.date).filter(d=>locked.has(d)),
    mustSee:trip.mustSee??[],firstVisit:!!trip.firstVisit,fillGaps:!!trip.fillGaps});
}

// On reopening, replay locked days from the original schedule just as the
// day page does. Rebuild the public fields through the same allowlist. Never
// serialize a local helper record, addresses or nested baselines.
export function helperTrip(source:TripSource){
  const current=publicTrip(source);
  const saved=(source.kind==='city'?source.item.trip.helper:source.item.helper)?.frozen;
  if(!saved||!saved.dates.some(date=>current.lockedDates.includes(date)||date<chinaDate()))return current;
  const {base}=saved;
  if(source.kind==='city'&&'trip' in base){
    const prior=publicTrip({kind:'city',item:{...source.item,trip:base.trip,bookings:[]}});
    return helperTripSchema.parse({...current,baseline:{...prior,areas:base.areas??{}}});
  }
  if(source.kind==='region'&&'plan' in base){
    const prior=publicTrip({kind:'region',item:{plan:base.plan,done:[],updated:0,times:base.times}});
    const a=base.answers;
    return helperTripSchema.parse({...current,baseline:{...prior,areas:base.areas??{},dayPace:base.dayPace,
      needs:{...prior.needs,children:a?.childAges?.length??0,seniors:a?.seniors??0,foodNeeds:a?.foodNeeds??[],
        lessWalking:!!a?.mobility,wheelchair:a?.mobility==='wheelchair'}}});
  }
  return current;
}

// A selection or explicit trip question starts a saved-trip conversation.
// A general travel question and a new route request need no device record.
export function tripContext(row:Pick<HubTrip,'key'|'updated'>&TripSource|undefined,
  session:ChatSession,question:string,matchingRegion=false){
  const {source,proposal}=session;
  if(source&&(!row||source.key!==row.key||source.updated!==row.updated))return {stale:true} as const;
  if(!row||session.draft)return;
  const refersToTrip=/\b(?:my|our|this|the) (?:saved )?(?:trip|itinerary|route|plan)\b|\bday\s*\d+\b|第[一二三四五六七八九十\d]+天|(?:我的|这份|目前的)行程/i;
  const edit=/\b(?:skip|drop|replace|swap|reschedule|move|remove|replan|slow down|more relaxed|less walking|too tiring|change (?:the )?pace|add (?:a|one|another) (?:day|night))\b|(?:换到|挪到|移到|调换|互换|去掉|删掉|少走路|慢一点|放慢|轻松些|^安排轻松一点[。！!]?$|行程太累|重新规划|加一晚)|(?:周|星期|礼拜)[一二三四五六日天].{0,8}(?:雨|安排|去|换|改)|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b.{0,25}\brain/i;
  if(!source&&!(session.regional?matchingRegion:refersToTrip.test(question)||edit.test(question)))return;
  return {stale:false,source:{key:row.key,updated:row.updated},trip:proposal?.trip??session.alternativeBase??helperTrip(row)} as const;
}
