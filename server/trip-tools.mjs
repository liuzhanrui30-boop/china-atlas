import {z} from 'zod';
import {cityIds,places} from '../src/catalog.ts';
import {indoors} from '../src/dayLocal.ts';
import {cityPreferences,helperAreas,helperTripSchema,proposalSchema} from '../src/helperTrip.ts';
import {hotelStays} from '../src/overnights.ts';
import {addStopToDay,budgets,buildTrip,chinaDate,interests,openOn,paces} from '../src/planner.ts';
import {changeFreeDay,fewerMoves,regionalDays,regionalGuide,validRegionPreferences} from '../src/regionPlan.ts';
import {foodNeeds} from '../src/travelPreferences.ts';
import {byId,checkRegionalSights,checkSight,TripConflict} from './knowledge.mjs';
import {changes,daysOf,protectedDate,readDay,readTrip,same,sourceFor,timelines} from './trip-view.mjs';

const day=z.int().min(1).max(30),id=z.string().regex(/^[a-z0-9-]{1,70}$/);
const position=z.int().min(1).max(20).optional();
const city=z.string().regex(/^[a-z]+(?::\d+)?$/).describe('City ID, or regional city key from read_trip.');
const preferences={interests:z.array(z.enum(interests)).max(4).optional(),budget:z.enum(budgets).optional(),
  foodNeeds:z.array(z.enum(foodNeeds)).max(4).optional(),children:z.int().min(0).max(19).optional(),
  lessWalking:z.boolean().optional(),rain:z.boolean().optional(),pace:z.enum(paces).optional()};
const specs={
  read_trip:['Read the saved route, locked dates, stop IDs, regional cities and hotel area choices.',{}],
  read_day:['Read one day including the real local timeline, notices, conflicts and stop options.',{day}],
  move_stop:['Move a stop to a day and/or position. Regional position is in route order.',{day,id,toDay:day.optional(),position}],
  add_stop:['Add an available stop. Regional position is in route order.',{day,id,position}],
  remove_stop:['Remove one stop from the specified day.',{day,id}],
  replace_stop:['Replace one stop with another ID.',{day,id,with:id}],
  change_time:['Set a local HH:MM start for a stop or editable timeline row. Omit id for the first activity.',{
    day,id:z.string().max(80).optional(),time:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)}],
  change_length:['Change the duration of a stop or editable timeline row.',{day,id:z.string().max(80),minutes:z.int().min(5).max(720)}],
  change_pace:['Set pace. A regional route supports Relaxed or Balanced.',{pace:z.enum(paces)}],
  change_dates:['Shift the trip to a new start, keeping the route.',{start:z.iso.date()}],
  add_night:['Add a free day after a day in this city. In a region use a visit or free day.',{day}],
  remove_night:['Remove this day. In a region choose a free day.',{day}],
  add_city:['Add a city at the end or after a day. A regional city must be in the same guide.',{
    city,afterDay:day.optional(),days:z.int().min(1).max(30).optional()}],
  remove_city:['Remove a city and its visits.',{city}],
  change_hotel_area:['Change a stay to an exact public area from read_trip. Never use a hotel address.',{
    day,area:z.string().max(100)}],
  replan_day:['Plan the specified day again. Retain all other days and protected visits. Use explicit preferences only.',{day,...preferences}],
  replan_trip:['Plan again from these preferences. Keep locked dates and required visits.',preferences]
};
const schemas=Object.fromEntries(Object.entries(specs).map(([name,[,shape]])=>[name,z.strictObject(shape)]));
export const savedTools=tool=>Object.entries(specs).map(([name,[description]])=>tool(name,description,schemas[name]));
const deny=(lang,en,zh)=>{throw new TripConflict(lang==='zh'?zh:en)};
const requireFit=(ok,lang)=>{if(!ok)deny(lang,'That change does not fit the route or available time. Could you choose another day or stop?',
  '路线或时间不合适。可以换一天或换个景点吗？')};
const insert=(array,value,at,lang)=>{
  requireFit(at>=0&&at<=array.length,lang);
  array.splice(at,0,value);
};
function setPace(t,pace,lang){
  if(t.kind==='city')t.plan.pace=pace;
  else{
    requireFit(pace!=='Full',lang);
    t.plan.relaxed=pace==='Relaxed';
  }
}
function editCity(t,name,args,index,lang){
  const {days}=t,{city,id,position}=args;
  if(name==='add_city'){
    requireFit(cityIds.includes(city)&&!days.some(d=>d.city===city),lang);
    const round=days.some(d=>d.city!==days[0].city)&&days[0].city===days.at(-1).city;
    const at=args.afterDay??(round?days.findLastIndex(d=>d.city!==days[0].city)+1:days.length);
    requireFit(at<=days.length,lang);
    const added=Array.from({length:args.days??2},()=>({city,stops:[]}));
    days.splice(at,0,...added);
    const reserved=days.flatMap((d,i)=>added.includes(d)?[]:[i]);
    const built=buildTrip(cityPreferences(t),places,[],reserved,days.flatMap(d=>d.stops));
    added.forEach((d,i)=>{d.stops=built.days[at+i].stops});
  }else if(name==='remove_city'){
    const kept=days.filter(d=>d.city!==city);
    requireFit(kept.length&&kept.length!==days.length,lang);
    t.days=kept;
  }else if(name==='add_night'){
    const at=index===days.length-1&&index&&days[index-1].city===days[index].city?index:index+1;
    days.splice(at,0,{city:days[index].city,stops:[],edited:true});
  }else if(name==='remove_night'){
    requireFit(days.filter(d=>d.city===days[index].city).length>1,lang);
    days.splice(index,1);
  }else{
    const from=days[index],dest=name==='move_stop'&&args.toDay?days[args.toDay-1]:from;
    requireFit(dest,lang);
    const at=from.stops.indexOf(id);
    if(name!=='add_stop'){
      requireFit(at>=0,lang);
      from.stops.splice(at,1);
    }
    if(name!=='remove_stop'){
      const where=name==='replace_stop'?at:position===undefined?dest.stops.length:position-1;
      insert(dest.stops,name==='replace_stop'?args.with:id,where,lang);
    }
    from.edited=dest.edited=true;
  }
}

function editRegion(t,name,args,index,lang){
  const {plan:p}=t,{order}=p,days=regionalDays(p),{stops}=regionalGuide(p.id);
  const pick=id=>{const n=stops.findIndex(s=>s.key===id);requireFit(n>=0,lang);return n};
  function replace(n,other){
    order.splice(order.indexOf(n),1,other);
    p.extra=p.extra.map(i=>i===n?other:i);
  }
  const drop=indices=>{
    p.order=order.filter(i=>!indices.includes(i));
    p.extra=p.extra.filter(i=>!indices.includes(i));
    requireFit(p.order.length&&p.order.length!==order.length,lang);
  };
  if(name==='add_night'||name==='remove_night'){
    const next=changeFreeDay(p,index,name==='add_night'?1:-1);
    requireFit(next,lang);
    t.plan=next;
  }else if(name==='add_city'||name==='remove_city'){
    const options=stops.flatMap((s,i)=>p.id+':'+s.base===args.city?[i]:[]);
    requireFit(options.length,lang);
    if(name==='remove_city')drop(options);
    else{
      requireFit(!order.some(i=>options.includes(i))&&(!args.afterDay||args.afterDay<=days.length),lang);
      const at=args.afterDay?days.slice(0,args.afterDay).flatMap(d=>d.picks).length:order.length;
      insert(order,options[0],at,lang);
      for(let n=1;n<(args.days??1);n++)p.extra.push(options[0]);
    }
  }else{
    const n=pick(args.id);
    if(name!=='add_stop')requireFit(days[index].picks.includes(n),lang);
    if(name==='remove_stop')drop([n]);
    if(name==='replace_stop')replace(n,pick(args.with));
    if(name==='move_stop'||name==='add_stop'){
      const target=(args.toDay??args.day)-1;
      requireFit(days[target],lang);
      const offset=days.slice(0,target).flatMap(d=>d.picks).length;
      if(name==='move_stop')order.splice(order.indexOf(n),1);
      const at=args.position===undefined?Math.min(offset,order.length):args.position-1;
      insert(order,n,at,lang);
    }
  }
  requireFit(validRegionPreferences(t.plan),lang);
  if(args.toDay)requireFit(regionalDays(t.plan)[args.toDay-1]?.picks.includes(pick(args.id)),lang);
}

// Keep edits attached to the same day after a date or route change. Dates
// protected by a booking never move, including across a removal or a transfer.
function align(t,before,oldDays,originalRows){
  const next=daysOf(t),used=new Set();
  const times={},areas={};
  for(const [i,d] of next.entries()){
    let from;
    if(t.kind==='city')from=originalRows.indexOf(t.days[i]);
    else{
      const matches=a=>a.kind===d.kind&&a.city===d.city&&a.from===d.from;
      from=oldDays.findIndex((a,j)=>!used.has(j)&&matches(a)&&same(a.stops,d.stops));
      if(from<0&&oldDays[i]&&matches(oldDays[i])&&!used.has(i))from=i;
    }
    if(from<0)continue;
    used.add(from);
    const old=oldDays[from],date=old.date;
    if(before.areas[date])areas[d.date]=before.areas[date];
    for(const [key,value] of Object.entries(before.times[date]??{})){
      const stop=key.split(':')[1];
      if(stop&&old.stops.includes(stop)&&!d.stops.includes(stop))continue;
      (times[d.date]??={})[key]=value;
    }
  }
  // A visit moved across days keeps its saved start and duration. The
  // timeline check below rejects the move if that time is no longer feasible.
  for(const old of oldDays){
    for(const stop of old.stops){
      const key='visit:'+stop,value=before.times[old.date]?.[key];
      if(!value)continue;
      const dest=next.find(d=>d.stops.includes(stop));
      if(dest)(times[dest.date]??={})[key]=value;
    }
  }
  t.times=times;t.areas=areas;
}

function replan(t,args,index,lang){
  const {day,pace,budget,...patch}=args;
  Object.assign(t.needs,patch);
  if(budget)t.plan.budget=budget;
  if(pace)setPace(t,pace,lang);
  else if(t.needs.lessWalking||t.needs.children)setPace(t,'Relaxed',lang);
  const n=t.needs;
  const keep=(d,i)=>day&&i!==index||protectedDate(t,d.date);
  if(t.kind==='city'){
    const locked=daysOf(t).flatMap((d,i)=>keep(d,i)?[i]:[]);
    const reserved=locked.flatMap(i=>t.days[i].stops);
    const pool=places.filter(p=>t.mustSee.includes(p.id)||(n.rain?indoors(p):
      !day||!args.interests?.length||args.interests.includes(p.interest)));
    const rebuilt=buildTrip(cityPreferences(t),pool,t.mustSee,locked,reserved);
    for(const [i,d] of t.days.entries()){
      if(locked.includes(i))continue;
      const stops=rebuilt.days[i].stops;
      if(day&&!stops.length&&d.stops.length&&n.rain)deny(lang,'No suitable indoor stop fits. Could you keep this day free?',
        '当天没有合适的室内景点。可以留作自由活动吗？');
      if(day&&args.interests?.length&&!stops.length&&d.stops.length)requireFit(false,lang);
      d.stops=stops;
      d.edited=true;
    }
    if(n.rain&&!rebuilt.days.some(d=>d.stops.some(id=>indoors(byId.get(id)))))
      deny(lang,'No indoor visit fits these dates. Could you change the dates or keep a free day?',
        '这些日期没有合适的室内景点。可以调整日期或留一天自由活动吗？');
  }else{
    const {plan:p}=t,{stops}=regionalGuide(p.id);
    const days=regionalDays(p);
    const score=s=>{
      const tags=[s.partner?.interest];
      return (n.rain&&s.key.endsWith('3')?20:0)+(n.lessWalking||n.children?s.type==='m'?-5:1:0)+
        n.interests.filter(v=>tags.includes(v)||s.key.endsWith('3')&&v==='History'||s.type==='m'&&v==='Nature').length*3;
    };
    for(const [i,d] of days.entries()){
      if(keep(d,i))continue;
      for(const current of d.picks){
        const stop=stops[current];
        if(t.mustSee.includes(stop.key))continue;
        const better=stops.map((s,j)=>({s,j})).filter(({s,j})=>!p.order.includes(j)&&s.base===stop.base&&
          score(s)>score(stop)&&(!s.partner||openOn(s.partner,d.date))).sort((a,b)=>score(b.s)-score(a.s))[0];
        if(better){
          p.order[p.order.indexOf(current)]=better.j;
          p.extra=p.extra.map(j=>j===current?better.j:j);
        }
      }
    }
    if(!day&&n.lessWalking)t.plan=fewerMoves(p)??p;
    if(n.rain&&(day?!regionalDays(t.plan)[index]?.picks.includes(3):!t.plan.order.includes(3)))
      deny(lang,'There is no available indoor visit here. Would you like a free day instead?',
        '这里没有可安排的室内景点。要改为自由活动吗？');
  }
}

function locks(before,t,oldDays,days,lang){
  const conflict=()=>deny(lang,'This would change a day with a booking, a private plan or a past visit. Which other day works?',
    '这样会改动已有预订、私人安排或已过去的日期。可以换一天吗？');
  for(const old of oldDays){
    if(!protectedDate(before,old.date))continue;
    const date=old.date,d=days.find(d=>d.date===date);
    if(!same(old,d)||before.areas[date]!==t.areas[date]||!same(before.times[date],t.times[date]))conflict();
  }
  if(oldDays.some(d=>protectedDate(before,d.date))&&(!same(t.needs,before.needs)||t.plan.budget!==before.plan.budget||
    t.plan.pace!==before.plan.pace||t.plan.relaxed!==before.plan.relaxed))conflict();
}

async function validate(before,t,oldDays,lang,edit){
  const days=daysOf(t);
  locks(before,t,oldDays,days,lang);
  requireFit(t.plan.start>=chinaDate()||t.plan.start===before.plan.start,lang);
  const ids=days.flatMap(d=>d.stops);
  if(t.mustSee.some(id=>!ids.includes(id)))deny(lang,'That would remove a must-see. Which other stop can change?',
    '这样会移除必去景点。可以改动哪个其他景点？');
  requireFit(ids.length===new Set(ids).size,lang);
  if(t.kind==='region')checkRegionalSights(t.plan,lang);
  else for(const [i,d] of days.entries()){
    for(const id of d.stops){
      requireFit(byId.get(id)?.city===d.city&&!t.plan.excluded.includes(id),lang);
      checkSight(id,d.date,lang);
    }
    if(same(d.stops,oldDays[i]?.stops)&&d.kind===oldDays[i]?.kind)continue;
    let {trip}=sourceFor(t);
    trip.days[i].stops=[];
    for(const id of d.stops){
      const next=addStopToDay(trip,i,id);
      requireFit(next!==trip,lang);
      trip=next;
    }
  }
  helperTripSchema.parse(t);
  const views=(await timelines(t,days.length-1))(lang);
  for(const [i,view] of views.entries()){
    const d=days[i];
    if(protectedDate(before,d.date))continue;
    if(view.conflicts.length)throw new TripConflict(view.conflicts[0].message+(lang==='zh'?' 可以调整时间吗？':' Could you choose another time?'));
    if(edit&&edit.date===d.date){
      const row=view.items.find(r=>r.id===edit.id);
      requireFit(row&&!row.fixed&&(edit.at===undefined||row.start===edit.at)&&
        (edit.minutes===undefined||(row.visitMinutes??row.end-row.start)===edit.minutes),lang);
    }
  }
}

// Model calls are commands only. Reconstruct every proposal locally from the
// previous verified snapshot. No tool accepts an arbitrary replacement trip.
export async function savedTool(before,name,input,lang='en'){
  if(!Object.hasOwn(schemas,name))throw Error('Use a saved-trip tool.');
  const args=schemas[name].parse(input),index=(args.day??1)-1;
  if(name==='read_trip')return readTrip(before,lang);
  if(name==='read_day')return readDay(before,index,lang);
  const t=structuredClone(before),oldDays=daysOf(before),d=oldDays[index];
  requireFit(d,lang);
  const rows=t.days?.slice();
  let edit;
  switch(name){
    case 'change_dates': t.plan.start=args.start;break;
    case 'change_pace':setPace(t,args.pace,lang);break;
    case 'change_hotel_area':{
      requireFit(helperAreas(t,index).includes(args.area),lang);
      if(t.kind==='city'){
        const stay=hotelStays(sourceFor(t).trip).find(s=>s.first<=index&&s.last>=index);
        requireFit(stay?.nights,lang);
        for(let i=stay.first;i<=stay.last;i++)t.areas[oldDays[i].date]=args.area;
      }else{
        let first=index;
        while(first>0&&oldDays[first-1].city===d.city)first--;
        requireFit(first<oldDays.length-1,lang);
        for(let i=first;oldDays[i]?.city===d.city;i++)t.areas[oldDays[i].date]=args.area;
      }
      break;
    }
    case 'change_time':
    case 'change_length':{
      const {timeline}=await readDay(t,index,lang);
      const row=args.id?timeline.find(r=>r.id===args.id||r.id==='visit:'+args.id):
        timeline.find(r=>!r.fixed&&r.kind==='visit')??timeline.find(r=>!r.fixed);
      requireFit(row&&!row.fixed,lang);
      const [h,m]=args.time?.split(':').map(Number)??[];
      const value=args.time?{at:h*60+m}:{minutes:args.minutes};
      edit={date:d.date,id:row.id,...value};
      const times=t.times[d.date]??={};
      times[row.id]={...times[row.id],...value};
      break;
    }
    case 'replan_trip':replan(t,args,index,lang);break;
    case 'replan_day':{
      replan(t,args,index,lang);
      // A one-day preference must never shift the rest of the route.
      t.needs=structuredClone(before.needs);
      t.plan.budget=before.plan.budget;
      if(t.kind==='city')t.plan.pace=before.plan.pace;
      else t.plan.relaxed=before.plan.relaxed;
      const next=daysOf(t);
      requireFit(next.length===oldDays.length&&oldDays.every((d,i)=>i===index||same(d,next[i])),lang);
      break;
    }
    default:
      if(t.kind==='city')editCity(t,name,args,index,lang);
      else editRegion(t,name,args,index,lang);
  }
  if(!edit&&name!=='change_hotel_area'){
    requireFit(t.kind==='region'?validRegionPreferences(t.plan):t.days.length>0&&t.days.length<=30,lang);
    align(t,before,oldDays,rows);
  }
  await validate(before,t,oldDays,lang,edit);
  return proposalSchema.parse({trip:t,changes:changes(before,t,lang)});
}
