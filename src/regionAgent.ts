import {type Language,toChinese} from './language';
import {chinaDate} from './planner';
import {type RegionalPreferences,areaName,baseName,dayLabel,regionalDays,regionalGuide,regionalStays,validRegionPreferences,visitIssues,visitName} from './regionPlan';
import {rideNote,routeHubs,transferList} from './regionArrival';
import {regionalTasks} from './regionTasks';
import {money,regionEstimate} from './regionBudget';

// Suggestions are copies. A model or an offline shortcut cannot mutate a saved trip.
export function extendRegion(p:RegionalPreferences,afterDay?:number){
  const days=regionalDays(p);
  const allowed=(i:number)=>days[i]?.kind==='visit'&&!p.extra.includes(days[i]!.picks.at(-1)!);
  const index=afterDay===undefined?days.map((_,i)=>i).reverse().find(allowed):afterDay-1;
  if(index===undefined||!allowed(index))return;
  const extra=days[index]!.picks.at(-1)!;
  return {...p,extra:[...p.extra,extra]};
}

export function regionalReview(p:RegionalPreferences,lang:Language){
  const g=regionalGuide(p.id),days=regionalDays(p);
  const cost=regionEstimate(p,days);
  const zh=lang==='zh';
  return {
    region:zh?g.region.chinese:g.region.name,
    start:p.start,party:p.people,budget:p.budget,
    stops:p.order.map(i=>g.stops[i]!.key),
    freeAfter:p.extra.map(i=>g.stops[i]!.key),
    schedule:days.map((d,i)=>({
      day:i+1,date:d.date,kind:d.kind,plan:dayLabel(g,d,lang),
      ...(i<days.length-1?{night:baseName(g.data.bases[d.end]!,lang)}:{}),
    })),
    hotels:regionalStays(days).map(s=>[s.checkIn,s.checkOut,baseName(g.data.bases[s.base]!,lang),areaName(g.data.bases[s.base]!,lang)].join(' · ')),
    estimatedGroup:cost.requiresQuote?'Request a tour quote before booking':money(cost.currency,cost.total),
    excludes:'Transport into and out of the region, visas, insurance, shopping. Verify all estimates.',
    transfers:transferList(p,lang),stationSuggestions:routeHubs(p),transport:rideNote(p,lang),
    caution:zh?g.data.tipZh:g.data.tip,source:g.data.reference.url,
    possibleClosures:visitIssues(p,days).map(w=>w.date+' · '+visitName(g.stops[w.index]!,lang)),
    suggestedChecks:regionalTasks(p,lang).map(task=>task.due+' · '+task.name),
  };
}

export function regionalReply(text:string,p:RegionalPreferences,lang:Language){
  const zh=lang==='zh',q=text.trim().normalize('NFKC');
  const t=(en:string,cn:string)=>zh?cn:en;
  const r=regionalReview(p,lang);
  const changed=(next?:RegionalPreferences)=>{
    if(!next||!validRegionPreferences(next)||next.start<chinaDate()){
      return {content:t('Use a future date, 1–20 adults, or a visit day without a free day already attached. Your plan is unchanged.',
        '请选择有效的未来日期、1 至 20 位成人，或尚未添加自由日的游览日。行程保持原样。')};
    }
    const update=regionalReview(next,lang),n=update.schedule.length;
    const warning=update.possibleClosures.length?t(' Check possible closures at ',' 请核对可能闭馆的景点 ')+update.possibleClosures.join(' · '):'';
    return {regional:next,content:t('Updated draft · '+n+(n===1?' day':' days')+' · '+next.people+(next.people===1?' traveler':' travelers')+'. Review dates before saving.',
      '已更新草案 · '+n+' 天 · '+next.people+' 人。保存前请核对日期。')+warning};
  };
  // Only unambiguous edit requests can change a draft while offline.
  const pair=/^(?:(?:change to|set to|make it|for) )?two (?:people|travel(?:l)?ers?|adults?)[.!]?$/i.test(q)||/^(?:改成|改为|换成|设为)?(?:两|二)(?:个?人|位成人)[。！]?$/.test(q);
  if(pair)return changed({...p,people:2});
  const people=q.match(/^(?:(?:change|set|switch)(?: the (?:group|party))? (?:to )?|(?:make it |for )|改成|改为|换成|设为)?(\d{1,3})\s*(?:people|persons?|travel(?:l)?ers?|adults?|位?成人|个?人)[.。！!]?$/i);
  if(people)return changed({...p,people:Number(people[1])});
  const start=q.match(/^(?:start (?:on )?|arrive (?:on )?|出发日改为|改为|从)(20\d\d-\d\d-\d\d)(?:开始|出发)?[.。！!]?$/i);
  if(start)return changed({...p,start:start[1]!});
  const more=q.match(/^(?:add (?:an? |one |1 )?(?:extra |free |more )?(?:day|night)(?: after day (\d{1,2}))?|(?:第(\d{1,2})天后)?(?:加一天|加一晚|多留一天|多住一晚|加一天自由活动))[.。！!]?$/i);
  if(more)return changed(extendRegion(p,more[1]||more[2]?Number(more[1]||more[2]):undefined));
  if(/^(?:more relaxed|one per day|slow down|放慢节奏|每天一站)[.。！!]?$/i.test(q))return changed({...p,relaxed:true});
  if(/^(?:value|comfort|premium|经济|舒适|高端)$/i.test(q)){
    return changed({...p,budget:/value|经济/i.test(q)?'Value':/comfort|舒适/i.test(q)?'Comfort':'Premium'});
  }
  if(/first three|prepare|before (?:we |i )?(?:go|leave)|checklist|three things|行前|三件事|要准备/i.test(q)){
    return {content:[r.caution,...r.suggestedChecks.slice(0,3)].join('\n')};
  }
  if(/how much|cost|estimate|price|budget|多少钱|费用|预算/i.test(q)){
    const cost=regionEstimate(p);
    return {content:cost.requiresQuote?r.caution:[r.estimatedGroup,...cost.breakdown.map(x=>(zh?toChinese(x.name):x.name)+' · '+money(cost.currency,x.band)),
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
  return {content:t('I can check this route offline. Try “Where should we stay?”, “How much?”, “2 adults” or “Add a free day after day 2”. For other questions, connect to DeepSeek or open the route.',
    '我能离线核对这条路线。试试“住哪里”“预算多少”“改成2人”或“第2天后加一天”。其他需求可连接 DeepSeek 或直接打开路线。')};
}
