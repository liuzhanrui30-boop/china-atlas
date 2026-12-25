import {readBook,checkedBook,type SpendBook} from './spending';
import {localCurrency,isRegionId,validRegionPreferences,regionalDays,regionalStays,type RegionalStay,type RegionalPreferences,type RegionId} from './regionPlan';
import {readBookings,validatedBookings,type Booking} from './bookings';
import type {DayTimes} from './dayTiming';
import {completedFor} from './regionTasks';
import {read,write} from './storage';
import {retain} from './localFields';

export type LocalAddresses=Record<string,string>;
export type RegionRecord={name?:string;customName?:boolean;helper?:import('./savedSchedule').SavedSchedule;retainedAddresses?:LocalAddresses;plan:RegionalPreferences;done:string[];updated:number;addresses?:LocalAddresses;bookings?:Booking[];visits?:string[];spending?:SpendBook;times?:unknown};
export function readVisits(plan:RegionalPreferences,raw:unknown){
  if(!Array.isArray(raw))return [];
  const valid=new Set(regionalDays(plan).flatMap(d=>d.picks.map(i=>d.date+'/'+i)));
  return [...new Set(raw.slice(0,4).filter((v):v is string=>typeof v==='string'&&valid.has(v)))];
}
export function addressKey(stay:RegionalStay){return [stay.base,stay.checkIn,stay.checkOut].join('/');}
// A personal address belongs only to an exact stay. In particular two visits
// to the same city must not share a hotel by accident.
export function matchingAddresses(plan:RegionalPreferences,values?:LocalAddresses){
  const kept:LocalAddresses={};
  for(const s of regionalStays(regionalDays(plan))){
    const key=addressKey(s);
    const line=values?.[key];
    if(typeof line==='string'&&line.trim()&&line.length<=320)kept[key]=line.trim();
  }
  return kept;
}
// Resolve only a single, unambiguous night. Never guess between two saved plans.
export function hotelTonight(records:RegionRecord[],date:string,cityNight?:{address?:string}){
  const matches=records.flatMap(({plan,addresses})=>{
    if(plan.start>date)return [];
    const stay=regionalStays(regionalDays(plan)).find(s=>s.checkIn<=date&&date<s.checkOut);
    return stay?[addresses?.[addressKey(stay)]]:[];
  });
  if(cityNight)matches.push(cityNight.address);
  return matches.length===1?matches[0]:undefined;
}
export class RegionalConflict extends Error{}
export type RegionPlans=Partial<Record<RegionId,RegionRecord>>;
export const regionPlanKey='region-plans-v1';
export function readRegionPlans():RegionPlans{
  return loadPlans(true).plans;
}
function localName(record?:RegionRecord){
  return typeof record?.name==='string'&&record.name.trim()?
    {name:record.name,...(record.customName===true?{customName:true}:{})}:{};
}
function loadPlans(tolerateFailure:boolean){
  const out:RegionPlans={};
  let raw:RegionPlans={};
  try{
    raw=JSON.parse(read(regionPlanKey)??'{}');
    if(!raw||typeof raw!=='object'||Array.isArray(raw))throw new Error('Invalid trip data');
    for(const [id,r] of Object.entries(raw) as [string,RegionRecord][]){
      if(!isRegionId(id)||!validRegionPreferences(r?.plan)||r.plan.id!==id)continue;
      const done=Array.isArray(r.done)?completedFor(r.plan,r.done.slice(0,20)):[];
      const bookings=readBookings(r.bookings);
      const visits=readVisits(r.plan,r.visits);
      const book=readBook(r.spending,localCurrency(id));
      // Keep local timing data opaque until the regional itinerary is opened.
      // Discover reads this index, but never needs to build dates for edits.
      const times=r.times;
      out[id]={...localName(r),...(r.helper?{helper:r.helper}:{}),...(r.retainedAddresses?{retainedAddresses:r.retainedAddresses}:{}),...(times?{times}:{}),...(book.limit||book.entries.length?{spending:book}:{}),...(visits.length?{visits}:{}),...(bookings.length?{bookings}:{}),plan:r.plan,done,addresses:matchingAddresses(r.plan,r.addresses),updated:Number.isSafeInteger(r.updated)?r.updated:0};
    }
  }catch(err){if(!tolerateFailure)throw err;}
  return {plans:out,raw};
}
// Rewrite only the selected region. Keep newer sibling routes and fields
// on disk, but never carry an address over to a different stay.
function writeRegion({plans,raw}:ReturnType<typeof loadPlans>,id:RegionId,next?:RegionRecord){
  const prior=plans[id];
  if(Object.hasOwn(raw,id)&&!prior)throw new RegionalConflict();
  if(next){
    const old=raw[id];
    raw[id]=old?retain(next,{...old,addresses:prior?.addresses},prior,true) as RegionRecord:next;
  }else delete raw[id];
  write(regionPlanKey,JSON.stringify(raw));
}
export function saveRegionPlan(plan:RegionalPreferences,done:string[],options?:{expected:number|null;addresses?:LocalAddresses;bookings?:Booking[];visits?:string[];spending?:SpendBook;times?:DayTimes}){
  if(!validRegionPreferences(plan))throw new Error('Invalid regional route');
  const store=loadPlans(false);
  const prior=store.plans[plan.id];
  if(options&&(prior?.updated??null)!==options.expected)throw new RegionalConflict();
  const addresses=matchingAddresses(plan,options?.addresses??prior?.addresses);
  const bookings=validatedBookings(options?.bookings??prior?.bookings??[]);
  const visits=readVisits(plan,options?.visits??prior?.visits);
  const spending=checkedBook(options?.spending??prior?.spending??{entries:[]},localCurrency(plan.id));
  const times=options?.times
    ? (Object.keys(options.times).length?options.times:undefined)
    : (prior?.times&&regionFragment(prior.plan)===regionFragment(plan)?prior.times:undefined);
  const helper=prior?.helper&&regionFragment(prior.plan)===regionFragment(plan)?prior.helper:undefined;
  const next={...localName(prior),...(helper?{helper}:{}),...(prior?.retainedAddresses?{retainedAddresses:prior.retainedAddresses}:{}),...(times?{times}:{}),...(spending?{spending}:{}),...(visits.length?{visits}:{}),...(bookings.length?{bookings}:{}),plan,done:completedFor(plan,done),addresses,updated:Math.max(Date.now(),(prior?.updated??0)+1)};
  writeRegion(store,plan.id,next);
  return next;
}
// Apply and Undo replace exactly one checked record, leaving all other
// routes alone. Undo also restores the original revision and private fields.
export function replaceRegionRecord(item:RegionRecord,expected:number){
  const store=loadPlans(false),id=item.plan.id;
  if(!validRegionPreferences(item.plan)||store.plans[id]?.updated!==expected)throw new RegionalConflict();
  writeRegion(store,id,item);
}
export function removeRegionPlan(id:RegionId,expected?:number){
  const store=loadPlans(false);
  if(expected!==undefined&&store.plans[id]?.updated!==expected)throw new RegionalConflict();
  writeRegion(store,id);
}

// An allowlisted, bounded fragment. Excludes done flags, account details,
// browsing history, booking references and URLs from the current session.
export function regionFragment(p:RegionalPreferences){
  return '#journey='+[1,p.id,p.start,p.order.join(''),p.people,p.budget,p.edges,p.relaxed?1:0,p.extra.join('')].join('.');
}
export function readRegionFragment(hash:string,id:RegionId):RegionalPreferences|undefined{
  if(hash.length>96||!hash.startsWith('#journey=1.'))return;
  const fields=hash.slice(9).split('.');
  if(fields.length!==9||fields[1]!==id||!/^([0-3]{1,4})$/.test(fields[3]!)||!/^[0-3]{0,29}$/.test(fields[8]!))return;
  const candidate={id,start:fields[2],order:fields[3]!.split('').map(Number),people:Number(fields[4]),budget:fields[5],
    edges:fields[6],relaxed:fields[7]==='1',extra:fields[8]!.split('').map(Number)};
  if(!validRegionPreferences(candidate)||regionFragment(candidate)!==hash)return;
  return candidate;
}
