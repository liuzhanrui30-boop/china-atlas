import {cities,cityIds,type CityId} from './catalog';
import {durationDays} from './dateRequest';
import {normalize} from './sightNames';

const aliases:Partial<Record<CityId,string[]>>={
  beijing:['Peking'],guangzhou:['Canton'],hongkong:['HK'],xian:["Xi'an",'Xi’an','Xi An','Xian'],
  chongqing:['Chungking'],urumqi:['Urumqi','Urumchi'],xiamen:['Amoy'],nanjing:['Nanking'],macao:['Macau','澳門'],taipei:['臺北'],kashgar:['Kashi'],huangshan:['Yellow Mountain'],
};
const labels=cityIds.flatMap(id=>[cities[id].name,cities[id].chinese,...(aliases[id]??[])].map(label=>({id,label})));
const count='(?:(?<![a-z0-9])(?:[0-9]{1,2}|a|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[- ]*nights?\\b|(?:[0-9]{1,2}|[一二两三四五六七八九十]{1,3})\\s*晚(?!上|饭|餐|间))';
export type StayRequest<T=CityId>={city:T;nights:number};
export const requestedStays=(raw:string)=>matchStays(raw,labels);
// “Beijing 3 days, Xi’an 4 days” means three nights, then three nights and a departure day.
const dayCount=new RegExp('(?<![a-z0-9])([0-9]{1,2}|one|two|three|four|five|six|seven|eight|nine|ten)[- ]*days?\\b|([0-9]{1,2}|[一二两三四五六七八九十]{1,2})\\s*天','giu');
export function daysAsNights(raw:string):string|undefined{
  const text=raw.normalize('NFKC');
  let found=Array.from(text.matchAll(dayCount),m=>({index:m.index,text:m[0],n:durationDays(m[0])??0}));
  if(found.length<2)return;
  // A total such as “10 days: 3 days in …” can stand beside the parts.
  const sum=found.reduce((n,item)=>n+item.n,0),total=found.find(item=>item.n*2===sum&&found.length>2);
  if(total)found=found.filter(item=>item!==total);
  const last=found.at(-1)!;
  if(found.length<2||last.n<2||found.some(item=>!item.n))return;
  let out=text;
  for(const item of [...found,...total?[total]:[]].sort((a,b)=>b.index-a.index)){
    const word=item===total?' ':(item===last?item.n-1:item.n)+' nights ';
    out=out.slice(0,item.index)+word+out.slice(item.index+item.text.length);
  }
  const {stays,ambiguous}=requestedStays(out);
  return !ambiguous&&stays.length===found.length?out:undefined;
}
export const stayQuestion='How many nights in each city? For example, 3 nights in Beijing and 2 nights in Shanghai.';

// Match each count once. If a mixed sentence permits two interpretations,
// leave the itinerary untouched and ask the traveler to clarify the stays.
export function matchStays<T>(raw:string,labels:{id:T;label:string}[]){
  const text=raw.normalize('NFKC');
  const total=Array.from(text.matchAll(new RegExp(count,'ig'))).length;
  const empty={stays:[] as StayRequest<T>[],ambiguous:false,total};
  if(!total)return empty;
  const part=labels.map(({label})=>{
    const name=label.replace(/[.*+?^$}{()|[\]\\]/g,'\\$&');
    return /^[a-zü]/i.test(label)?'(?<![a-z])'+name+'(?![a-z])':name;
  }).join('|');
  const nightsFirst=new RegExp('('+count+')\\s*(?:in|at|住在|在)?\\s*('+part+')','ig');
  const nameFirst=new RegExp('('+part+')[ ,:，、-]*(?:for|stay|staying|住|只住|住上|停留)?\\s*('+count+')','ig');
  const pairs=(regex:RegExp,before:boolean)=>Array.from(text.matchAll(regex),m=>{
    const term=m[before?2:1]!;
    const token=m[before?1:2]!;
    const city=labels.find(l=>normalize(l.label)===normalize(term))!.id;
    const nights=durationDays(token.replace(/nights?/i,'days').replace(/晚/,'天'))??0;
    return {index:m.index!,end:m.index!+m[0].length,city,nights};
  });
  const a=pairs(nightsFirst,true),b=pairs(nameFirst,false);
  const matches=a.length===total?a:b.length===total?b:[...a,...b].sort((x,y)=>x.index-y.index);
  if(matches.length!==total||matches.some((r,i)=>r.nights<1||i>0&&r.index<matches[i-1]!.end)||
     (a.length===total&&b.length===total&&a.some((r,i)=>r.city!==b[i]?.city)))return {...empty,ambiguous:total>1};
  return {total,ambiguous:false,stays:matches.map(({city,nights})=>({city,nights}))};
}

// Each move occupies the destination's day. The departure day adds no new
// night. An open-jaw trip and a return to the same city have different blocks.
export function bookedBlocks(stays:StayRequest[],route:CityId[]){
  if(!stays.length||!route.length)return;
  const loop=route.length>1&&route[0]===route.at(-1);
  if(stays.length!==route.length&&!(loop&&stays.length===route.length-1))return;
  if(!stays.every((s,i)=>s.city===route[i]))return;
  const allocation=route.map((_,i)=>stays[i]?.nights??0);
  allocation[allocation.length-1]!++;
  return {allocation,days:allocation.reduce((a,b)=>a+b,0)};
}
