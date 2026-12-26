import {sightTitle} from './sightTitle';
import {shortAdmission} from './notices';
import {displayDate,tripRange} from './dateText';
import {looseTiming,requestedArrival,tripTiming,windowMessages} from './dateRequest';
import {regionalPrompt} from './regionPrompt';
import {adviceOnly,extraNightRequest,groupEdit,priceRequest,travelParty,setParty,partyNote} from './requestRules';
import { addNight,planAdvice,planningNotes,cityComparison,requestedStay } from './planAdvice';
import { withDuration } from './planner';
import { guides } from './essentials';
import { topicGuide } from './topicGuide';
import { cities, type Place } from './catalog';
import { searchAtlas } from './discovery';
import { requestedSights } from './intent';
import { makePlan, reviseDay, tripSpec, type PlanSpec } from './agent';
import { buildTrip, resolvePins } from './planner';
import { parseTripPrompt } from './tripPrompt';
import { sightsInText, splitRequests } from './sightNames';
import { toChinese, type Language } from './language';
import {asksWhere,findTheme,firstTrip,themeReply} from './tripIntent';
import {bestRoute,countryInText,entryNotes,mainlandStays} from './entryCheck';
import {findKnowHow} from './knowHowIndex';
import {knowHow} from './knowHow';
import {holidayWarnings} from './holidays';
import {placesFor} from './sightNames';
import {tripRoute} from './planner';

export type AgentReply = {content:string; regional?:import('./regionPlan').RegionalPreferences; draft?:PlanSpec; topics?:string[]; guide?:string};

const asksEntry=/\b(?:visas?|visa[- ]free|immigration|passports?|entry (?:rules|requirements)|(?:enter|allowed into|get into) china|transit without)\b|签证|免签|入境|过境/iu;
/** What this passport needs, for the current draft when there is one. */
function entryAnswer(q:string,draft:PlanSpec|undefined,catalog:Place[],zh:boolean):AgentReply|undefined{
  if(!asksEntry.test(q))return;
  const country=countryInText(q);
  if(!country)return;
  const i=zh?1:0;
  const days=draft?makePlan(draft,catalog).days:undefined;
  const stays=days&&mainlandStays(days);
  const cities=draft?.cities??[];
  const length=stays?.length?Math.max(...stays.map(stay=>stay.days)):tripTiming(q).length??10;
  const route=bestRoute({country:country.code,days:length,onward:true,start:draft?.start,cities,entries:stays?.length??1});
  return {topics:['visa','arrival-card'],content:[
    (zh?country.zh+'普通护照 · ':country.en+' passport · ')+route.title[i],
    (zh?'按在内地停留 '+length+' 天判断。':'Checked for '+length+' days in the mainland. ')+route.detail[i],
    ...entryNotes({cities,entries:stays?.length??1}).map(note=>note[i]),
    zh?'规则会变化，订机票前请打开“签证入境”核对官方页面。':'Rules change. Open Entry requirements and check the official page before you book flights.',
  ].join('\n')};
}
const offlineHelp=(zh:boolean)=>zh?'离线可查签证、支付、上网、交通、点餐、就医和退税，也能排行程。试试“北京西安 7 天”或“地铁怎么坐”。':
  'Offline topics include visas, payments, internet, transport, food, health, tax refunds and trip planning. Try “7 days in Beijing and Xi’an” or “How do I ride the metro?”';
const question=/[?？]|^(?:how|what|which|can|could|do|does|is|are|should|where|when|why|will|need)\b|\b(?:how (?:do|to|can)|do i need|can i|is it|what if|what about)\b|怎么|如何|吗|能不能|可以|需要|怎样|哪里|多少|什么/iu;
function practicalAnswer(q:string,zh:boolean):AgentReply|undefined{
  const best=findKnowHow(q,1)[0];
  if(!best||best.score<4)return;
  const {answer,steps}=knowHow[best.id],i=zh?1:0;
  return {content:[best.title[i],answer[i],...steps.slice(0,4).map((step,n)=>(n+1)+'. '+step[i])].join('\n'),topics:[best.id]};
}

export function localAgent(text:string, draft:PlanSpec|undefined, bundled:Place[], lang:Language):AgentReply {
  const zh = lang === 'zh';
  const lijiang=draft?draft.cities.includes('lijiang')&&!draft.cities.includes('dali'):/lijiang|丽江/i.test(text)&&!/\bdali\b(?! old)|大理(?!古城)/i.test(text);
  const catalog=placesFor(lijiang,bundled);
  const t = (s:string) => zh ? toChinese(s) : s;
  const q = text.trim().normalize('NFKC');
  const topic = /alipay|wechat pay|cash|payment|credit card|\bpay\b|支付|现金|信用卡/i.test(q) ? 'Payments'
    : /sim\b|roaming|internet|mobile data|wi-?fi|流量|上网|电话卡/i.test(q) ? 'Connectivity'
    : /visa|immigration|entry rules|passport|入境|签证|护照/i.test(q) ? 'Arrival'
    : /12306|trains?\b|metro|subway|didi|taxi|rail|地铁|火车|高铁|打车/i.test(q) ? 'Transport' : undefined;
  const day = q.match(/(?:\bday\s*|第\s*)(\d+)\s*天?/i);
  const readOnly=adviceOnly(q);
  const timing=looseTiming(q);
  const planning = !readOnly&&(timing.length!==undefined||!!timing.start||/\b(?:\d+|[a-z]+)[- ]nights\b|\b(?:1|one|a)[- ]night\b|[一二两三四五六七八九十0-9]晚|itinerary|行程|规划|plan (?:a|my)/i.test(q));
  const edits=!!draft&&(!!day||/\b(?:add|remove|skip|change|replace|make it)\b|增加|去掉|改成|换成/iu.test(q));
  // “Do I need a visa for 12 days?” gives a length but does not ask for a plan.
  if(!edits&&!/\b(?:plan|itinerary)\b|行程|规划/iu.test(q)){
    const entry=entryAnswer(q,draft,bundled,zh);
    if(entry)return entry;
  }
  const theme=!draft&&!planning&&asksWhere(q)&&!/\b(?:stay|hotels?|eat|toilets?|buy|exchange|station)\b|住|酒店|厕所|买|车站/iu.test(q)?findTheme(q)??firstTrip:undefined;
  if(theme&&!sightsInText(q,catalog).length&&!Object.values(cities).some(c=>q.toLowerCase().includes(c.name.toLowerCase())||q.includes(c.chinese)))
    return {content:themeReply(theme,zh),topics:theme.picks.slice(0,3).map(pick=>pick.city)};
  if(!draft&&!readOnly&&(!topic||planning)){
    const response=regionalPrompt(q,lang);
    if(response)return response;
  }
  const arrival=draft&&!readOnly?requestedArrival(q):undefined;
  if(draft&&arrival){
    if(arrival.issue)return {content:t(windowMessages[arrival.issue])};
    if(arrival.days!==undefined&&arrival.days!==draft.days)return {content:t(windowMessages.length)};
    if(arrival.start){
      const shifted={...draft,start:arrival.start};
      try{
        const trip=makePlan(shifted,catalog);
        const dates=tripRange(shifted.start,trip.days.at(-1)!.date,lang);
        return {draft:shifted,content:[dates,zh?'日期已更新，请核对车票和酒店日期。':'Dates updated. Check train tickets and hotel dates.',arrival.inferred?t(windowMessages.inferred):''].filter(Boolean).join('\n')};
      }catch{return {content:t(windowMessages.closed)}}
    }
  }
  if(draft&&(!day||readOnly)){
    const party=groupEdit(q);
    if(party!==undefined){
      if(party<1||party>20)return {content:t('Choose between 1 and 20 travellers.')};
      const next=setParty(draft,travelParty(q).party!);
      makePlan(next,catalog);
      const message=zh?'已更新人数，日期和景点不变。':'Group size updated. Dates and stops are unchanged.';
      return {content:message+(next.children||next.seniors?'\n'+t(partyNote):''),draft:next};
    }
    const comparison=cityComparison(q,draft,catalog,lang);
    if(comparison)return {content:comparison};
    const night=!readOnly&&extraNightRequest(q);
    const advice=priceRequest(q)?'budget':
      /checklist|prepare|before (?:i |we )?(?:go|leave)|行前|准备什么|出发前/i.test(q)?'prepare':
      /which station|between (?:the )?cities|train(?:s)? (?:do|to|between)|怎么换城|哪[个座]站|哪趟车|城际交通/i.test(q)?'transport':
      /where (?:should|can|to)|which area|which neighbou?rhood|住哪|住在什么/i.test(q)&&/stay|hotel|住/i.test(q)?'stay':undefined;
    if(night||advice){
      const trip=makePlan(draft,catalog);
      if(night){
        const stay=requestedStay(trip,q);
        if(stay===undefined)return {content:zh?'想在哪一站多住一晚？如果是往返路线，请在规划页选择对应的那一站。':'Which city should get the extra night? For a repeated city, pick the stay in Nights by city.'};
        return {content:zh?'已多留一晚，后续日期顺延。请核对返程时间。':'Night added. Later dates have shifted. Check your new departure.',draft:addNight(draft,stay,catalog)};
      }
      if(advice)return {content:planAdvice(trip,catalog,advice,lang,true)};
    }
  }
  if(!edits&&(!planning||/how (?:do|can|to)|怎么/i.test(q))&&(question.test(q)||q.length<40)&&!(draft&&/\b(?:eat|stay)\b|吃什么|住哪/i.test(q))){
    const practical=practicalAnswer(q,zh);
    if(practical)return practical;
  }
  if (topic && (!planning || /how (do|can)|怎么买|怎么用/i.test(q))) {
    const entry = guides[topic];
    return {content:entry.steps.map((v,i) => (i+1)+'. '+v[zh?1:0]).join('\n\n'), topics:[topicGuide[topic]]};
  }
  if (draft) {
    const skip = splitRequests(q).negative.flatMap(part => sightsInText(part,catalog));
    const delta = q.match(/(?:add|extend by|\+|加|增加)\s*(\d+)\s*(?:days?|天)/i);
    const duration = q.match(/(?:make it|change to|改为|改成|调整到)\s*(\d+)\s*(?:days?|天)/i);
    const relaxed = /more relaxed|slower|slow down|轻松|放慢/i.test(q);
    const budget = /cheaper|less expensive|lower (?:my |the )?budget|省钱|更便宜/i.test(q);
    const round = /round trip|往返/i.test(q);
    const clock = q.match(/\b(\d{1,2}):(\d\d)\b/);
    if (!readOnly && day && clock) {
      const startTime = clock[1]!.padStart(2,'0')+':'+clock[2];
      return {content:zh?'当天的出发时间已调整，请核对开放时间。':'Start time updated. Check opening hours.',draft:reviseDay(draft,{day:Number(day[1]),startTime},catalog)};
    }
    if (!readOnly && day && /free|rest day|rest on|clear|休息|留空|放空|不安排景点/i.test(q)) {
      const updated = reviseDay(draft,{day:Number(day[1]),stops:[],note:zh?'自由活动，安排午休。':'Free time for rest and meals.'},catalog);
      return {content:zh?'已留出这一天，其他日期不变。':'Day left free. Other days are unchanged.',draft:updated};
    }
    if (day && /show|what|看|安排了|有什么/i.test(q)) {
      const selected = makePlan(draft,catalog).days[Number(day[1])-1];
      if (selected) return {content:[displayDate(selected.date,zh?'zh':'en'),t(cities[selected.city].name),...selected.stops.map(id=>t(sightTitle(catalog.find(place=>place.id===id)!.name))),selected.agent?.note].filter(Boolean).join('\n')};
    }
    if (!readOnly && day && /change|replace|instead|visit|改|换|去/i.test(q)) {
      const stops = requestedSights(q,catalog);
      if (stops.length) return {content:zh?'只调整了这一天。':'Only the selected day changed.',draft:reviseDay(draft,{day:Number(day[1]),stops},catalog)};
    }
    if (day) return {content:zh?'试试“第 3 天 10:30 开始”或“第 3 天留空”。':'Try “Day 3 start at 10:30” or “Keep day 3 free”.'};
    if (!readOnly && (delta || duration || (!planning && (relaxed || budget || round || skip.length)))) {
      const updated:PlanSpec = {...draft,
        days:duration ? Number(duration[1]) : draft.days+Number(delta?.[1]??0),
        roundTrip:draft.roundTrip || round,
        pace:relaxed?'Relaxed':draft.pace, budget:budget?'Value':draft.budget,
        excluded:[...new Set([...draft.excluded,...skip])],mustSee:draft.mustSee.filter(id=>!skip.includes(id)),
        details:draft.details.filter(rule=>rule.stops?.length===0)};
      if(updated.roundTrip!==draft.roundTrip)delete updated.allocation;
      else if(updated.allocation&&updated.days!==draft.days)
        updated.allocation=withDuration(makePlan(draft,catalog).preferences,updated.days).allocation;
      makePlan(updated,catalog);
      return {content:zh?'草稿已更新，保存前请核对日期和景点。':'Draft updated. Check dates and stops before saving.',draft:updated};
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
  if (!planning && /where|how|when|what|should|cost|hotel|\bis\b|\bare\b|\bcan\b|哪里|几点|怎么|住哪|多少钱|什么|吗|\?|？/iu.test(q)) {
    const named = sightsInText(q,catalog);
    const sight = catalog.find(p=>named.includes(p.id));
    if(sight) return {content:[t(sightTitle(sight.name)),sight.address,t(sight.hours??sight.note),shortAdmission(sight,undefined,zh),t(sight.reservation??'')].filter(Boolean).join('\n'), topics:[sight.city]};
    const city=Object.values(cities).find(c=>q.toLowerCase().includes(c.name.toLowerCase())||q.includes(c.chinese));
    if (city&&/\b(?:food|eat|dish(?:es)?|restaurants?|cuisine)\b|吃|美食|菜/iu.test(q))
      return {content:[t(city.food),...(city.dishes??[]).map(d=>(zh?d.chinese:d.name+' · '+d.chinese)+'\n'+t(d.description))].join('\n\n'),topics:[city.id,'food']};
    if (city&&/weather|temperature|climate|rain|cold|hot|when (?:to|should|is)|best (?:time|month|season)|天气|气温|下雨|冷|热|什么时候|几月|季节/iu.test(q))
      return {content:[t(city.name)+' · '+t(city.bestSeason??''),t(city.insiderTips?.[0]??city.summary),zh?'出发前几天可在“今天”页查看当地预报。':'Open Today in the app a few days before you go for the local forecast.'].join('\n'),topics:[city.id]};
    if (city) return {content:t(/hotel|stay|住/.test(q.toLowerCase())?city.hotels.map(h=>h.area+' · '+h.detail).join('\n'):city.summary),topics:[city.id]};
  }
  if(readOnly&&!draft)return {content:offlineHelp(zh)};
  if(readOnly)return {content:zh?'行程未变。离线可查预算、住宿、交通和行前准备。':'Trip unchanged. Check costs, stays, transport and trip preparation offline.'};
  const parsed=parseTripPrompt(q);
  if(parsed.issue) {
    const phrase=searchAtlas(q,catalog).phrases[0];
    if(phrase) return {content:phrase.card.join('\n')};
    const idea=findTheme(q);
    if(idea&&!parsed.guide)return {content:themeReply(idea,zh),topics:idea.picks.slice(0,3).map(pick=>pick.city)};
    return {content:t(parsed.issue),guide:parsed.guide};
  }
  if (!planning && /[?？]|^how |^what |^why |^can /i.test(q))
    return {content:offlineHelp(zh)};
  const prefs=parsed.preferences;
  const pins=requestedSights(q,catalog);
  const {missing,suggestion}=resolvePins(prefs,pins,catalog);
  if(missing.length) return {content:(zh?'这些景点排不下，暂未修改行程。':'These stops do not fit. Your plan is unchanged. ')+missing.map(id=>t(sightTitle(catalog.find(p=>p.id===id)?.name??id))).join(', ')+(suggestion?(zh?'。建议改为 '+suggestion+' 天后重试。':' Try '+suggestion+' days.'):'')};
  const next={...tripSpec(buildTrip(prefs,catalog,pins),false),...parsed.party};
  const planned=makePlan(next,catalog);
  const people=prefs.people?(zh?' · '+prefs.people+' 人':' · '+prefs.people+(prefs.people===1?' traveller':' travellers')):'';
  const route=tripRoute(planned.preferences).map(city=>t(cities[city].name)).join(' → ')+' · '+planned.days.length+(zh?' 天':planned.days.length===1?' day':' days')+people;
  const holidays=holidayWarnings(prefs.start,planned.days.at(-1)!.date,zh).slice(0,1).map(item=>item.title+'\n'+item.detail);
  return {content:[route,...parsed.notes.map(t),...planningNotes(planned,catalog,lang),...holidays,zh?'草稿已生成。可继续调整，如“第二天留空”或“再加 2 天”。':'Draft ready. Try “Keep day 2 free” or “Add 2 days”.'].join('\n'),draft:next};
}
