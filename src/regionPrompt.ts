import type {Language} from './language';
import {cities,cityIds} from './catalog';
import {requestedDays} from './tripPrompt';
import {chinaDate,nextDate} from './planner';
import {splitRequests} from './sightNames';
import {adviceOnly,groupSize} from './requestRules';
import {money,regionEstimate} from './regionBudget';
import {baseName,defaultRegionPlan,placeNames,regionalGuide,regionalIds,regionalDays,routeBases,suggestStart,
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
const requestWords=/\b(?:plan|itinerary|days?|trip|tour|weeks?|route|visit|travel|vacation)\b|行程|安排|旅游|路线|旅行|规划|玩|[一二两三四五六七八九十0-9]天/iu;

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
  if((!requestWords.test(raw)&&!/\d{4}-\d\d-\d\d/.test(raw))||adviceOnly(raw))return;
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
function fit(intent:Intent,base:RegionalPreferences,count:number|undefined,fixed:boolean){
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
      const extra=count===undefined?0:count-days.length;
      if(extra<0||extra>order.length){
        const achievable=days.length+(extra>0?order.length:0);
        if(count!==undefined&&(near===undefined||Math.abs(count-achievable)<Math.abs(count-near)))near=achievable;
        continue;
      }
      // A free day after the first half of a paired visit also splits the pair.
      for(let i=order.length-1;i>=0&&count!==undefined;i--){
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
      if(issues.some(x=>x.season))continue;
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
  if(intent.multiple)return {content:t('Which region should we plan first? Offline regional trips cover one area at a time. Use the city planner for a route across several supported cities.',
    '想先安排哪个地区？地区路线每次规划一区。跨地区串联已支持的城市，可用城市规划器。')};
  const {id}=intent;
  const dates=q.match(/(?:20\d\d|2100)-\d\d-\d\d/g)??[];
  const date=dates[0];
  const start=date??(/\btoday\b|今天/i.test(q)?chinaDate():/\btomorrow\b|明天/i.test(q)?nextDate(chinaDate(),1):undefined);
  const badDate=!date&&/\d+月|\d{1,4}[/-]\d+|\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/i.test(q);
  const people=groupSize(q);
  if(people!==undefined&&(people<1||people>20))return {content:t('Choose between 1 and 20 travelers.','请选择 1 至 20 位游客。')};
  if(/\b(?:children|child|kids?|babies|infants?)\b|儿童|小孩|孩子|宝宝/iu.test(q))
    return {content:t('Regional budgets use adult rates. Please give the total group size in travelers and check child fares separately.',
      '地区预算按成人估算。请提供总人数，儿童票价需另行核实。')};
  if(badDate||(start&&(!validRegionPreferences({...defaultRegionPlan(id),start})||start<chinaDate())))
    return {content:t('Use a valid arrival date from today onward, in YYYY-MM-DD format.','请用 YYYY-MM-DD 填写今天或以后的有效抵达日期。')};
  const base=defaultRegionPlan(id,start);
  if(people)base.people=people;
  if(/\b(?:premium|luxury|splurge)\b|高端|豪华/i.test(q))base.budget='Premium';
  else if(/\b(?:value|cheap|affordable|budget trip|on a budget|low budget)\b|经济|省钱|低预算/i.test(q))base.budget='Value';
  base.relaxed=/\b(?:slow|relaxed|leisurely|one stop per day)\b|慢游|慢节奏|轻松|每天一站/i.test(q);
  const g=regionalGuide(id);
  const name=t(g.region.name,g.region.chinese);
  const requested=requestedDays(q);
  let count=requested;
  if(dates.length>1){
    const length=(Date.parse(dates[1]!)-Date.parse(dates[0]!))/86400000+1;
    if(dates.length!==2||!Number.isInteger(length)||length<1||nextDate(dates[0]!,length-1)!==dates[1]||
      (requested!==undefined&&length!==requested))
      return {content:t('Check the dates and trip length. Count both arrival and departure days.',
        '请核对日期与天数，抵达日和离开日都计入行程。')};
    count=length;
  }
  if(id==='hl'&&intent.required.includes(1)&&!base.order.includes(1))
    return {content:t('Harbin’s ice park is seasonal. Check the winter opening dates or choose a different stop.',
      '哈尔滨冰雪大世界为季节性项目。请核对当季开放日或换一个景点。')};
  const {winner:p,near}=fit(intent,base,count,!!start);
  if(!p){
    if(count!==undefined&&near!==undefined&&near!==count)return {content:t(
      'I can’t fit '+name+' into '+count+' days with those stops and transfers. Try '+near+' days or change a stop.',
      name+'按现有景点和转场无法排成 '+count+' 天。可尝试 '+near+' 天或调整景点。')};
    return {content:t('I couldn’t fit all those choices in '+name+'. Check the dates, season and direction of travel or try one fewer stop.',
      name+'暂时排不下这些要求，请核对日期、季节和旅行方向，或减少一个景点。')};
  }
  const days=regionalDays(p);
  const cost=regionEstimate(p,days);
  const warn=visitIssues(p,days);
  const places=routeBases(days).map(i=>baseName(g.data.bases[i]!,lang)).join(' → ');
  const summary=name+' · '+days.length+t(days.length===1?' day':' days',' 天')+' · '+places;
  return {regional:p,content:[summary,
    !start?t('Suggested arrival · ','建议抵达 · ')+p.start:'',
    cost.requiresQuote?'':t('Estimated group cost · ','全组预估 · ')+money(cost.currency,cost.total)+t(' excluding travel to and from this region.','，未含抵离当地的大交通。'),
    warn.length?t('Check opening on ','核实开放安排 · ')+warn.map(w=>w.date+' '+visitName(g.stops[w.index]!,lang)).join(' · '):'',
    t(g.data.tip,g.data.tipZh),
    t('Open the draft below for each day and the checklist.','打开下方草案查看逐日行程和行前清单。'),
  ].filter(Boolean).join('\n')};
}
