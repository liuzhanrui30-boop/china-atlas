import {displayDate,tripRange} from './dateText';
import {type Language,toChinese} from './language';
import {requestedArrival,windowMessages} from './dateRequest';
import {chinaDate} from './planner';
import {type RegionalPreferences,areaName,baseName,changeFreeDay,dayLabel,regionalDays,regionalGuide,regionalStays,validRegionPreferences,visitIssues,visitName} from './regionPlan';
import {rideNote,routeHubs,transferList} from './regionArrival';
import {regionalTasks} from './regionTasks';
import {money,regionEstimate} from './regionBudget';
import {normalize} from './sightNames';
import {adviceOnly,groupEdit,travelParty,regionalPartyNote,partyQuestion,extraNightRequest,priceRequest} from './requestRules';

// Suggestions are copies. A model or an offline shortcut cannot mutate a saved trip.
export function extendRegion(p:RegionalPreferences,afterDay?:number){
  const days=regionalDays(p);
  const index=afterDay===undefined?days.map(d=>d.kind).lastIndexOf('visit'):afterDay-1;
  if(days[index]?.kind!=='visit')return;
  return changeFreeDay(p,index,1);
}

// Keep the service representation stable. Only local replies display dates here.
export function regionalReview(p:RegionalPreferences,lang:Language,display=false){
  const date=(value:string)=>display?displayDate(value,lang):value;
  const g=regionalGuide(p.id),days=regionalDays(p);
  const cost=regionEstimate(p,days);
  const zh=lang==='zh';
  return {
    region:zh?g.region.chinese:g.region.name,
    start:p.start,party:p.people,budget:p.budget,
    stops:p.order.map(i=>g.stops[i]!.key),
    freeAfter:p.extra.map(i=>g.stops[i]!.key),
    schedule:days.map((d,i)=>({
      day:i+1,date:d.date,kind:d.kind,plan:dayLabel(g,d,lang,!display),
      ...(i<days.length-1?{night:baseName(g.data.bases[d.end]!,lang)}:{}),
    })),
    hotels:regionalStays(days).map(s=>[display?tripRange(s.checkIn,s.checkOut,lang):s.checkIn+' · '+s.checkOut,baseName(g.data.bases[s.base]!,lang),areaName(g.data.bases[s.base]!,lang)].join(' · ')),
    estimatedGroup:cost.requiresQuote?'Request a tour quote before booking':money(cost.currency,cost.total,zh,!display),
    excludes:'Transport into and out of the region, visas, insurance, shopping. Verify all estimates.',
    transfers:transferList(p,lang,display),stationSuggestions:routeHubs(p),transport:rideNote(p,lang),
    caution:zh?g.data.tipZh:g.data.tip,source:g.data.reference.url,
    possibleClosures:visitIssues(p,days).map(w=>date(w.date)+' · '+visitName(g.stops[w.index]!,lang,!display)),
    suggestedChecks:regionalTasks(p,lang,!display).map(task=>date(task.due)+' · '+task.name),
  };
}

function overnightTarget(q:string,p:RegionalPreferences){
  const data=regionalGuide(p.id).data;
  const dayNumber=q.match(/(?:after day |第)(\d{1,2})(?:天后)?/i)?.[1];
  const days=regionalDays(p),query=normalize(q);
  const choices=data.bases.map((b,i)=>({b,i})).filter(({b})=>
    [b.en,b.zh].some(n=>query.includes(normalize(n))));
  if(!choices.length&&!dayNumber&&/\b(?:night|day) in \S|在.+多住/i.test(q))return;
  const valid=days.map((d,i)=>({d,i})).filter(({d,i})=>d.kind==='visit'&&
    days.length<30&&(!dayNumber||i===Number(dayNumber)-1)&&
    (!choices.length||choices.some(c=>d.end===c.i)));
  if(new Set(valid.map(v=>v.d.end)).size===1)return valid.at(-1);
}

export function regionalComparison(q:string,p:RegionalPreferences,lang:Language){
  if(!priceRequest(q))return;
  const t=(en:string,zh:string)=>lang==='zh'?zh:en;
  const group=travelParty(q),extra=extraNightRequest(q),party=group.party?.people;
  if(group.ambiguous)return t(partyQuestion,toChinese(partyQuestion));
  if(!extra&&(party===undefined||party===p.people&&!group.party?.children&&!group.party?.seniors))return;
  if(party!==undefined&&(party<1||party>20))return t('Choose between 1 and 20 travellers.','请选择 1 至 20 位游客。');
  const data=regionalGuide(p.id).data;
  const current=regionEstimate(p);
  if(current.requiresQuote)return t(data.tip,data.tipZh);
  let preview=party?{...p,people:party}:p;
  let where='';
  if(extra){
    const target=overnightTarget(q,p);
    if(!target)
      return t('Which visit day should the extra night follow? Your plan is unchanged.',
        '想比较在哪个游览日后多住一晚的费用？原行程不变。');
    preview=extendRegion(preview,target.i+1)!;
    where=baseName(data.bases[target.d.end]!,lang);
  }
  const estimate=regionEstimate(preview);
  return [
    t('Current group estimate','当前全组预估')+' · '+money(current.currency,current.total,lang==='zh'),
    t('For '+preview.people+' traveller'+(preview.people===1?'':'s'),preview.people+' 人')+
      (extra?t(', one more night in '+where,'，在'+where+'多住一晚'):'')+' · '+money(estimate.currency,estimate.total,lang==='zh'),
    ...(group.party?.children||group.party?.seniors?[t(regionalPartyNote,toChinese(regionalPartyNote))]:[]),
    t('Comparison only. Your trip has not changed. Travel here and back is extra.',
      '仅供比较，原行程不变。抵达和离开当地的大交通另计。'),
  ].join('\n');
}

export function regionalReply(text:string,p:RegionalPreferences,lang:Language){
  const zh=lang==='zh',q=text.trim().normalize('NFKC');
  const t=(en:string,cn:string)=>zh?cn:en;
  const r=regionalReview(p,lang,true);
  const changed=(next?:RegionalPreferences)=>{
    if(!next||!validRegionPreferences(next)||next.start<chinaDate()){
      return {content:t('Use a future date, 1–20 travellers, or a visit day within the 30-day limit. Your plan is unchanged.',
        '请选择有效的未来日期、1 至 20 位游客，或未超出 30 天上限的游览日。行程保持原样。')};
    }
    if(visitIssues(next).some(i=>i.season)&&(next.start!==p.start||!visitIssues(p).some(i=>i.season)))return {content:t(
      'Your dates conflict with a seasonal stop. Check opening dates before changing this draft.',
      '所选日期与季节性景点冲突，请核实开放时间。原草稿未变。')};
    const update=regionalReview(next,lang,true),n=update.schedule.length;
    const warning=update.possibleClosures.length?t(' Check possible closures at ',' 请核对可能闭馆的景点 ')+update.possibleClosures.join(' · '):'';
    return {regional:next,content:t('Updated draft · '+n+(n===1?' day':' days')+' · '+next.people+(next.people===1?' traveller':' travellers')+'. Review dates before saving.',
      '已更新草稿 · '+n+' 天 · '+next.people+' 人。保存前请核对日期。')+warning};
  };
  // Only unambiguous edit requests can change a draft while offline.
  const people=groupEdit(q);
  if(people!==undefined){
    const result=changed({...p,people});
    const group=travelParty(q).party;
    if(result.regional&&(group?.children||group?.seniors))result.content+='\n'+t(regionalPartyNote,toChinese(regionalPartyNote));
    return result;
  }
  const arrival=adviceOnly(q)?undefined:requestedArrival(q);
  if(arrival){
    if(arrival.issue)return {content:zh?toChinese(windowMessages[arrival.issue]):windowMessages[arrival.issue]};
    if(arrival.days!==undefined&&arrival.days!==r.schedule.length)return {content:t(windowMessages.length,toChinese(windowMessages.length))};
    if(arrival.start){
      const result=changed({...p,start:arrival.start});
      if(result.regional)result.content=displayDate(arrival.start,lang)+' · '+result.content+(arrival.inferred?'\n'+t(windowMessages.inferred,toChinese(windowMessages.inferred)):'');
      return result;
    }
  }
  if(!adviceOnly(q)&&extraNightRequest(q)&&/^(?:(?:please )?(?:add|spend|stay|extend)|(?:请|帮我)?在.+多住)/iu.test(q)){
    const target=overnightTarget(q,p);
    if(!target)return {content:t('Choose a base or a visit day. Try “Add a night after day 2”. Your trip is unchanged.',
      '请指定住宿地点或游览日，例如“第2天后加一晚”。行程保持原样。')};
    return changed(extendRegion(p,target.i+1));
  }
  const more=q.match(/^(?:add (?:an? |one |1 )?(?:extra |free |more )?(?:day|night)(?: after day (\d{1,2}))?|(?:第(\d{1,2})天后)?(?:加一天|加一晚|多留一天|多住一晚|加一天自由活动))[.。！!]?$/i);
  if(more)return changed(extendRegion(p,more[1]||more[2]?Number(more[1]||more[2]):undefined));
  if(/^(?:(?:make it )?more relaxed|one per day|slow down|放慢节奏|安排轻松一点|每天一站)[.。！!]?$/i.test(q))return changed({...p,relaxed:true});
  if(/^(?:value|comfort|premium|经济|舒适|高端)$/i.test(q)){
    return changed({...p,budget:/value|经济/i.test(q)?'Value':/comfort|舒适/i.test(q)?'Comfort':'Premium'});
  }
  if(/first three|prepare|before (?:we |i )?(?:go|leave)|checklist|three things|行前|三件事|要准备/i.test(q)){
    return {content:[r.caution,...r.suggestedChecks.slice(0,3)].join('\n')};
  }
  if(priceRequest(q)||/budget|预算/i.test(q)){
    const comparison=regionalComparison(q,p,lang);
    if(comparison)return {content:comparison};
    const cost=regionEstimate(p);
    return {content:cost.requiresQuote?r.caution:[r.estimatedGroup,...cost.breakdown.map(x=>(zh?toChinese(x.name):x.name)+' · '+money(cost.currency,x.band,lang==='zh')),
      t('Estimate only. Travel here and back, visas, insurance and shopping are extra.','仅供估算。不含抵达与离开当地、签证、保险及购物。')].join('\n')};
  }
  if(/where.*stay|hotel|overnight|accommodation|住哪|住宿|酒店/i.test(q))return {content:[...r.hotels,r.caution].join('\n')};
  if(/train|arrival|transfer|station|transport|railway|换乘|交通|车站|火车|高铁/i.test(q)){
    return {content:[...r.transfers,r.transport,...r.stationSuggestions,t('Check the stations on your actual tickets.','最终站名以车票为准。')].join('\n')};
  }
  if(/entry|visa|passport|payment|alipay|sim\b|internet|cash|签证|入境|支付|手机卡|上网/i.test(q)){
    const prefix=/entry|visa|passport|签证|入境/i.test(q)?'entry-':'connect-';
    const row=regionalTasks(p,lang).find(x=>x.id.startsWith(prefix))!;
    return {content:row.detail+' '+t('Open Prepare in this route for official links.','在路线的行前准备中查看官方入口。')};
  }
  return {content:t('Which part of this route would you like to check?',
    '你想查看这条路线的哪一段？')};
}
