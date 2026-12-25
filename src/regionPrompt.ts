import {displayDate} from './dateText';
import {regionalClosure} from './regionAccess';
import type {Language} from './language';
import {cities,cityIds} from './catalog';
import {looseTiming,tripTiming,windowMessages} from './dateRequest';
import {toChinese} from './language';
import {splitRequests} from './sightNames';
import {parseTripPrompt} from './tripPrompt';
import {adviceOnly,travelParty,partyQuestion,regionalPartyNote} from './requestRules';
import {fitNights,nightsConflict,regionalNights} from './regionalNights';
import {stayQuestion,type StayRequest} from './stayRequest';
import {money,regionEstimate} from './regionBudget';
import {baseName,defaultRegionPlan,placeNames,regionalGuide,regionalIds,regionalDays,regionalStays,routeBases,suggestStart,
  validRegionPreferences,visitIssues,visitName,type RegionId,type RegionalPreferences} from './regionPlan';

const aliases:Partial<Record<RegionId,string[]>>={
  mo:['Macau','澳門'],hk:['HK'],tw:['臺灣','台灣'],xz:['Xizang'],sc:['Szechuan'],
  nm:['Nei Mongol'],hl:['Heilong Jiang'],yn:['Yun Nan'],sx:['Shan Xi'],sn:['Shaan Xi'],
};
const fold=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f’']/g,'')
  .replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const mentions=(query:string,label:string)=>{
  const term=fold(label);
  return !!term&&(/[\u3400-\u9fff]/u.test(term)?query.includes(term):(' '+query+' ').includes(' '+term+' '));
};
const has=(q:string,labels:string[])=>labels.some(label=>mentions(q,label));
const cityNames=cityIds.flatMap(i=>[cities[i].name,cities[i].chinese]);
const shared=new Set(['bj','sh','cq','hk']);
const ambiguous=new Set(['old town','three gorges','palace museum','capital museum','art museum','wine country','central street','the peak','shilin']);
const routeWords=/\b(?:regional|region|province|provincial)\b|全省|地区路线|省内|分区/iu;
const requestWords=/\b(?:plan|itinerary|days?|trip|tour|weeks?|route|visit|travel|vacation|nights?)\b|行程|安排|旅游|路线|旅行|规划|玩|[一二两三四五六七八九十0-9]天/iu;

// Index once on demand. Leave a city-only request to the more detailed city planner.
function indexFor(id:RegionId){
  const {region,data,stops}=regionalGuide(id);
  const regionNames=[region.name,region.chinese,...(aliases[id]??[])];
  const bases=data.bases.map(b=>[b.en,b.zh]);
  const baseLabels=[...bases.flat(),...regionNames];
  const labels=stops.map(s=>placeNames(s).filter(n=>!baseLabels.some(b=>fold(n)===fold(b))));
  return {id,regionNames,bases,labels,loose:labels.map(row=>row.filter(n=>!ambiguous.has(fold(n))))};
}
let index:ReturnType<typeof indexFor>[]|undefined;
export function regionRequest(raw:string){
  if(adviceOnly(raw)||(!requestWords.test(raw)&&!tripTiming(raw).start&&!/[一二两三四五六七八九十0-9]\s*晚/.test(raw)))return;
  const input=raw.normalize('NFKC');
  const {positive,negative}=splitRequests(input);
  const q=fold(positive),avoid=fold(negative.join(' '));
  const requested=routeWords.test(raw);
  const cityOnly=has(q,cityNames);
  const hits=(index??=regionalIds.map(indexFor)).flatMap(item=>{
    const {id,regionNames,bases,loose}=item;
    const direct=has(q,regionNames);
    const basesAsked=bases.flatMap((b,i)=>has(q,b)?[i]:[]);
    const local=basesAsked.some(i=>!bases[i]!.some(n=>cityNames.includes(n)));
    const specific=loose.some((names,i)=>has(q,names)&&!regionalGuide(id).stops[i]!.partner);
    if(!direct&&!basesAsked.length&&!specific)return [];
    return [{...item,direct,basesAsked,regional:requested||direct&&!shared.has(id)||local||specific||!cityOnly}];
  });
  if(!hits.some(h=>h.regional))return;
  if(hits.length!==1)return {multiple:true} as const;
  const hit=hits[0]!;
  const required=hit.labels.flatMap((names,i)=>has(q,names)?[i]:[]);
  const excluded=hit.labels.flatMap((names,i)=>has(avoid,names)?[i]:[]);
  // “Skip Suzhou Museum” must keep Suzhou itself available.
  const remainingNames=excluded.flatMap(i=>hit.labels[i]!).map(fold).sort((a,b)=>b.length-a.length)
    .reduce((text,name)=>text.replaceAll(name,' '),avoid);
  const blocked=hit.bases.flatMap((labels,i)=>has(remainingNames,labels)?[i]:[]);
  // Match both ends of explicit pairs even when the city appeared earlier.
  const pair=hit.bases.flatMap((labels,i)=>labels.flatMap(label=>hit.bases.flatMap((to,j)=>
    i===j?[]:to.filter(dest=>[' to ',' 到 ','到','至'].some(separator=>
      mentions(q,label+separator+dest))).map(()=>[i,j] as const))));
  const endpoint=(start:boolean)=>{
    if(pair.length===1)return pair[0]![start?0:1];
    const pre=start?/(?:^| )(?:from|start(?:ing)? (?:in|at|from)|arriv(?:e|ing) in|begin in) $/i:
      /(?:^| )(?:end(?:ing)? (?:in|at)|finish(?:ing)? in|leav(?:e|ing) from|depart(?:ing)? from|fly out of) $/i;
    return hit.bases.findIndex(labels=>labels.some(label=>{
      const k=fold(label);
      const pos=q.lastIndexOf(k);
      if(pos<0||!mentions(q,label))return false;
      return pre.test(q.slice(0,pos))||(start?/^(?:进|出发|入境|开始)/:/^(?:出(?!发)|离开|结束|返程)/).test(q.slice(pos+k.length).trimStart());
    }));
  };
  return {multiple:false,id:hit.id,required,excluded,blocked,from:endpoint(true),to:endpoint(false),
    bases:hit.basesAsked,limitBases:!hit.direct&&!requested&&!!hit.basesAsked.length&&!required.length} as const;
}

function permutations(prefix:number[]=[],left=[0,1,2,3]):number[][]{
  return [...(prefix.length?[prefix]:[]),...left.flatMap(i=>permutations([...prefix,i],left.filter(x=>x!==i)))];
}
const orders=permutations();
type Intent=Extract<ReturnType<typeof regionRequest>,{multiple:false}>;

// Four curated options per region give 64 possible nonempty visit sequences.
// A station change consumes a day. Never shorten a transfer to meet a day count.
function fit(intent:Intent,base:RegionalPreferences,count:number|undefined,fixed:boolean,stays:StayRequest<number>[]){
  const {stops}=regionalGuide(base.id);
  const target=base.order;
  let winner:RegionalPreferences|undefined,score=Infinity,near:number|undefined;
  const policies:RegionalPreferences['edges'][]=count===undefined?['smart']:['smart','both'];
  for(const order of orders){
    if(intent.required.some(i=>!order.includes(i))||order.some(i=>intent.excluded.includes(i)))continue;
    if(intent.limitBases&&order.some(i=>!intent.bases.includes(stops[i]!.base)))continue;
    if(base.id==='hl'&&!target.includes(1)&&!intent.required.includes(1)&&order.includes(1))continue;
    for(const edges of policies){
      const candidate:RegionalPreferences={...base,order,edges,extra:[]};
      const days=regionalDays(candidate);
      const bases=routeBases(days);
      if((intent.from>=0&&bases[0]!==intent.from)||(intent.to>=0&&bases.at(-1)!==intent.to))continue;
      if(intent.bases.some(i=>!bases.includes(i))||intent.blocked.some(i=>bases.includes(i)))continue;
      const moves=bases.length-1;
      if(moves>new Set(bases).size-1)continue;
      if(stays.length){
        const matched=fitNights(candidate,stays);
        if(!matched)continue;
        candidate.extra=matched.extra;
      }
      const extra=count===undefined?0:count-days.length;
      if(!stays.length&&(extra<0||extra>order.length)){
        const achievable=days.length+(extra>0?order.length:0);
        if(count!==undefined&&(near===undefined||Math.abs(count-achievable)<Math.abs(count-near)))near=achievable;
        continue;
      }
      // A free day after the first half of a paired visit also splits the pair.
      for(let i=order.length-1;i>=0&&count!==undefined&&!stays.length;i--){
        const n=regionalDays(candidate).length;
        if(n>=count)break;
        const maybe=[...candidate.extra,order[i]!];
        if(regionalDays({...candidate,extra:maybe}).length<=count)candidate.extra=maybe;
      }
      if(count!==undefined&&regionalDays(candidate).length!==count)continue;
      let issues=visitIssues(candidate);
      if(!fixed&&issues.length){
        const better=suggestStart(candidate);
        if(better){candidate.start=better;issues=visitIssues(candidate)}
      }
      if(issues.some(x=>x.season||regionalClosure(stops[x.index]!.key,x.date)))continue;
      const missing=target.filter(i=>!order.includes(i)).length;
      const added=order.filter(i=>!target.includes(i)&&!intent.required.includes(i)).length;
      const reverse=order.reduce((n,i,j)=>n+order.slice(0,j).filter(a=>target.includes(i)&&target.indexOf(a)>target.indexOf(i)).length,0);
      const value=issues.length*200+missing*24+added*9+candidate.extra.length*11+
        (edges==='both'?3:0)+moves*2+reverse*2+order.reduce((n,i,j)=>n+(target.indexOf(i)===j?0:1),0);
      if(value<score){winner=candidate;score=value}
    }
  }
  return {winner,near};
}

export function regionalPrompt(raw:string,lang:Language){
  const q=raw.trim().normalize('NFKC');
  const intent=regionRequest(q);
  if(!intent)return;
  const zh=lang==='zh';
  const t=(en:string,cn:string)=>zh?cn:en;
  // Several regions, or a region plus distant cities, work better in the city planner.
  if(intent.multiple&&!parseTripPrompt(q).issue)return;
  if(intent.multiple)return {content:t('Which region should we plan first? Offline regional trips cover one area at a time. Use the city planner for a route across several supported cities.',
    '想先安排哪个地区？地区路线每次规划一区。跨地区串联已支持的城市，可用城市规划器。')};
  const {id}=intent;
  const dates=looseTiming(q);
  if(dates.issue){
    const warning=windowMessages[dates.issue];
    return {content:zh?toChinese(warning):warning};
  }
  const start=dates.start;
  const {party,ambiguous}=travelParty(q),people=party?.people;
  if(ambiguous)return {content:t(partyQuestion,toChinese(partyQuestion))};
  if(people!==undefined&&(people<1||people>20))return {content:t('Choose between 1 and 20 travellers.','请选择 1 至 20 位游客。')};
  if(start&&!validRegionPreferences({...defaultRegionPlan(id),start}))
    return {content:t('Use a valid arrival date from today onward, in YYYY-MM-DD format.','请用 YYYY-MM-DD 填写今天或以后的有效抵达日期。')};
  const base=defaultRegionPlan(id,start);
  if(people)base.people=people;
  if(/\b(?:premium|luxury|splurge)\b|高端|豪华/i.test(q))base.budget='Premium';
  else if(/\b(?:value|cheap|affordable|budget trip|on a budget|low budget)\b|经济|省钱|低预算/i.test(q))base.budget='Value';
  base.relaxed=/\b(?:slow|relaxed|leisurely|one stop per day)\b|慢游|慢节奏|轻松|每天一站/i.test(q);
  const g=regionalGuide(id);
  const name=t(g.region.name,g.region.chinese);
  const {stays,ambiguous:unclear}=regionalNights(dates.rest,id);
  if(unclear)return {content:t(stayQuestion,toChinese(stayQuestion))};
  const nights=stays.reduce((n,s)=>n+s.nights,0);
  if(nights&&dates.length!==undefined&&dates.length!==nights+1)
    return {content:t(windowMessages.end,toChinese(windowMessages.end))};
  const count=dates.length??(nights?nights+1:undefined);
  if(id==='hl'&&intent.required.includes(1)&&!base.order.includes(1))
    return {content:t('Harbin’s ice park is seasonal. Check the winter opening dates or choose a different stop.',
      '哈尔滨冰雪大世界为季节性项目。请核对当季开放日或换一个景点。')};
  const {winner:p,near}=fit(intent,base,count,!!start,stays);
  if(!p){
    if(stays.length){
      const warning=t(nightsConflict,toChinese(nightsConflict));
      const alternate=fit(intent,base,count,!!start,[]).winner??fit(intent,base,undefined,!!start,[]).winner;
      if(!alternate)return {content:warning};
      const altDays=regionalDays(alternate);
      const places=regionalStays(altDays);
      const same=places.length===stays.length&&places.every((item,i)=>item.base===stays[i]!.city);
      if(!same)return {content:warning};
      const idea=places.map(row=>baseName(g.data.bases[row.base]!,lang)+t(' '+row.nights+(row.nights===1?' night':' nights'),'住 '+row.nights+' 晚')).join(t(', ','，'));
      const n=altDays.length;
      return {content:warning+'\n'+t('One option for '+n+' days in '+name+' · ',name+' '+n+' 天可选方案 · ')+idea};
    }
    if(count!==undefined&&near!==undefined&&near!==count)return {content:t(
      name+' · These stops and transfers don’t fit into '+count+' days. Try '+near+' days or change a stop.',
      name+' · '+count+' 天排不下这些景点和交通。试试 '+near+' 天或调整景点。')};
    return {content:t(name+' · These stops don’t fit. Check the dates, season and direction of travel or try one fewer stop.',
      name+' · 排不下所有景点。请核对日期、季节和行进方向，或减少一个景点。')};
  }
  const days=regionalDays(p);
  const cost=regionEstimate(p,days);
  const warn=visitIssues(p,days);
  const places=routeBases(days).map(i=>baseName(g.data.bases[i]!,lang)).join(' → ');
  const summary=name+' · '+days.length+t(days.length===1?' day':' days',' 天')+' · '+places;
  return {regional:p,content:[summary,
    party?.children||party?.seniors?t(regionalPartyNote,toChinese(regionalPartyNote)):'',
    dates.inferred?t(windowMessages.inferred,toChinese(windowMessages.inferred)):'',
    dates.about?t(windowMessages.about,toChinese(windowMessages.about)):'',
    !start?t('Suggested arrival · ','建议抵达 · ')+displayDate(p.start,lang):'',
    cost.requiresQuote?'':t('Estimated group cost · ','全组预估 · ')+money(cost.currency,cost.total,zh)+t(' excluding travel to and from this region.','，未含抵离当地的大交通。'),
    warn.length?t('Check opening on ','核实开放安排 · ')+warn.map(w=>displayDate(w.date,lang)+' '+visitName(g.stops[w.index]!,lang)).join(' · '):'',
    t(g.data.tip,g.data.tipZh),
    t('Open the draft for daily plans and the checklist.','打开草稿查看每日安排和行前清单。'),
  ].filter(Boolean).join('\n')};
}
