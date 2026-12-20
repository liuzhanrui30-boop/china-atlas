import {cities,type Place} from './catalog';
import {makePlan,tripSpec,type PlanSpec} from './agent';
import {rangeCny,estimateTrip} from './estimate';
import {toChinese,type Language} from './language';
import {preferredHotel,staysFor} from './overnights';
import {adjustStay,type Trip} from './planner';
import {preparation,taskDate,taskHeading} from './preparation';

export const adviceTopics=['budget','transport','stay','prepare'] as const;
export type AdviceTopic=typeof adviceTopics[number];
export function planAdvice(trip:Trip,catalog:Place[],topic:AdviceTopic,lang:Language){
  const zh=lang==='zh',t=(s:string)=>zh?toChinese(s):s;
  const city=(id:Trip['days'][number]['city'])=>t(cities[id].name);
  if(topic==='budget'){
    const e=estimateTrip(trip,catalog);
    return [
      (zh?'全组预估 · ':'Group estimate · ')+rangeCny(e.total)+' CNY · '+e.people+(zh?' 人':' travelers'),
      ...(e.people>1?[rangeCny(e.perPerson)+(zh?' / 人':' per person')]:[]),
      (zh?'住宿 ':'Lodging ')+rangeCny(e.hotel)+' · '+e.rooms+(zh?' 间 × ':' rooms × ')+e.nights+(zh?' 晚':' nights'),
      (zh?'城际交通 ':'Intercity ')+rangeCny(e.intercity)+' · '+(zh?'市内 ':'Local ')+rangeCny(e.local),
      (zh?'餐饮 ':'Meals ')+rangeCny(e.food)+' · '+(zh?'门票 ':'Tickets ')+rangeCny(e.tickets),
      ...(e.preliminary?[(zh?'请另查费用 · ':'Excluded until priced · ')+e.unpriced.map(t).join(' · ')]:[]),
      zh?'为行程草案预估，未含国际航班、购物和自填费用，订购前请核实。':'Draft allowance only. Check actual prices. International flights, shopping and private costs are excluded.',
    ].join('\n');
  }
  if(topic==='prepare'){
    const tasks=preparation(trip,catalog,lang).tasks;
    return [(zh?'优先核对以下事项。日期是建议核对时间，正式预约以官方公告为准。':'Check these first. The dates are suggestions. Confirm official booking windows.'),
      ...tasks.slice(0,7).map(item=>taskDate(item,zh)+' · '+taskHeading(trip,item,zh,t)),
      zh?'保存行程后在“行前准备”中查看全部步骤与官方入口。':'Save your trip and open Prepare for the complete checklist and official links.'].join('\n');
  }
  if(topic==='stay'){
    return staysFor(trip.days).filter(b=>b.nights).map(b=>{
      const area=preferredHotel(b.city,trip.preferences.budget,trip.days.slice(b.first,b.last+1).flatMap(d=>d.stops));
      return city(b.city)+' · '+b.checkIn+' → '+b.checkOut+' · '+t(area.area)+'\n'+t(area.detail);
    }).join('\n\n')||(zh?'当天离开，无需安排过夜。':'No overnight stays in this plan.');
  }
  const legs=trip.days.flatMap(d=>{
    const r=d.rail;
    if(!r)return [];
    return [d.date+' · '+city(r.from)+' → '+city(r.to)+' · '+t(r.estimate)+'\n'+r.leaving+' → '+r.arriving+
      (r.compareFlights?(zh?' · 同时比较航班':' · Compare flights too'):'')];
  });
  if(!legs.length)return t(cities[trip.preferences.arrival].transport);
  return [zh?'以下为查票参考。请在 12306 查车次，并以票面站名和时刻为准。':'Search examples only. Check China Railway 12306 and use the stations and times on your ticket.',...legs].join('\n\n');
}

// Insert an unbooked day before leaving a selected city. Keep explicit stop sets,
// free days, notes and times attached to the same activities when shifting them.
export function addNight(spec:PlanSpec,block:number,catalog:Place[]):PlanSpec{
  const original=makePlan(spec,catalog);
  const base=staysFor(original.days)[block];
  const form=adjustStay(original.preferences,block,1);
  if(!form||!base)throw Error('Cannot add another night.');
  const insertBefore=base.last===original.days.length-1?base.last:base.last+1;
  const pinned=tripSpec(original).details;
  const details=pinned.map(d=>{
    const old=spec.details.find(item=>item.day===d.day);
    return {...d,...(old?.note?{note:old.note}:{}),day:d.day>insertBefore?d.day+1:d.day};
  });
  const next={...spec,days:form.days,allocation:form.allocation,details};
  makePlan(next,catalog);
  return next;
}
