import type {Place} from './catalog';
import type {PlanSpec} from './agent';
import {sightsInText,splitRequests} from './sightNames';

const english=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
const han=['零','一','二','三','四','五','六','七','八','九','十','十一','十二','十三','十四','十五','十六','十七','十八','十九','二十'];
const enCount='(?:[0-9]{1,3}|'+english.join('|')+')';
const zhCount='(?:[0-9]{1,3}|[零一二两三四五六七八九十]{1,3})';
const units='(?:people|persons?|travell?ers?|adults?|guests?)';
const countPattern=new RegExp(
  '\\b('+enCount+')[-\\s]+'+units+'\\b|\\b(?:group|party|family) of ('+enCount+')\\b|'+
  '('+zhCount+')\\s*(?:位成人|位大人|名成人|成人|个?人(?!民|币|均))','giu');

function numberWord(text:string){
  const word=text.toLowerCase().replace('两','二');
  if(/^\d+$/.test(word))return Number(word);
  return Math.max(english.indexOf(word),han.indexOf(word));
}

// Only infer an explicit total. Multiple groups, children and rooms need a follow-up.
export function groupSize(raw:string){
  const q=raw.normalize('NFKC');
  if(/\b(?:child(?:ren)?|kids?|infants?|bab(?:y|ies)|minors?|per room|each room|more (?:adults?|people))\b|孩子|儿童|宝宝|小孩|每间|每房|额外|另加/iu.test(q))return;
  const matches=Array.from(q.matchAll(countPattern));
  if(matches.length!==1)return;
  const match=matches[0]!;
  const before=q.slice(0,match.index);
  if(/(?:\b(?:from|or|plus|minus|except|exclude|add|remove|another)\s+|[0-9+–-]|另加|加上|再加|少了|减少|去掉)$/i.test(before))return;
  if(/(?:\d|[一二两三四五六七八九十])\s*(?:[-–+至到]|or|to)\s*$/i.test(before))return;
  if(/^\s*(?:(?:per|each|plus|more|fewer)\b|每|一间|加|减少)/i.test(q.slice(match.index+match[0].length)))return;
  return numberWord(match[1]??match[2]??match[3]!);
}

export function groupEdit(raw:string){
  const q=raw.normalize('NFKC').trim().replace(/[。!！.]+$/,'').trim();
  const value=groupSize(q);
  if(value===undefined)return;
  const rest=q.replace(countPattern,'').trim();
  if(/^(?:(?:please )?(?:for|make it|change (?:it )?to|switch to|update to|set to|we (?:are|will be)|we['’]re|(?:change|set|update) (?:the |our )?(?:group|party)(?: size)? to)|请?(?:改成|改为|换成|设为|调整为|我们|我们有|共|一共))?$/i.test(rest))return value;
}

export const extraNightRequest=(q:string)=>/\b(?:(?:add|extend by) (?:an? |one |1 )?(?:extra |more |another )?night|(?:one (?:more|extra)|an extra|another|1 more|1 extra) night)\b|多住一晚|加一晚|住多一晚/iu.test(q);
export const priceRequest=(q:string)=>/\b(?:how much|price|costs?|breakdown|estimate|pricing|how expensive)\b|what.*budget|预算多少|花费|总价|多少钱|费用|贵多少/iu.test(q);

// A price or logistics question must stay read-only even if a provider
// incorrectly returns an editing tool call. An explicit request to plan wins
// over a question following it, e.g. "Plan Beijing. What will it cost?"
export function adviceOnly(raw:string){
  const q=raw.normalize('NFKC').trim();
  if(/\b(?:do not|don['’]?t|never)\s+(?:edit|change|modify|update|rebuild)\s+(?:(?:my|this|the|our) )?(?:itinerary|plan|trip|route|draft|anything)\b|\b(?:no changes|read[- ]only|just tell me)\b|不要(?:修改|调整|改动|更改)(?:行程|计划|路线|草案)|仅询价|只想知道|不用改行程/i.test(q))return true;
  if(/(?:^|[.。,!，！?？\n]\s*)(?:please\s+)?(?:plan|build|design|create|update|change|make|schedule|edit|revise|book)\b|(?:安排|规划|制定|生成)(?:一个|一条|一下|个|下)?[^，。\n?]{0,20}(?:行程|路线)|(?:请|帮我)(?:安排|规划|制定|生成|改为|改成)/i.test(q))return false;
  if(/\b(?:do not|don['’]?t)\s+(?:add|extend|move|remove|reschedule)\b|不要(?:加|延长|移动|更换|删除)|只(?:比较|看看|查询|询问)/iu.test(q))return true;
  if(priceRequest(q)&&(/[?？]$/.test(q)||extraNightRequest(q)||/^(?:预算|花费|费用|报价|价格|总价|price|cost|budget|estimate)/i.test(q)))return true;
  return /^(?:please\s+)?(?:how (?:much|expensive|long|do|can|would|should|far|early|late)|what(?:['’]s| is| will| are| would| if| do| should| does| can)|where (?:is|are|can|should|do|to|would)|which (?:area|station|train|hotel|gate)|when (?:is|are|can|should|do)|can (?:we|i) (?:pay|visit|take|use|stay|afford|book)|would (?:it|this|we|i)|do (?:i|we) need|is (?:it|there|this)|should (?:i|we)|(?:estimate|check|show|explain|calculate|compare) (?:my |our |the |this )?(?:costs?|budget|prices?|fares?|total|price difference))\b|^(?:预算|费用|总价|多少钱|怎么去|如何去|在哪|哪里|住哪|需要准备|什么时候|可以用|能不能用|如果|假如)|(?:多少钱|贵多少|费用多少|花费多少|预算多少|要多少|要多久|怎么走|怎么去|在哪下车|怎么预约)[?。!]*$/i.test(q);
}

// Extract only explicit requests. A sight in a question, a hotel address or
// a comparison is not automatically a required stop.
export function explicitSights(raw:string,catalog:Place[]){
  const text=raw.normalize('NFKC')
    .replace(/\b(?:do not|don['’]?t)\s+(?:miss|skip|exclude|leave out)\b|不要错过|别错过/gi,' include ')
    .replace(/\b(?:no need to (?:see|include|visit)|leave out|remove|drop|cut out|do not (?:include|visit|add)|don['’]?t (?:include|visit|add))\b|去掉|删掉|删除|不安排|不想看/gi,' skip ');
  const {positive,negative}=splitRequests(text);
  const included=positive.split(/[.?!。！？;\n]|\b(?:maybe|optional|near|instead of|if (?:possible|there is time))\b|附近|可选|有空再/giu)
    .filter(part=>/\b(?:must[- ]?(?:sees?|visit|include)|includes?|including|add|keep|visit|see|want to go to|make sure|definitely)\b|必去|必看|一定要|务必|想去|想看|保留|安排去|加入|加上|包含|参观/iu.test(part));
  return {
    require:[...new Set(included.flatMap(part=>sightsInText(part,catalog)))],
    skip:[...new Set(negative.filter(part=>!/\b(?:avoid|no)\s+(?:the\s+)?(?:queues?|lines?|crowds?|rush hour|traffic|hills?|stairs?|heat|waiting|taxis?|shopping|time limit)\b|避开(?:高峰|人流|人群|排队)/iu.test(part)).flatMap(part=>sightsInText(part,catalog)))],
  };
}

export function protectSelections(previous:PlanSpec|undefined,candidate:PlanSpec,raw:string,catalog:Place[]){
  const {require:include,skip}=explicitSights(raw,catalog);
  if(include.some(x=>skip.includes(x)))throw Error('Ask which sights to keep. Conflicting instructions.');
  const cityOf=new Map(catalog.map(s=>[s.id,s.city]));
  const stillInTrip=(id:string)=>candidate.cities.includes(cityOf.get(id)!);
  const priorRequired=(previous?.mustSee??[]).filter(stillInTrip);
  const mustSee=[...new Set([...priorRequired,...candidate.mustSee,...include])].filter(x=>!skip.includes(x));
  const excluded=[...new Set([...(previous?.excluded??[]),...candidate.excluded,...skip])].filter(x=>!include.includes(x));
  if(mustSee.some(x=>excluded.includes(x)))throw Error('You changed a saved must-see or exclusion. Keep these unless the traveler explicitly changes them.');
  // A group-size-only edit must never replace a hand-picked schedule.
  const justPeople=groupEdit(raw);
  if(previous&&justPeople!==undefined)return {...previous,people:justPeople};
  const people=groupSize(raw)??candidate.people??previous?.people;
  return {...candidate,mustSee,excluded,...(people!==undefined?{people}:{})};
}
