import {travelLabel} from './outingPlan';
import {sightTitle} from './sightTitle';
import {cities,type Place} from './catalog';
import {toChinese,type Language} from './language';
import {plannedStart} from './transfer';
import type {Trip} from './planner';
import {baseName,dayLabel,regionalDays,regionalGuide,type RegionalPreferences} from './regionPlan';

export type ReviewRoute=Trip|RegionalPreferences;
export type SharedDay={date:string;city:string;stops:string;when?:string};
type ReviewSetting='party'|'pace'|'budget'|'transfers'|'interests'|'priority'|'excluded';
export type ReviewSummary={days:SharedDay[];settings:Partial<Record<ReviewSetting,string>>};

// Project only the fields a recipient can actually see. Never compare hotel
// addresses, personal plans, tasks, bookings or expenses, even by count.
export function sharedSummary(plan:ReviewRoute,catalog:Place[],lang:Language,timing=true):ReviewSummary{
  const zh=lang==='zh',tr=zh?toChinese:(s:string)=>s;
  if('id' in plan){
    const guide=regionalGuide(plan.id);
    return {
      days:regionalDays(plan).map(d=>({
        date:d.date,city:d.kind==='transfer'?(zh?guide.region.chinese:guide.region.name):baseName(guide.data.bases[d.base]!,lang),
        stops:dayLabel(guide,d,lang),
      })),
      settings:{party:String(plan.people),budget:tr(plan.budget),pace:plan.relaxed?tr('Relaxed'):tr('Balanced'),
        transfers:plan.edges==='smart'?(zh?'自动':'Automatic'):plan.edges==='both'?(zh?'预留首尾日':'Both travel days'):(zh?'不额外预留':'No extra days')},
    };
  }
  const p=plan.preferences;
  const name=(id:string)=>tr(sightTitle(catalog.find(v=>v.id===id)?.name??(zh?'未知景点':'Unknown stop')));
  const list=(items?:string[])=>items?.length?[...items].sort().map(name).join(zh?'、':', '):undefined;
  return {
    days:plan.days.map((day,index)=>{
      const stages={arrival:zh?'抵达':'Arrival',departure:zh?'离开':'Departure',rail:zh?'换城':'Transfer',explore:zh?'自由活动':'Free time'};
      const from=day.rail?tr(cities[day.rail.from].name)+' → ':'';
      const visits=day.stops.map(name).join(' · ');
      const journey=travelLabel(plan.days,index,zh);
      const caption=journey&&!visits?journey:day.kind==='explore'&&visits?visits:[stages[day.kind],visits].filter(Boolean).join(' · ');
      return {date:day.date,city:from+tr(cities[day.city].name),stops:caption,
        when:timing?plannedStart(day,plan)??undefined:undefined};
    }),
    settings:{party:String(p.people??1),budget:tr(p.budget),pace:tr(p.pace),
      interests:p.interests.map(tr).join(' · '),priority:list(plan.mustSee),excluded:list(p.excluded)},
  };
}

export function sharedChanges(incoming:ReviewSummary,device?:ReviewSummary){
  const days=Array.from({length:Math.max(incoming.days.length,device?.days.length??0)},(_,index)=>{
    const next=incoming.days[index],local=device?.days[index];
    const changed=!!device&&(!next||!local||next.date!==local.date||next.city!==local.city||
      next.stops!==local.stops||next.when!==local.when);
    return {index,next,local,changed};
  });
  const fields:ReviewSetting[]=['party','budget','pace','transfers','interests','priority','excluded'];
  const settings=fields.flatMap(field=>{
    const next=incoming.settings[field],local=device?.settings[field];
    return next||local?[{field,next,local,changed:!!device&&next!==local}]:[];
  });
  const daysChanged=days.filter(d=>d.changed).length;
  const settingsChanged=settings.filter(p=>p.changed).length;
  return {days,settings,daysChanged,settingsChanged,same:!!device&&!daysChanged&&!settingsChanged};
}
