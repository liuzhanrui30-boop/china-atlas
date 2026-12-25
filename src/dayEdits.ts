import {clock} from './dayDetails';
import {skipRemovedStop} from './planner';
import {dayTimeline,type Timeline} from './dayTimeline';
import type {DaySource} from './dayModel';
import type {Timing} from './dayTiming';
import type {Guides} from './sightGuides';
import type {Language} from './language';
import {regionalDays,validRegionPreferences,visitIssues} from './regionPlan';

export type DayEdit=
  |{kind:'time';id:string;at?:number;minutes?:number}
  |{kind:'outing';id:string;remove?:boolean}
  |{kind:'order';id:string;offset:-1|1}
  |{kind:'replace';id:string;with:string}
  |{kind:'remove';id:string}|{kind:'add';id:string};

function changeTimes(source:DaySource,index:number,timing:Timing):DaySource{
  if('trip' in source){
    const {trip}=source;
    return {...source,trip:{...trip,days:trip.days.map((day,i)=>i===index?{...day,timing}:day)}};
  }
  const date=regionalDays(source.plan)[index]!.date;
  return {...source,times:{...source.times,[date]:timing}};
}

// Work on a candidate. Undo restores the old day's ordering and timing together.
export function editDay(source:DaySource,view:Timeline,edit:DayEdit):DaySource|undefined{
  const {index,stops,options,timing}=view.day;
  if(edit.kind==='outing'){
    const row=view.items.find(r=>edit.remove?r.outing===edit.id:r.ideas?.some(o=>o.key===edit.id));
    if(!row)return;
    const next={...timing};
    // Keep the earlier outing when adding to the time left after it.
    for(const item of view.items)if(item.outing)next[item.outing]={at:item.start};
    next[edit.id]=edit.remove?{omitted:true}:{at:row.start};
    return changeTimes(source,index,next);
  }
  if(edit.kind==='time'){
    if(!view.items.some(row=>row.id===edit.id&&!row.fixed))return;
    const next={...timing};
    if(edit.at===undefined&&edit.minutes===undefined)delete next[edit.id];
    else next[edit.id]={at:edit.at,minutes:edit.minutes};
    return changeTimes(source,index,next);
  }
  const ids=stops.map(s=>s.id),pos=ids.indexOf(edit.id);
  if(edit.kind!=='add'&&pos<0)return;
  if(edit.kind==='add'||edit.kind==='replace'){
    const replacement=edit.kind==='add'?edit.id:edit.with;
    if(!options.some(s=>s.id===replacement))return;
    if(edit.kind==='add')ids.push(replacement);
    else ids[pos]=replacement;
  }
  if(edit.kind==='remove')ids.splice(pos,1);
  if(edit.kind==='order'){
    const other=pos+edit.offset;
    if(ids[other]===undefined)return;
    [ids[pos],ids[other]]=[ids[other]!,ids[pos]!];
  }
  if('trip' in source){
    const {trip,catalog}=source;
    const valid=ids.filter(id=>catalog.some(p=>p.id===id&&p.city===trip.days[index]!.city));
    const days=trip.days.map((d,i)=>i!==index?d:{...d,stops:valid,editedStops:true,
      timing:Object.fromEntries(Object.entries(timing).filter(([key])=>key.startsWith('extra:')||!key.includes(':')||valid.includes(key.split(':')[1]!)))});
    const next={...trip,days};
    const removed=(edit.kind==='remove'||edit.kind==='replace')&&catalog.some(p=>p.id===edit.id);
    return {...source,trip:removed?skipRemovedStop(next,edit.id):next};
  }
  if(edit.kind==='order'&&stops.some(s=>s.suggested)){
    return changeTimes(source,index,{...timing,local:{first:!!stops.find(s=>s.id===ids[0])?.suggested}});
  }
  if(edit.kind==='remove'&&stops[pos]?.suggested)return changeTimes(source,index,{...timing,local:{omitted:true}});
  const {plan}=source,days=regionalDays(plan),d=days[index]!;
  const order=[...plan.order];
  const before=days.slice(0,index).reduce((n,r)=>n+r.picks.length,0);
  order.splice(before,d.picks.length,...ids.filter(k=>[...stops,...options].some(s=>s.regionKey===k)).map(k=>Number(k.slice(-1))));
  const prev=Number(edit.id.slice(-1));
  const extra=plan.extra.flatMap(i=>edit.kind==='remove'&&i===prev?[]:[edit.kind==='replace'&&i===prev?Number(edit.with.slice(-1)):i]);
  const next={...plan,order,extra};
  if(!validRegionPreferences(next))return;
  return {...source,plan:next,times:source.times&&Object.fromEntries(days.flatMap((d,i)=>{
    const after=regionalDays(next)[i];
    return after&&d.picks.join()===after.picks.join()&&d.kind===after.kind&&source.times?.[d.date]?[[d.date,source.times[d.date]!]]:[];
  }))};
}

export type Proposal={candidate:DaySource;message?:string;fix?:DaySource;label?:string};
export function proposeEdit(source:DaySource,view:Timeline,edit:DayEdit,lang:Language,guides:Guides):Proposal|undefined{
  const candidate=editDay(source,view,edit);
  if(!candidate)return;
  const z=lang==='zh',i=view.day.index;
  const inspect=(s:DaySource)=>dayTimeline(s,'plan' in s?Math.min(i,regionalDays(s.plan).length-1):i,lang,guides);
  const after=inspect(candidate);
  const error=after.conflicts[0];
  if(!error){
    if('plan' in candidate&&'plan' in source&&edit.kind!=='time'){
      const issues=visitIssues(candidate.plan);
      if(issues.some(v=>!visitIssues(source.plan).some(old=>old.date===v.date&&old.index===v.index)))
        return {candidate,message:z?'调整后会遇到闭馆日。':'This order puts a visit on a closed day.',fix:source,label:z?'保留原顺序':'Keep original order'};
      const old=regionalDays(source.plan),next=regionalDays(candidate.plan);
      if(old.length!==next.length||old.some((d,k)=>d.end!==next[k]?.end))
        return {candidate,message:z?'地区路线需要重新安排交通或住宿，共 '+next.length+' 天。':'The new route needs '+next.length+' days with revised transfers or stays.',
          fix:candidate,label:z?'更新路线草稿':'Update route draft'};
    }
    return {candidate};
  }
  // Fit a requested visit to the closest boundary before moving any other
  // item. Keep its original duration when the traveller only changed time.
  if(edit.kind==='time'){
    const row=view.items.find(r=>r.id===edit.id),stop=row?.stop;
    if(row&&stop){
      const minutes=edit.minutes??row.visitMinutes??row.end-row.start;
      const earliest=after.items.find(r=>r.id===edit.id)?.start??row.start;
      const end=Math.min(stop.close??1440,1440);
      const latest=Math.min(stop.entry??end,end-minutes);
      const at=edit.at===undefined?row.start:Math.max(stop.open??0,Math.min(latest,Math.max(earliest,edit.at)));
      const length=Math.min(minutes,end-at);
      if(length>=5&&at>=0&&at<1440){
        const fix=editDay(source,view,{...edit,at,minutes:length});
        const fitted=fix&&inspect(fix);
        const slot=fitted?.items.find(r=>r.id===edit.id);
        if(fix&&slot&&!fitted?.conflicts.length)return {candidate,message:error.message,fix,
          label:(z?'按可用时段调整':'Fit to day')+' · '+clockRange(slot)};
      }
    }
  }
  // Remove conflicting anchors before trying a different open stop. Never
  // persist a partly applied edit or silently drop a traveller's original.
  const clean=withoutAnchor(candidate,after,error.id);
  const reset=edit.kind==='time'?withoutAnchor(candidate,after,edit.id):clean;
  for(const fixed of [reset,clean]){
    if(fixed===candidate)continue;
    const fitted=inspect(fixed);
    if(fitted.conflicts.length)continue;
    const slot=fitted.items.find(r=>r.id===edit.id||r.id==='visit:'+edit.id);
    return {candidate,message:error.message,fix:fixed,label:(z?'按可用时段调整':'Fit to day')+(slot?' · '+clockRange(slot):'')};
  }
  // A long addition may fit before an existing stop. Prefer keeping every
  // requested place over replacing a previously scheduled visit.
  if(edit.kind==='add'){
    let adjusted=candidate,check=after;
    while(check.day.stops.findIndex(s=>s.id===edit.id)>0){
      const reordered=editDay(adjusted,check,{kind:'order',id:edit.id,offset:-1});
      if(!reordered)break;
      const updated=inspect(reordered);
      if(updated.day.stops.findIndex(s=>s.id===edit.id)>=check.day.stops.findIndex(s=>s.id===edit.id))break;
      if(!updated.conflicts.length)return {candidate,message:error.message,fix:reordered,label:z?'提前游览':'Move visit earlier'};
      adjusted=reordered;check=updated;
    }
  }
  const automatic=inspect(clean);
  if(error.stop){
    for(const choice of automatic.day.options.filter(p=>!p.closed).sort((a,b)=>a.minutes-b.minutes)){
      const fixed=editDay(clean,automatic,{kind:'replace',id:error.stop.id,with:choice.id});
      if(fixed&&!inspect(fixed).conflicts.length)return {candidate,message:error.message,fix:fixed,label:(z?'改为':'Use ')+choice.name};
    }
  }
  return {candidate,message:error.message,fix:source,label:z?'保留原安排':'Keep original plan'};
}
function withoutAnchor(source:DaySource,view:Timeline,id:string){
  if(!view.day.timing[id])return source;
  const timing={...view.day.timing};
  delete timing[id];
  return changeTimes(source,view.day.index,timing);
}

export function repairDay(source:DaySource,view:Timeline,id:string,lang:Language,guides:Guides){
  const error=view.conflicts.find(c=>c.id===id);
  const z=lang==='zh';
  const resolves=(s:DaySource)=>{
    const after=dayTimeline(s,view.day.index,lang,guides);
    return after.conflicts.length<view.conflicts.length&&!after.conflicts.some(c=>c.id===id);
  };
  const reset=withoutAnchor(source,view,id);
  if(reset!==source&&resolves(reset))return {fix:reset,label:z?'按可用时段调整':'Fit to day'};
  if(!error?.stop)return;
  for(const choice of view.day.options.filter(s=>!s.closed)){
    const fix=editDay(source,view,{kind:'replace',id:error.stop.id,with:choice.id});
    if(fix&&('trip' in fix||regionalDays(fix.plan).length===view.day.count)&&resolves(fix))
      return {fix,label:(z?'改为':'Use ')+choice.name};
  }
  // On a departure day the only unused catalogue sight may be a full-day
  // excursion. Try a described walk in the gap, including the ride back for bags.
  if('trip' in source&&error.stop.closed){
    const removed=editDay(source,view,{kind:'remove',id:error.stop.id});
    if(!removed)return;
    const open=dayTimeline(removed,view.day.index,lang,guides);
    for(const row of open.items)for(const idea of row.ideas??[]){
      if(!idea.stop.note&&!idea.stop.guide)continue;
      const fix=editDay(removed,open,{kind:'outing',id:idea.key});
      if(!fix)continue;
      const after=dayTimeline(fix,view.day.index,lang,guides);
      if(!after.conflicts.length&&after.items.some(r=>r.outing===idea.key))
        return {fix,label:(z?'改为':'Use ')+idea.stop.name};
    }
  }
}

const clockRange=(row:{start:number;end:number})=>clock(row.start)+'–'+clock(row.end);
