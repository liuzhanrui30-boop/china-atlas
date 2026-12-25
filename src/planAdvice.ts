import {railDuration} from './durationText';
import {displayDate,tripRange} from './dateText';
import {normalize} from './sightNames';
import {extraNightRequest,travelParty,partyNote,partyQuestion,priceRequest} from './requestRules';
import {cities,type Place} from './catalog';
import {makePlan,tripSpec,type PlanSpec} from './agent';
import {rangeCny,estimateTrip} from './estimate';
import {toChinese,type Language} from './language';
import {hotelFor,hotelStays,staysFor} from './overnights';
import {adjustStay,cityBlocks,type Trip} from './planner';
import {gapText,signatureAdvice} from './signatureAdvice';

export function planningNotes(trip:Trip,catalog:Place[],lang:Language){
  const zh=lang==='zh';
  const lines=signatureAdvice(trip,catalog).map(gap=>{
    const {message,action}=gapText(gap,zh,zh?toChinese:s=>s);
    if(!action)return message;
    return zh?message+action+'。':message+' '+action+'.';
  });
  if(trip.preferences.dayTrip)lines.unshift(zh?'当天往返，不换酒店。':'Return the same day and keep your hotel.');
  return lines;
}
import {preparation,taskDate,taskHeading} from './preparation';

export const adviceTopics=['budget','transport','stay','prepare'] as const;
export type AdviceTopic=typeof adviceTopics[number];
export function planAdvice(trip:Trip,catalog:Place[],topic:AdviceTopic,lang:Language,display=false){
  const zh=lang==='zh',t=(s:string)=>zh?toChinese(s):s;
  const city=(id:Trip['days'][number]['city'])=>t(cities[id].name);
  if(topic==='budget'){
    const e=estimateTrip(trip,catalog);
    return [
      (zh?'全组预估 · ':'Group estimate · ')+rangeCny(e.total,zh)+(display?'':' CNY')+' · '+e.people+(zh?' 人':' travellers'),
      ...(e.people>1?[rangeCny(e.perPerson,lang==='zh')+(zh?' / 人':' per person')]:[]),
      (zh?'住宿 ':'Lodging ')+rangeCny(e.hotel,lang==='zh')+' · '+e.rooms+(zh?' 间 × ':' rooms × ')+e.nights+(zh?' 晚':' nights'),
      (zh?'城际交通 ':'Intercity ')+rangeCny(e.intercity,lang==='zh')+' · '+(zh?'市内 ':'Local ')+rangeCny(e.local,lang==='zh'),
      (zh?'餐饮 ':'Meals ')+rangeCny(e.food,lang==='zh')+' · '+(zh?'门票 ':'Tickets ')+rangeCny(e.tickets,lang==='zh'),
      ...(e.preliminary?[(zh?'请另查费用 · ':'Excluded until priced · ')+e.unpriced.map(t).join(' · ')]:[]),
      zh?'仅为行程估算，不含国际航班、购物和自填费用。预订前请核实价格。':'Estimate only. Check prices before booking. International flights, shopping and personal expenses are excluded.',
    ].join('\n');
  }
  if(topic==='prepare'){
    const tasks=preparation(trip,catalog,lang).tasks;
    return [(zh?'优先核对以下事项。日期是建议核对时间，正式预约以官方公告为准。':'Check these first. The dates are suggestions. Confirm official booking windows.'),
      ...tasks.slice(0,7).map(item=>taskDate(item,zh)+' · '+taskHeading(trip,item,zh,t)),
      zh?'保存行程后在“行前准备”中查看全部步骤与官方入口。':'Save your trip and open Prepare for the complete checklist and official links.'].join('\n');
  }
  if(topic==='stay'){
    return hotelStays(trip).filter(b=>b.nights).map(b=>{
      const area=hotelFor(trip,b);
      return (b.away?'':city(b.city)+' · ')+tripRange(b.checkIn,b.checkOut,zh?'zh':'en')+' · '+t(area.area)+'\n'+t(area.detail);
    }).join('\n\n')||(zh?'当天离开，无需安排过夜。':'No overnight stays in this plan.');
  }
  const legs=trip.days.flatMap(d=>{
    const r=d.rail;
    if(!r)return [];
    return [displayDate(d.date,zh?'zh':'en')+' · '+city(r.from)+(r.sameDayReturn?' ↔ ':' → ')+city(r.to)+(r.sameDayReturn?(zh?' · 单程 ':' · Each way '):' · ')+t(display?railDuration(r.estimate,zh):r.estimate)+'\n'+r.leaving+' → '+r.arriving+
      (r.compareFlights?(zh?' · 同时比较航班':' · Compare flights too'):'')];
  });
  if(!legs.length)return t(cities[trip.preferences.arrival].transport);
  return [zh?'以下为查票参考。请在 12306 查车次，并以票面站名和时刻为准。':'Search examples only. Check China Railway 12306 and use the stations and times on your ticket.',...legs].join('\n\n');
}

export function requestedStay(trip:Trip,query:string){
  const blocks=staysFor(trip.days);
  const q=normalize(query);
  const matches=blocks.map((b,i)=>({id:b.city,i})).filter(b=>
    [cities[b.id].name,cities[b.id].chinese,b.id].some(key=>q.includes(normalize(key))));
  return matches.length===1?matches[0]!.i:blocks.length===1?0:undefined;
}

export function cityComparison(q:string,spec:PlanSpec,catalog:Place[],lang:Language){
  if(!priceRequest(q))return;
  const {party,ambiguous}=travelParty(q),extra=extraNightRequest(q),people=party?.people;
  if(ambiguous)return lang==='zh'?toChinese(partyQuestion):partyQuestion;
  if(!extra&&(people===undefined||people===(spec.people??1)&&spec.children===party?.children&&spec.seniors===party?.seniors))return;
  const t=(en:string,zh:string)=>lang==='zh'?zh:en;
  if(people!==undefined&&(people<1||people>20))return t('Choose between 1 and 20 travellers.','请选择 1 至 20 位游客。');
  const current=makePlan(spec,catalog);
  const block=requestedStay(current,q);
  if(extra&&block===undefined)return t('Where would you stay an extra night? Your trip is unchanged.','想比较在哪一站多住一晚的费用？原行程不变。');
  const a=estimateTrip(current,catalog);
  try{
    const preview=extra?makePlan(addNight(spec,block!,catalog),catalog):current;
    const costs=party?{children:party.children,seniors:party.seniors,other:0,intercity:0,tickets:0}:preview.costs;
    const b=estimateTrip(preview,catalog,{people,costs});
    const city=extra?cities[staysFor(current.days)[block!]!.city]:undefined;
    const base=city?t(city.name,city.chinese):'';
    return [
      t('Current group estimate','当前全组预估')+' · '+rangeCny(a.total,lang==='zh'),
      t('For '+b.people+' traveller'+(b.people===1?'':'s'),b.people+' 人')+
        (extra?t(', one more night in '+base,'，在'+base+'多住一晚'):'')+' · '+rangeCny(b.total,lang==='zh'),
      ...(b.children||b.seniors?[t(partyNote,toChinese(partyNote))]:[]),
      t('Comparison only. Your trip is unchanged. Flights to China, shopping and private expenses are extra.',
        '仅供比较，原行程不变。赴华航班、购物及个人开支另计。'),
    ].join('\n');
  }catch{
    return t('These dates and stops leave no room for another night. Your trip is unchanged.',
      '按当前日期和景点无法多住一晚。行程未变。');
  }
}

// Insert an unbooked day before leaving a selected city. Keep explicit stop sets,
// free days, notes and times attached to the same activities when shifting them.
export function addNight(spec:PlanSpec,block:number,catalog:Place[]):PlanSpec{
  const original=makePlan(spec,catalog);
  const base=staysFor(original.days)[block];
  const form=adjustStay(original.preferences,block,1,original.mustSee,catalog);
  if(!form||!base)throw Error('Cannot add another night.');
  if(spec.dayTrip){
    // Extend the home stay after the outing. Moving the outing by one
    // day could put a protected visit on the weekly closing day.
    const split=cityBlocks(original.days);
    form.allocation=[split[0]!,1,split[2]!+1];
  }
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
