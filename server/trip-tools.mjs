import {z} from 'zod';
import {cityIds,places} from '../src/catalog.ts';
import {keepFreeOutings,relax} from './pace.mjs';
import {repairVisits} from './visit-repair.mjs';
import {planRain} from './rain.mjs';
import {cityPreferences,helperAreas,proposalSchema} from '../src/helperTrip.ts';
import {hotelStays} from '../src/overnights.ts';
import {budgets,buildTrip,interests,openOn,paces} from '../src/planner.ts';
import {changeFreeDay,fewerMoves,regionalDays,regionalGuide,validRegionPreferences,visitName} from '../src/regionPlan.ts';
import {explicitSights} from '../src/requestRules.ts';
import {signatures} from '../src/signatures.ts';
import {foodNeeds} from '../src/travelPreferences.ts';
import {toChinese} from '../src/language.ts';
import {byId,checkSight,TripConflict} from './knowledge.mjs';
import {fitDaylight} from './full-days.mjs';
import {localInterest,planCityDays,savedPriorities} from './replan.mjs';
import {fitDeparture,keepShortVisits,nearbyBreaks,shortenVisits} from './walking.mjs';
import {deny,keepBookedDays,requireFit,validate} from './trip-validation.mjs';
import {resolveDays,weekReferences} from './weekdays.mjs';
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
  add_night:['Add a night after a day in this city. Set free only for an explicit free day.',{day,free:z.boolean().optional()}],
  swap_days:['Exchange two visit schedules together. Use day numbers from read_trip.',{day,otherDay:day}],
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
const insert=(array,value,at,lang)=>{
  requireFit(at>=0&&at<=array.length,lang);
  array.splice(at,0,value);
};
function setPace(t,pace,lang){
  if(t.kind==='city')t.plan.pace=pace;
  else{
    requireFit(pace!=='Full',lang);
    const relaxed=pace==='Relaxed',days=daysOf(t);
    // On some regional routes switching the plan flag splits a paired
    // visit into two days. Slow the timetable without shifting bookings.
    if(days.some(d=>protectedDate(t,d.date))&&!same(days,daysOf({...t,plan:{...t.plan,relaxed}})))
      t.dayPace=pace;
    else{t.plan.relaxed=relaxed;delete t.dayPace}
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
    if(name==='add_night'&&!args.free){
      const at=days.slice(0,index+1).flatMap(d=>d.picks).length;
      for(const [j,s] of stops.entries()){
        if(order.includes(j)||s.base!==days[index].end)continue;
        const trial=structuredClone(p);
        trial.order.splice(at,0,j);
        const next=regionalDays(trial);
        if(next.length!==days.length+1||!next[index+1]?.picks.includes(j))continue;
        try{checkSight(s.key,next[index+1].date,lang,s)}catch{continue}
        t.plan=trial;return;
      }
    }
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
    for(const [key,value] of Object.entries(t.times[date]??{})){
      const stop=key.startsWith('extra:rain:')?key.slice(11):key.split(':')[1];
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

async function replan(t,args,index,lang,notes,short,gaps){
  const {day,pace,budget,...patch}=args;
  Object.assign(t.needs,patch);
  if(budget){
    t.plan.budget=budget;
    if(t.kind==='city'&&t.plan.hotel)t.plan.hotel=budget;
  }
  if(pace)setPace(t,pace,lang);
  else if(args.lessWalking||args.children){
    if(t.kind==='region')t.dayPace='Relaxed';
    else setPace(t,'Relaxed',lang);
  }
  const n=t.needs;
  const newVisits=args.interests?.length||args.rain;
  const keep=(d,i)=>day&&i!==index||protectedDate(t,d.date);
  if(t.kind==='city'){
    const slots=daysOf(t).flatMap((d,i)=>keep(d,i)?[]:[i]);
    if(day&&!slots.length)deny(lang,'This day has a booking or is in the past. Choose another day.','这天有预订或已过去，请换一天。');
    if(!newVisits||args.rain&&(!args.interests?.length||day)){
      if(args.lessWalking||args.children)await keepShortVisits(t,slots,short,lang);
      return;
    }
    await planCityDays(t,slots,lang,notes,short,{single:!!day,interests:args.interests,gaps});
  }else{
    if(!newVisits)return;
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
    if(!day&&n.lessWalking&&!days.some(d=>protectedDate(t,d.date)))t.plan=fewerMoves(p)??p;
    if(n.rain&&(day?!regionalDays(t.plan)[index]?.picks.includes(3):!t.plan.order.includes(3)))
      deny(lang,'There is no available indoor visit here. Would you like a free day instead?',
        '这里没有可安排的室内景点。要改为自由活动吗？');
  }
}

function swap(t,i,j,lang){
  const days=daysOf(t),a=days[i],b=days[j];
  requireFit(i!==j&&b&&a.city===b.city,lang);
  if(t.kind==='city'){
    [t.days[i],t.days[j]]=[t.days[j],t.days[i]];
  }else{
    const {plan}=t,old=regionalDays(plan);
    requireFit(old[i].picks.length&&old[j].picks.length,lang);
    plan.order=old.flatMap((d,k)=>old[k===i?j:k===j?i:k].picks);
    const next=daysOf(t);
    requireFit(next.length===days.length&&next.every((d,k)=>same(d.stops,days[k===i?j:k===j?i:k].stops)),lang);
  }
}

// Model calls are commands only. Reconstruct every proposal locally from the
// previous verified snapshot. No tool accepts an arbitrary replacement trip.
export async function savedTool(before,name,input,lang='en',{question='',onAdvice}={}){
  if(!Object.hasOwn(schemas,name))throw Error('Use a saved-trip tool.');
  const args=resolveDays(name,schemas[name].parse(input),weekReferences(before,question),lang,question,before);
  try{return await applyTool(before,name,args,lang,question,onAdvice)}
  catch(error){
    if(error instanceof TripConflict&&name==='move_stop'&&args.toDay&&args.day!==args.toDay)
      await explainMove(before,args,lang,error);
    throw error;
  }
}

// Dry runs go through the same locks, alignments, closures and final timeline
// validation as an accepted edit. Never pass the trial proposal to the model.
async function explainMove(before,{day,toDay,id,position},lang,error){
  const days=daysOf(before),from=days[day-1],to=days[toDay-1];
  if(!from?.stops.includes(id)||!to?.stops.length||from.city!==to.city||
    protectedDate(before,from.date)||protectedDate(before,to.date)||position>to.stops.length+1)return;
  const region=before.kind==='region'&&regionalGuide(before.plan.id);
  const place=k=>region?region.stops.find(s=>s.key===k):byId.get(k);
  if(!region&&!openOn(place(id),to.date))return;
  const zh=lang==='zh';
  const label=d=>{
    const date=new Date(d.date+'T00:00Z');
    const weekday=zh?'周'+'日一二三四五六'[date.getUTCDay()]:date.toLocaleDateString('en-US',{timeZone:'UTC',weekday:'long'});
    return days.length<=7?weekday:weekday+' ('+d.date+')';
  };
  const names=to.stops.map(k=>zh?place(k).chinese??toChinese(place(k).name):place(k).name);
  const intro=zh?label(to)+'已安排'+names.join('、')+'。':
    label(to)+' already has '+new Intl.ListFormat('en').format(names)+'. ';
  const works=async(name,args)=>{
    try{await applyTool(before,name,args,lang,'');return true}
    catch(e){if(!(e instanceof TripConflict))throw e;return false}
  };
  if(await works('swap_days',{day,otherDay:toDay}))
    throw new TripConflict(intro+(zh?'改为对调第 '+day+' 天和第 '+toDay+' 天吗？':
      'Swap days '+day+' and '+toDay+' instead?'));
  for(const [i,d] of days.entries()){
    if(d===from||d===to||d.city!==from.city||protectedDate(before,d.date))continue;
    if(await works('move_stop',{day,id,toDay:i+1}))
      throw new TripConflict(intro+(zh?'改到'+label(d)+'可以吗？':'Move it to '+label(d)+' instead?'));
  }
  throw new TripConflict(intro+error.message);
}

async function applyTool(before,name,args,lang,question,onAdvice){
  const index=(args.day??1)-1;
  if(name==='add_night'&&question){
    args.free=/\b(?:(?:free|unplanned|empty|rest|unscheduled) day|day (?:off|free|open)|nothing planned|no sightseeing|leave (?:it|the day) (?:free|open|empty))\b|自由活动|留空|空一天|休息一天|不安排|留白|自由日/i.test(question);
  }
  if(name==='read_trip')return readTrip(before,lang);
  if(name==='read_day')return readDay(before,index,lang);
  const t=structuredClone(before),oldDays=daysOf(before),d=oldDays[index];
  requireFit(d,lang);
  const rows=t.days?.slice();
  const notes=[],short=new Map(),gaps=[];
  let edit;
  switch(name){
    case 'change_dates': t.plan.start=args.start;break;
    case 'swap_days':swap(t,index,args.otherDay-1,lang);break;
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
    case 'replan_trip':{
      if(t.kind==='city'&&args.interests?.length){
        const skip=new Set(explicitSights(question,places).skip.filter(id=>oldDays.some(d=>d.stops.includes(id))));
        if(skip.size){
          t.plan.excluded=[...new Set([...t.plan.excluded,...skip])];
          for(const d of t.days)d.stops=d.stops.filter(id=>!skip.has(id));
        }
      }
      await replan(t,args,index,lang,notes,short,gaps);
      break;
    }
    case 'replan_day':{
      await replan(t,args,index,lang,notes,short,gaps);
      // A one-day preference must never shift the rest of the route.
      t.needs=structuredClone(before.needs);
      t.plan.budget=before.plan.budget;
      if(t.kind==='city'){
        t.plan.pace=before.plan.pace;
        if(before.plan.hotel)t.plan.hotel=before.plan.hotel;
      }
      else{t.plan.relaxed=before.plan.relaxed;t.dayPace=before.dayPace}
      const next=daysOf(t);
      requireFit(next.length===oldDays.length&&oldDays.every((d,i)=>i===index||same(d,next[i])),lang);
      break;
    }
    default:
      if(t.kind==='city'){
        editCity(t,name,args,index,lang);
        if(name==='add_night'&&!args.free){
          const added=t.days.findIndex(day=>!rows.includes(day));
          await planCityDays(t,[added],lang,notes,short,{extension:true});
        }
      }else editRegion(t,name,args,index,lang);
  }
  const whole=name==='replan_trip'||name==='change_pace';
  if(whole)keepBookedDays(before,t,lang,notes);
  if(!edit&&name!=='change_hotel_area'){
    requireFit(t.kind==='region'?validRegionPreferences(t.plan):t.days.length>0&&t.days.length<=30,lang);
    align(t,before,oldDays,rows);
  }
  if(t.kind==='city'&&(name==='remove_stop'||name==='replace_stop')&&t.fillGaps){
    // Removing a visit frees its ID for automatic gap filling elsewhere.
    // Exclude it from this trip if that would put it straight back.
    const views=(await timelines(t,t.days.length-1))(lang);
    if(views.some(v=>!protectedDate(t,v.day.date)&&v.items.some(r=>r.stop?.id===args.id&&r.stop.suggested)))
      t.plan.excluded.push(args.id);
  }
  const access=shortenVisits(t,daysOf(t),short,lang);
  if(access)notes.push(access);
  const repair=whole&&t.kind==='city'?await repairVisits(before,t,lang,notes):undefined;
  if(t.kind==='city'&&args.rain){
    const protect=!args.day&&args.interests?.length?savedPriorities(oldDays,t.needs).retain:new Set();
    await planRain(t,args.day,lang,notes,protect,repair?.views);
    if(notes.length&&same(before,t)){
      onAdvice?.(notes);
      return {status:'advice',notes};
    }
  }
  if(t.kind==='city'&&(short.size||name.startsWith('replan_')&&(args.interests?.length||args.rain))){
    const last=t.days.length-1;
    const views=!args.rain&&repair?repair.views:(await timelines(t,last))(lang);
    if(views[last].conflicts.length&&short.has(last))
      views[last]=await fitDeparture(t,before,views[last],async()=>(await timelines(t,last))(lang)[last]);
    for(const [i,view] of views.entries()){
      const rebuilt=short.has(i)||!same(oldDays[i].stops,t.days[i].stops)||
        name==='replan_trip'&&t.days[i].edited&&!oldDays[i].edited&&!protectedDate(t,view.day.date);
      if(rebuilt)requireFit(fitDaylight(t,view,repair?.checked),lang);
    }
  }
  const extension=name==='add_night'&&!args.free;
  const rest=whole&&t.kind==='city'&&(args.pace==='Relaxed'||args.children)?
    await keepFreeOutings(before,t,lang,question):new Set();
  if(gaps.length){
    await nearbyBreaks(t,daysOf(t),gaps.filter(i=>!rest.has(i)),async()=>(await timelines(t,t.days.length-1))('en'),
      localInterest);
  }
  // A late visit can be the sole sight of an old full day. If it moves,
  // offer a light local outing in the gap when suggestions are enabled.
  const freed=repair&&t.fillGaps?[...repair.cleared.keys()].filter(i=>
    oldDays[i].kind==='explore'&&!t.days[i].stops.length):[];
  if(short.size||extension||freed.length){
    const days=daysOf(t);
    const added=t.kind==='city'?t.days.findIndex(day=>!rows.includes(day)):index+1;
    const open=[...short.keys()].filter(i=>!rest.has(i)&&!repair?.cleared.has(i)&&
      !Object.keys(t.times[days[i].date]??{}).some(k=>k.startsWith('extra:')));
    const spare=(await nearbyBreaks(t,days,extension?[added]:[...open,...freed],
      async()=>(await timelines(t,days.length-1))(lang))).filter(i=>!repair?.cleared.has(i));
    if(spare.length&&extension)deny(lang,'No unused visit fits. Would you like a free day instead?',
      '没有其他合适的景点。要留一天自由活动吗？');
    if(spare.length)notes.push(lang==='zh'?'第 '+spare.map(i=>i+1).join('、')+' 天没有合适的短线，可留作休息。':
      'No short local route fits on '+(spare.length===1?'day ':'days ')+spare.map(i=>i+1).join(', ')+'. Leave time to rest.');
  }
  if(name==='change_pace'||name==='replan_trip'&&(args.pace||args.lessWalking||args.children||args.interests?.length||args.rain))
    await relax(t,lang,notes,!!short.size||!!args.interests?.length);
  if(t.kind==='city'&&(name==='replan_day'||name==='replan_trip')){
    // Even a rain plan or a one-day request must keep a sightseeing day.
    for(const [i,d] of oldDays.entries())if(d.kind==='explore'&&d.stops.length)
      requireFit(t.days[i].stops.length||d.stops.every(k=>repair?.cleared.get(i)?.has(k))||
        Object.keys(t.times[d.date]??{}).some(key=>key.startsWith('extra:rain:')),lang);
  }
  const views=await validate(before,t,oldDays,lang,edit,notes,repair?.checked);
  if(args.rain||t.kind==='city'&&name==='replan_day'){
    const scheduled=new Set(views.flatMap(v=>v.items.map(r=>r.stop?.id)));
    const removed=[...new Set(oldDays.flatMap(d=>d.stops.filter(id=>
      (args.rain||signatures[d.city].includes(id))&&!scheduled.has(id)&&!repair?.removed.has(id)&&!repair?.checked.has(id))))];
    if(removed.length){
      const regional=t.kind==='region'&&regionalGuide(t.plan.id);
      const names=removed.map(k=>regional?visitName(regional.stops.find(s=>s.key===k),lang):
        lang==='zh'?toChinese(byId.get(k).name):byId.get(k).name);
      notes.push(lang==='zh'?'这次调整会移除'+names.join('、')+'。':'This change leaves out '+names.join(', ')+'.');
    }
  }
  const proposal=proposalSchema.parse({trip:t,changes:[...changes(before,t,lang),...notes]});
  onAdvice?.(notes);
  return proposal;
}
