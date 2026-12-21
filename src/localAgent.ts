import { addNight,planAdvice } from './planAdvice';
import { staysFor } from './overnights';
import { normalize } from './sightNames';
import { withDuration } from './planner';
import { guides } from './essentials';
import { cities, type Place } from './catalog';
import { searchAtlas } from './discovery';
import { requestedSights } from './intent';
import { makePlan, reviseDay, tripSpec, type PlanSpec } from './agent';
import { buildTrip, chinaDate, nextDate, resolvePins } from './planner';
import { parseTripPrompt } from './tripPrompt';
import { sightsInText, splitRequests } from './sightNames';
import { toChinese, type Language } from './language';

export type AgentReply = {content:string; regional?:import('./regionPlan').RegionalPreferences; draft?:PlanSpec; topics?:string[]; guide?:string};

export function localAgent(text:string, draft:PlanSpec|undefined, catalog:Place[], lang:Language):AgentReply {
  const zh = lang === 'zh';
  const t = (s:string) => zh ? toChinese(s) : s;
  const q = text.trim().normalize('NFKC');
  const topic = /alipay|wechat pay|cash|payment|credit card|\bpay\b|支付|现金|信用卡/i.test(q) ? 'Payments'
    : /sim\b|roaming|internet|mobile data|wi-?fi|流量|上网|电话卡/i.test(q) ? 'Connectivity'
    : /visa|immigration|entry rules|passport|入境|签证|护照/i.test(q) ? 'Arrival'
    : /12306|trains?\b|metro|subway|didi|taxi|rail|地铁|火车|高铁|打车/i.test(q) ? 'Transport' : undefined;
  const day = q.match(/(?:day\s*|第\s*)(\d+)\s*天?/i);
  const planning = /\d+\s*[- ]?(days?|天)|\b(one|two|three|four|five|six|seven|eight|nine|ten)\s+days?\b|[一二三四五六七八九十]+天|itinerary|行程|规划|plan (?:a|my)/i.test(q);
  if(draft&&!day){
    const night=/\b(?:add|spend|stay)\s+(?:an? |one |1 )?(?:extra |another |more )?night\b|多住一晚|加一晚|住多一晚/i.test(q);
    const advice=/how much|breakdown|trip cost|estimate|what.*budget|预算多少|花费|总价|多少钱|费用明细/i.test(q)?'budget':
      /checklist|prepare|before (?:i |we )?(?:go|leave)|行前|准备什么|出发前/i.test(q)?'prepare':
      /which station|between (?:the )?cities|train(?:s)? (?:do|to|between)|怎么换城|哪[个座]站|哪趟车|城际交通/i.test(q)?'transport':
      /where (?:should|can|to)|which area|which neighbou?rhood|住哪|住在什么/i.test(q)&&/stay|hotel|住/i.test(q)?'stay':undefined;
    if(night||advice){
      const trip=makePlan(draft,catalog);
      if(night){
        const matches=staysFor(trip.days).map((b,i)=>({id:b.city,i})).filter(b=>
          [cities[b.id].name,cities[b.id].chinese,b.id].some(key=>normalize(q).includes(normalize(key))));
        if(matches.length!==1&&draft.cities.length>1)return {content:zh?'想在哪一站多住一晚？如果是往返路线，请在规划页选择对应的那一站。':'Which city should get the extra night? For a repeated city, pick the stay in Nights by city.'};
        return {content:zh?'多留了一晚，请核对新的返程时间。':'I added a night and shifted the later dates. Check your new departure.',draft:addNight(draft,matches[0]?.i??0,catalog)};
      }
      if(advice)return {content:planAdvice(trip,catalog,advice,lang)};
    }
  }
  if (topic && (!planning || /how (do|can)|怎么买|怎么用/i.test(q))) {
    const entry = guides[topic];
    return {content:entry.steps.map((v,i) => (i+1)+'. '+v[zh?1:0]).join('\n\n'), topics:[topic]};
  }
  if (draft) {
    const skip = splitRequests(q).negative.flatMap(part => sightsInText(part,catalog));
    const delta = q.match(/(?:add|extend by|\+|加|增加)\s*(\d+)\s*(?:days?|天)/i);
    const duration = q.match(/(?:make it|change to|改为|改成|调整到)\s*(\d+)\s*(?:days?|天)/i);
    const relaxed = /more relaxed|slower|slow down|轻松|放慢/i.test(q);
    const budget = /cheaper|less expensive|lower (?:my |the )?budget|省钱|更便宜/i.test(q);
    const round = /round trip|往返/i.test(q);
    const start = q.match(/\d{4}-\d{2}-\d{2}/)?.[0];
    const shift = /start|leave|出发|开始/i.test(q) && (start || (/tomorrow|明天/i.test(q)?nextDate(chinaDate(),1):undefined));
    const clock = q.match(/\b(\d{1,2}):(\d\d)\b/);
    if (day && clock) {
      const startTime = clock[1]!.padStart(2,'0')+':'+clock[2];
      return {content:zh?'已修改当天的建议开始时间，请核对开放时段。':'I adjusted the start time for that day. Check opening hours.',draft:reviseDay(draft,{day:Number(day[1]),startTime},catalog)};
    }
    if (day && /free|rest day|rest on|clear|休息|留空|放空|不安排景点/i.test(q)) {
      const updated = reviseDay(draft,{day:Number(day[1]),stops:[],note:zh?'自由活动，安排午休。':'Free time for rest and meals.'},catalog);
      return {content:zh?'已留出这一天，其他日期不变。':'I left that day free and kept the other days intact.',draft:updated};
    }
    if (day && /show|what|看|安排了|有什么/i.test(q)) {
      const selected = makePlan(draft,catalog).days[Number(day[1])-1];
      if (selected) return {content:[selected.date,t(cities[selected.city].name),...selected.stops.map(id=>t(catalog.find(place=>place.id===id)!.name)),selected.agent?.note].filter(Boolean).join('\n')};
    }
    if (day && /change|replace|instead|visit|改|换|去/i.test(q)) {
      const stops = requestedSights(q,catalog);
      if (stops.length) return {content:zh?'仅修改了所选日期。':'I changed only the selected day.',draft:reviseDay(draft,{day:Number(day[1]),stops},catalog)};
    }
    if (day) return {content:zh?'可以告诉我“第 3 天 10:30 开始”或“第 3 天留空”。':'Try “Day 3 start at 10:30” or “Keep day 3 free”.'};
    if (delta || duration || (!planning && (relaxed || budget || round || shift || skip.length))) {
      const updated:PlanSpec = {...draft,
        days:duration ? Number(duration[1]) : draft.days+Number(delta?.[1]??0),
        start:shift || draft.start, roundTrip:draft.roundTrip || round,
        pace:relaxed?'Relaxed':draft.pace, budget:budget?'Value':draft.budget,
        excluded:[...new Set([...draft.excluded,...skip])],mustSee:draft.mustSee.filter(id=>!skip.includes(id)),
        details:draft.details.filter(rule=>rule.stops?.length===0)};
      if(updated.roundTrip!==draft.roundTrip)delete updated.allocation;
      else if(updated.allocation&&updated.days!==draft.days)
        updated.allocation=withDuration(makePlan(draft,catalog).preferences,updated.days).allocation;
      makePlan(updated,catalog);
      return {content:zh?'已按要求重新排程，请核对日期和景点。':'I rebuilt the draft. Check the dates and stops before saving.',draft:updated};
    }
    if (!planning && /eat|food|hotel|stay|吃|住|酒店/i.test(q)) {
      const food=/eat|food|吃/i.test(q);
      return {content:draft.cities.map(id=>{
        const c=cities[id];
        const h=c.hotels.find(item=>item.tier===draft.budget)??c.hotels[0];
        return t(c.name)+' · '+(food?t(c.food):h?t(h.area)+' — '+t(h.detail):t(c.summary));
      }).join('\n\n'),topics:draft.cities};
    }
  }
  if (!planning && /where|how|when|what|should|cost|hotel|哪里|几点|怎么|住哪|多少钱|\?|？/iu.test(q)) {
    const named = sightsInText(q,catalog);
    const sight = catalog.find(p=>named.includes(p.id));
    if(sight) return {content:[t(sight.name),sight.address,t(sight.hours??sight.note),t(sight.price),t(sight.reservation??'')].filter(Boolean).join('\n'), topics:[sight.city]};
    const city=Object.values(cities).find(c=>q.toLowerCase().includes(c.name.toLowerCase())||q.includes(c.chinese));
    if (city) return {content:t(/hotel|stay|住/.test(q.toLowerCase())?city.hotels.map(h=>h.area+' · '+h.detail).join('\n'):city.summary),topics:[city.id]};
  }
  const parsed=parseTripPrompt(q);
  if(parsed.issue) {
    const phrase=searchAtlas(q,catalog).phrases[0];
    if(phrase) return {content:phrase.card.join('\n')};
    return {content:t(parsed.issue),guide:parsed.guide};
  }
  if (!planning && /[?？]|^how |^what |^why |^can /i.test(q))
    return {content:zh?'离线时我能回答支付、网络、交通和入境准备问题，也可以帮你排行程。':'Offline I can help with payments, mobile data, transport, arrival and trip planning.'};
  const prefs=parsed.preferences;
  const pins=requestedSights(q,catalog);
  const {missing,suggestion}=resolvePins(prefs,pins,catalog);
  if(missing.length) return {content:(zh?'这些景点排不下，暂未修改行程。':'These stops do not fit. Your plan is unchanged. ')+missing.map(id=>t(catalog.find(p=>p.id===id)?.name??id)).join(', ')+(suggestion?(zh?'。建议改为 '+suggestion+' 天后重试。':' Try '+suggestion+' days.'):'')};
  const next=tripSpec(buildTrip(prefs,catalog,pins),false);
  makePlan(next,catalog);
  return {content:[...parsed.notes.map(t),zh?'已排好逐日草案。可以继续说「第二天留空」或「再加 2 天」。':'Your day-by-day draft is ready. Try “Keep day 2 free” or “Add 2 days”.'].join('\n'),draft:next};
}
