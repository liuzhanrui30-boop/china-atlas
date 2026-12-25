import {z} from 'zod';
import {cityIds,places,cities} from './catalog';
import {browseCities,regions} from './regions';
import {budgets,interests,paces} from './planner';
import {foodNeeds} from './travelPreferences';
import {isTrip} from './tripsStore';
import {validOrder,validRegionPreferences,isRegionId,regionalDays,localCurrency} from './regionPlan';
import {readVisits,matchingAddresses} from './regionStore';
import {readTiming,readDayTimes} from './dayTiming';
import {readBookings,maxBookings,bookingKinds} from './bookings';
import {categories,checkedBook,maxExpenses} from './spending';
import {isCurrency,readMoney,localCurrencies} from './money';
import {languages} from './quickTranslate';
import {findRoute} from './routeLookup';
import {documentReason,type Reason} from './backupText';
import blueprints from './regionRoutes.json';

// The same projection runs on the device and in both gateways. Zod objects
// discard unlisted keys locally. A gateway rejects ANY such difference.
export const kinds=['city','region','favourites','checklist','spending','settings'] as const;
export type Kind=typeof kinds[number];
export type Item={kind:Kind;id:string;payload:Record<string,unknown>};
export type Change={kind:Kind;id:string;revision:number;payload:Item['payload']|null};
export type Row=Change&{updated:number;deleted:boolean};
export type Snapshot={account:string;version:number;generation:number;enabled:boolean;notes:boolean;rows:Row[]};
export const itemKey=(v:Pick<Item,'kind'|'id'>)=>v.kind+'/'+v.id;
export function stable(v:unknown):string{
  return JSON.stringify(v,(_,value)=>value&&typeof value==='object'&&!Array.isArray(value)?
    Object.fromEntries(Object.keys(value).sort().map(k=>[k,value[k]])):value);
}
const same=(a:unknown,b:unknown)=>stable(a)===stable(b);
const unique=(a:unknown[])=>new Set(a).size===a.length;
const text=z.string(),int=z.int(),bool=z.boolean(),date=z.iso.date();
const code=text.regex(/^[a-z0-9._:-]{1,160}$/i);
const city=z.enum(cityIds),placeIds=new Set(places.map(p=>p.id));
const sight=text.refine(id=>placeIds.has(id));
const labels=new Set([...cityIds,...Object.keys(browseCities),...regions.flatMap(r=>r.cities)]);
const areas=new Set([...Object.values(cities).flatMap(c=>c.hotels.map(h=>h.area)),
  ...Object.values(blueprints).flatMap(b=>b.bases.map(v=>v.area))]);
const publicAreas=z.record(date,text.refine(v=>areas.has(v)));
const timing=z.record(text.regex(/^[a-z0-9:-]{1,80}$/i),z.object({
  at:int.optional(),minutes:int.optional(),first:bool.optional(),omitted:z.literal(true).optional()
})).refine(t=>same(t,readTiming(t)));
const times=z.record(date,timing);
const needs=z.object({children:int.min(0).max(20),seniors:int.min(0).max(20),lessWalking:bool,wheelchair:bool,
  rain:bool,interests:z.array(z.enum(interests)).max(4),foodNeeds:z.array(z.enum(foodNeeds)).max(4)});
const answers={childAges:z.array(int.min(0).max(17).nullable()).max(20).optional(),seniors:int.min(0).max(20).optional(),
  mobility:z.enum(['limited','wheelchair']).optional(),foodNeeds:z.array(z.enum(foodNeeds)).optional()};
const plan=z.object({id:text.refine(isRegionId),start:date,order:z.array(int),people:int,
  budget:z.enum(budgets),edges:z.enum(['smart','both','none']),relaxed:bool,extra:z.array(int)}).refine(validRegionPreferences);
const named={name:text.min(1).max(512).optional(),customName:z.literal(true).optional()};
const dayPace=z.enum(['Relaxed','Balanced']).optional();
const bookings=z.array(z.object({id:code,kind:z.enum(bookingKinds),date,time:text,end:text.optional(),overnight:z.literal(true).optional(),
  title:text,address:text.optional(),dayKey:text,done:z.literal(true).optional()})).max(maxBookings)
  .refine(list=>{
    if(readBookings(list).length===list.length)return true;
    checkText(list);
    return false;
  });
const addressBook=z.record(text.regex(/^\d+\/\d{4}-\d\d-\d\d\/\d{4}-\d\d-\d\d$/),text.min(1).max(320));
const flag=bool.optional();
function cityFields(notes:boolean){
  const preferences=z.object({start:date,days:int,cities:z.array(city),arrival:city,departure:city,budget:z.enum(budgets),
    pace:z.enum(paces),interests:z.array(z.enum(interests)),people:int.optional(),allocation:z.array(int).optional(),dayTrip:flag,
    excluded:z.array(sight).optional(),...answers,startTime:text.optional(),arrivalTime:text.optional(),departureTime:text.optional(),
    hotel:z.enum(budgets).optional(),flexible:flag,month:text.optional(),
    defaults:z.array(z.enum(['party','pace','budget','arrival','departure'])).optional(),
    ...(notes?{arrivalPoint:text.optional(),departurePoint:text.optional()}:{})});
  const days=z.array(z.object({date,city,stops:z.array(sight),kind:z.enum(['explore','arrival','departure','rail']),
    rail:z.object({from:city,to:city,leaving:text.max(180),arriving:text.max(180),estimate:text.max(180),long:flag,compareFlights:flag,ferry:flag,sameDayReturn:flag}).optional(),
    timing:timing.optional(),editedStops:flag,agent:z.object({hour:int.min(0).max(23),original:z.array(sight),
      startTime:text.optional(),...(notes?{note:text.optional()}:{})}).optional(),
    ...(notes?{custom:z.array(z.object({id:code,title:text,note:text.optional()})).optional()}:{})})).max(30);
  return {preferences,days,firstVisit:flag,fillGaps:flag,mustSee:z.array(sight).optional(),visited:z.array(sight).optional(),
    costs:z.object({children:int.optional(),seniors:int.optional(),intercity:int,tickets:int,other:int,lodging:int.optional(),
      rooms:int.optional(),fixed:z.array(z.enum(['lodging','intercity','tickets'])).optional()}).optional(),
    ...(notes?{stays:z.record(text.regex(/^[a-z]+(?:-return)?(?:-[12])?$/),text).optional()}:{})};
}
const validCity=(v:object)=>isTrip({...v,checked:[]});
const frozenCity=z.object({trip:z.object({...cityFields(false),checked:z.array(code)}).refine(validCity),
  areas:publicAreas.optional(),valuePlan:flag});
const frozenRegion=z.object({plan,times:times.optional(),areas:publicAreas.optional(),answers:z.object(answers).optional(),dayPace});
function schedule(base:typeof frozenCity|typeof frozenRegion){
  return z.object({needs,areas:publicAreas,dayPace,valuePlan:flag,
    frozen:z.object({dates:z.array(date).max(30),base}).optional()}).optional();
}
const money=z.object({currency:text.refine(isCurrency).optional(),custom:z.record(text,z.number())})
  .refine(v=>same(v.custom,readMoney(v).custom));
function schemas(notes:boolean){
  return {
    city:z.object({...named,name:text.min(1).max(512),trip:z.object({...cityFields(notes),helper:schedule(frozenCity)}).refine(validCity),
      ...(notes?{bookings:bookings.optional()}:{})}),
    region:z.object({...named,plan,visits:z.array(text).optional(),times:times.optional(),helper:schedule(frozenRegion),
      ...(notes?{bookings:bookings.optional(),addresses:addressBook.optional(),retainedAddresses:addressBook.optional()}:{})})
      .refine(v=>validRegionPreferences(v.plan)&&(!v.visits||same(v.visits,readVisits(v.plan,v.visits)))&&
        (!v.times||!Object.keys(v.times).length||same(v.times,readDayTimes(v.times,regionalDays(v.plan).map(d=>d.date))))&&
        (!v.addresses||same(v.addresses,matchingAddresses(v.plan,v.addresses as Record<string,string>)))),
    picks:z.object({...named,picks:z.array(int).refine(validOrder)}),
    favourites:z.object({...named,cities:z.array(text.refine(id=>labels.has(id))).refine(unique),
      places:z.array(sight).refine(unique),routes:z.array(text.refine(id=>!!findRoute(id)||
        id.startsWith('region-')&&isRegionId(id.slice(7)))).refine(unique)}),
    checklist:z.object({checked:z.array(code).refine(unique)}),
    spending:z.object({currency:z.enum(localCurrencies),limit:int.optional(),entries:z.array(z.object({
      id:code,date,category:z.enum(categories),payer:int,members:z.array(int),amount:int,
      original:z.object({amount:int,currency:text.refine(isCurrency),source:text}).optional(),
      ...(notes?{title:text.optional()}:{})})).max(maxExpenses)}).refine(v=>{
        const {currency,...book}=v;
        try{return !!checkedBook(book as import('./spending').SpendBook,currency)}
        catch{checkText(book.entries);return false}
      }),
    settings:z.object({...named,language:z.enum(['en','zh']).optional(),appearance:z.enum(['light','dark','system']).optional(),
      translate:text.refine(v=>Object.hasOwn(languages,v)).optional(),money:money.optional()})
  };
}
const basic=schemas(false),full=schemas(true);
const cityId=/^[a-zA-Z0-9_-]{1,100}$/;
export function validId(kind:Kind,id:string):boolean{
  if(typeof id!=='string'||id.length>115)return false;
  if(kind==='city')return cityId.test(id);
  if(kind==='spending'||kind==='checklist'){
    const [parent,key,extra]=id.split('/');
    return !extra&&id===parent+'/'+key&&!!key&&(parent==='city'||parent==='region'&&!key.startsWith('picks-'))&&validId(parent,key);
  }
  const [base,copy,...rest]=id.split('~');
  if(rest.length||copy!==undefined&&!/^[a-z0-9-]{8,64}$/.test(copy))return false;
  return kind==='region'?isRegionId(base?.replace(/^picks-/,'')):base==='main'&&(kind==='settings'||kind==='favourites');
}

// No document field exists in any schema. Also decline likely identifiers
// embedded in allowed prose. Do this before sending and again on receipt.
export class DocumentError extends Error{
  constructor(readonly reason:Reason){super('document')}
}

// Previously accepted prose might now be refused. An existing account must
// still be able to remove its private fields. Only use this for the basic
// projection of an already stored row, never to accept a new upload.
export function withoutNotes(kind:Kind,id:string,stored:unknown):Item['payload']{
  return basic[kind==='region'&&id.startsWith('picks-')?'picks':kind].parse(stored);
}
type Destination='backup'|'carry';
function checkText(value:unknown,destination:Destination='backup'){
  if(typeof value==='string'){
    const reason=documentReason(value);
    if(reason&&(destination==='backup'||reason==='private'))throw new DocumentError(reason);
  }else if(value&&typeof value==='object')for(const v of Object.values(value))checkText(v,destination);
}

export function project(kind:Kind,id:string,raw:unknown,notes:boolean,strict=false):Item['payload']{
  return projectRecord(kind,id,raw,notes,strict,'backup');
}

// The two consented browser tabs can preserve notes that backup must skip.
// Both directions still validate the full schema and reject credential text.
export function projectForCarry({kind,id,payload}:Item,strict:boolean):Item['payload']{
  return projectRecord(kind,id,payload,true,strict,'carry');
}

function projectRecord(kind:Kind,id:string,raw:unknown,notes:boolean,strict:boolean,destination:Destination):Item['payload']{
  if(!validId(kind,id))throw Error('id');
  checkText(id,destination);
  const schema=(notes?full:basic)[kind==='region'&&id.startsWith('picks-')?'picks':kind];
  const out=schema.parse(raw) as Record<string,unknown>;
  if(strict&&!same(out,raw))throw Error('field');
  if((kind==='settings'||kind==='favourites'||kind==='region'&&id.startsWith('picks-'))&&!id.includes('~')&&
     ('name' in out||'customName' in out))throw Error('field');
  if(kind==='region'&&'plan' in out&&(out.plan as {id:string}).id!==id.split('~')[0])throw Error('region');
  if(kind==='spending'){
    const region=id.split('/')[1]!.split('~')[0];
    if(out.currency!==(id.startsWith('region/')&&isRegionId(region)?localCurrency(region):'CNY'))throw Error('currency');
  }
  if(kind==='checklist'){
    // Task IDs can concatenate hotel and departure dates. Validate the task
    // identifier separately from prose so those dates aren't payment numbers.
    for(const key of out.checked as string[]){
      if(!/^[a-z][a-z0-9-]*$/i.test(key)||/^[a-z]{1,2}\d{7,9}$/i.test(key))throw Error('task');
    }
  }else checkText(out,destination);
  return out;
}
