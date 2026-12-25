import {missingCity} from './prefectures';
import {sightTitle} from './sightTitle';
import {possibleClosure,regionalClosure} from './regionAccess';
import locations from './regionLocations.json';
import cityPoints from './dayPoints.json';
import blueprints from './regionRoutes.json';
import {regions} from './regions';
import {regionIdeas} from './regional';
import {entryRules} from './entryRules';
import {sources} from './catalog';
import {railLinks} from './partnerLinks';
import {budgets,chinaDate,nextDate,openOn,seasonFits} from './planner';
import {lastArrival} from './dates';
import {visit} from './visit';
import type {Language} from './language';
import {searchText,searchWords} from './searchWords';
import {normalize} from './sightNames';

export type RegionId = keyof typeof blueprints;
export function isRegionId(id:unknown):id is RegionId {
  return typeof id==='string' && Object.hasOwn(blueprints,id);
}
export type Base = typeof blueprints.ah.bases[number];
export type EdgePolicy = 'smart'|'both'|'none';
export type RegionalPreferences = {
  id:RegionId;
  start:string;
  order:number[];
  people:number;
  budget:typeof budgets[number];
  edges:EdgePolicy;
  relaxed:boolean;
  // Each occurrence adds one free day after this visit, even after reordering.
  extra:number[];
};
export type RegionalDay = {
  kind:'arrive'|'visit'|'transfer'|'free'|'leave';
  date:string;
  base:number;
  end:number;
  picks:number[];
};
export type RegionalStay = {
  base:number;
  checkIn:string;
  checkOut:string;
  nights:number;
};

export const localCurrency = (id:RegionId):'HKD'|'MOP'|'TWD'|'CNY' => id==='hk'?'HKD':id==='mo'?'MOP':id==='tw'?'TWD':'CNY';
export const travelRules = (id:RegionId) => entryRules[id==='hk'?1:id==='mo'?2:id==='tw'?3:0];
export const trainsFor = (id:RegionId) => id==='tw'
  ? railLinks.taiwan
  : id==='hk'||id==='mo'||id==='xz'?undefined:sources.train;
const aliases:Partial<Record<RegionId,string>>={
  bj:'Peking Forbidden City Great Wall',gd:'Canton',fj:'Amoy Gulangyu',sn:'Xian terracotta warriors',
  xj:'Urumchi Urumqi Kashi',sc:'Szechuan Pandas',mo:'Macau',hk:'HK Kowloon',hn:'Avatar mountains',yn:'Yun Nan',
  xz:'Xizang',nm:'Nei Mongol',sh:'The Bund',js:'Nanking',gx:'Li Jiang',gs:'Mogao grottoes',zj:'Longjing tea',
};

export function guideFor(id:RegionId) {
  const region=regions.find(r=>r.id===id)!;
  const row=blueprints[id];
  const data={...row,reference:'source' in row.reference?{...row.reference,url:railLinks.train}:row.reference};
  const stops=regionIdeas(region).choices.map((spot,i)=>{
    const key=(id+i) as keyof typeof locations;
    const stored=locations[key];
    // The forecast still uses the Hohhot area. Visits use the new museum building.
    const museum=cityPoints.hohhot.sights['hh-museum'];
    const location=key==='nm3'?{...stored,lon:museum[0]!,lat:museum[1]!,label:spot.name,
      source:'Q13410768',pending:false}:stored;
    const pointPending='pending' in location && location.pending===true;
    const base=data.stops[i]!;
    return {
      ...spot,...visit(id,i,spot.chinese),base,mode:data.modes[i]!,location,pointPending,
      mapLabelZh:pointPending?data.bases[base]!.zh+'市区':sightTitle(spot.chinese),
    };
  });
  return {id,region,data,stops};
}
export type RegionGuide=ReturnType<typeof guideFor>;
const guides = new Map<RegionId,RegionGuide>();
export function regionalGuide(id:RegionId){
  if(!guides.has(id))guides.set(id,guideFor(id));
  return guides.get(id)!;
}

export const regionalIds=regions.map(r=>r.id).filter(isRegionId);
const localNames:Record<string,string[]>={
  bj0:['Forbidden City','Palace Museum','故宫','Gugong','紫禁城'],bj2:['Great Wall of China','Mutianyu'],
  fj0:['Kulangsu'],fj1:['Fujian tulou'],gs1:['Mingshashan','Crescent Lake','月牙泉'],
  gx0:['Li River','Guilin cruise'],gx2:['Longsheng','Dragon’s Backbone','龙胜'],ha1:['Shaolin Temple','少林'],hl1:['Ice Festival','Harbin Ice World'],
  hn0:['Zhangjiajie','Avatar mountains','张家界'],hn2:['Phoenix Ancient Town','Fenghuang Ancient Town'],
  jl0:['Changbaishan'],jx2:['Sanqingshan'],nx0:['Xixia'],qh1:['Ta’er Temple'],sc0:['Pandas','Giant Panda Base','熊猫基地'],sc2:['Leshan Giant Buddha','乐山大佛'],
  sn0:['Terracotta Warriors','Bingmayong','兵马俑'],sn2:['Huashan','Hua Shan Mountain'],sd2:['Taishan'],
  sx0:['Yungang'],sx2:['Yingxian pagoda'],tw3:['Taipei Palace Museum','台北故宫','臺北故宮'],
  xz2:['Yamdrok Tso','羊湖'],xj2:['Tianchi'],yn0:['Lijiang Old Town','Old Town of Lijiang'],yn1:['Erhai Lake'],yn2:['Shilin'],zj0:['Xihu'],
};
export function placeNames(s:RegionGuide['stops'][number]){
  return [s.name,s.chinese,s.pin,s.location.label,...(localNames[s.key]??[])];
}

export function matchesRegion(id:RegionId,search:string) {
  return regionScore(id,search)>0;
}

export function regionScore(id:RegionId,search:string) {
  const {region,data,stops}=regionalGuide(id);
  const {key,score}=searchWords(search);
  const provinces=missingCity(key);
  // Huizhou is also the exact label of a place in the Anhui guide.
  if(provinces)return provinces.some(r=>r.id===id)||stops.some(s=>placeNames(s).some(name=>normalize(name)===key))?4:0;
  return !key?1:score([region.name,region.chinese,...region.cities,data.title,data.titleZh,aliases[id]??'',
    ...data.bases.flatMap(b=>[b.en,b.zh,b.area,b.areaZh]),...stops.flatMap(placeNames)]);
}

export function validOrder(value:unknown):value is number[]{
  return Array.isArray(value)&&value.length>0&&value.length<=4&&new Set(value).size===value.length
    &&value.every(i=>Number.isInteger(i)&&i>=0&&i<=3);
}
export function validRegionPreferences(value:unknown):value is RegionalPreferences{
  if(!value||typeof value!=='object')return false;
  const p=value as RegionalPreferences;
  return isRegionId(p.id)&&typeof p.start==='string'&&/^20\d\d-\d\d-\d\d$|^2100-\d\d-\d\d$/.test(p.start)
    &&p.start<=lastArrival&&Number.isFinite(Date.parse(p.start))&&nextDate(p.start,0)===p.start
    &&validOrder(p.order)&&Number.isInteger(p.people)&&p.people>=1&&p.people<=20
    &&budgets.includes(p.budget)&&['smart','both','none'].includes(p.edges)&&typeof p.relaxed==='boolean'
    &&Array.isArray(p.extra)&&p.extra.length<=29
    &&p.extra.every(i=>p.order.includes(i))&&Object.keys(p).length===8
    &&(p.extra.length<=21||regionalDays(p).length<=30);
}

// Only two short, local stops may share a day, in the listed order.
// A museum pair stays split unless queues and transfers are usually manageable.
const sameDay = new Set([
  'cq10','cq31','gd30','gd03','hl30','hb10','hb30','hn31','js03','js30',
  'sh12','sh20','sh30','tj10','tj20','sc31','xj30','zj10','hk02','hk32','mo01','mo10','tw30',
]);
const evenings = new Set(['bj1','cq0','gz2','ha2','hl1','hn1','qh2','sh0','tj0','tw0']);
const early = new Set(['sc0','jl1','zj1','gs0','ah0','fj0','gx0','gx1','hn0','tw2','jl0','xj2']);
export function timeHint(stop:RegionGuide['stops'][number],slot:number) {
  if(stop.key==='gs1')return 'Afternoon';
  if(evenings.has(stop.key))return 'Late afternoon';
  if(stop.type==='m'||stop.mode==='k'||(stop.mode==='r'&&stop.type!=='w'))return 'Full day';
  if(early.has(stop.key)||slot===0)return 'Morning';
  return 'Afternoon';
}

export function transferMode(id:RegionId,a:number,b:number) {
  if(id==='xj')return 'flight';
  if(['ah','gx','he','nm'].includes(id)||(id==='jx'&&(a===2||b===2)))return 'road';
  if(['gz','hl','hn','jl'].includes(id))return 'connection';
  return 'rail';
}
export const modeText:Record<string,string>={
  m:'Walk or local transit',s:'Bus or shuttle',r:'Arrange a return ride',b:'Boat + local ride',k:'Return train + local ride',
  rail:'Train + local ride',connection:'Train + road transfer',road:'Coach or car',flight:'Compare flight and train',
};

export function regionalDays(p:RegionalPreferences) {
  const {stops}=regionalGuide(p.id);
  const days:RegionalDay[]=[];
  function push(kind:RegionalDay['kind'],base:number,end=base,picks:number[]=[]){
    days.push({kind,date:nextDate(p.start,days.length),base,end,picks});
  }
  const first=stops[p.order[0]!]!;
  const last=stops[p.order.at(-1)!]!;
  let base=first.base;
  const smartStart=first.type!=='w'||first.mode!=='m'||early.has(first.key);
  if(p.id==='xz'||p.edges==='both'||(p.edges==='smart'&&smartStart))push('arrive',base);
  for(let i=0;i<p.order.length;i++){
    const index=p.order[i]!;
    const stop=stops[index]!;
    if(base!==stop.base)push('transfer',base,stop.base);
    const picks=[index];
    const second=p.order[i+1];
    if(!p.relaxed && !p.extra.includes(index) && second!==undefined
      &&stops[second]!.base===stop.base&&sameDay.has(stop.key+second)){
      picks.push(second);
      i++;
    }
    // This plan assumes a one-way sailing that ends in Yangshuo. Going back
    // to a Guilin visit requires a real transfer, even if no hotel was chosen.
    base=stop.key==='gx0'?1:stop.base;
    push('visit',stop.base,base,picks);
    for(const anchor of p.extra)if(anchor===picks.at(-1))push('free',base);
  }
  // A user-added free day is a whole extra day, never a replacement for
  // a departure buffer that was already included in the itinerary.
  const finalVisit=[...days].reverse().find(d=>d.kind==='visit')!;
  // Keep the departure day after the four-hour Yulong walk and the transfer back to town.
  const protectEnd=last.key==='gx1'||last.type==='m'||last.mode!=='m'||evenings.has(last.key)||finalVisit.picks.length>1;
  if(p.edges==='both'||(p.edges==='smart'&&protectEnd))push('leave',base);
  return days;
}

// A free day belongs to the most recent visit. Remove just one occurrence.
export function changeFreeDay(plan:RegionalPreferences,dayIndex:number,offset:1|-1){
  const days=regionalDays(plan);
  const current=days[dayIndex];
  if(!current||offset===1&&days.length>=30||offset===-1&&current.kind!=='free')return;
  let origin=dayIndex;
  while(origin>=0&&days[origin]!.kind==='free')origin--;
  const stop=days[origin]?.picks.at(-1);
  if(stop===undefined)return;
  const extra=[...plan.extra];
  if(offset===1)extra.push(stop);
  else extra.splice(extra.lastIndexOf(stop),1);
  return {...plan,extra};
}

// The night belongs to the end of the day. A later return to the same base
// creates a separate check-in. The final day never adds a night.
export function regionalStays(days:RegionalDay[]) {
  const stays:RegionalStay[]=[];
  days.slice(0,-1).forEach((d,i)=>{
    const prev=stays.at(-1);
    const checkOut=days[i+1]!.date;
    if(prev?.base===d.end){prev.checkOut=checkOut;prev.nights++;}
    else stays.push({base:d.end,checkIn:d.date,checkOut,nights:1});
  });
  return stays;
}

// Use the same date-scoped rule as the checklist, day sheet and exports.
export const checkVisit=possibleClosure;
export function visitIssues(p:RegionalPreferences,days=regionalDays(p)){
  const {stops}=regionalGuide(p.id);
  return days.flatMap(d=>d.picks.flatMap(index=>{
    const place=stops[index]!.partner;
    if((!place||openOn(place,d.date))&&!checkVisit(stops[index]!.key,d.date))return [];
    return [{index,date:d.date,season:!!place&&!seasonFits(place,d.date)}];
  }));
}
export function defaultRegionPlan(id:RegionId,start=nextDate(chinaDate(),14),order?:number[],closed=regionalClosure):RegionalPreferences{
  const p:RegionalPreferences={id,start,order:[...(order??blueprints[id].order)],people:1,budget:'Comfort',edges:'smart',relaxed:false,extra:[]};
  // Explicit orders can come from a saved plan. Keep them for conflict repair.
  if(!order){
    const {stops}=regionalGuide(id);
    for(const d of regionalDays(p))for(const i of d.picks)
      if(closed(stops[i]!.key,d.date))p.order=p.order.filter(n=>n!==i);
  }
  if(!order&&id==='hl'&&visitIssues(p).some(x=>x.season))p.order=p.order.filter(i=>i!==1);
  return p;
}
export function suggestStart(p:RegionalPreferences) {
  for(let offset=1;offset<=7;offset++){
    const start=nextDate(p.start,offset);
    if(start>lastArrival)break;
    if(!visitIssues({...p,start}).length)return start;
  }
}
export function recommendedPlan(id:RegionId,order?:number[]) {
  const p=defaultRegionPlan(id,undefined,order);
  if(visitIssues(p).length)p.start=suggestStart(p)??p.start;
  return p;
}
// The search result and comparison must describe the very trip being opened.
// Preserve the recommended sequence, placing a new stop before leaving its
// base. In Guangxi this means visiting Longji before boarding the river boat.
export function planForSearch(id:RegionId,search:string){
  const q=normalize(searchText(search));
  const rec=recommendedPlan(id);
  const {data,stops,region}=regionalGuide(id);
  const normal={plan:rec,focus:undefined};
  if(!q||q.length<2||[region.name,region.chinese].some(s=>normalize(s)===q))return normal;
  const exact=stops.findIndex(s=>placeNames(s).some(name=>normalize(name)===q));
  const partial=stops.flatMap((s,i)=>placeNames(s).some(name=>normalize(name).includes(q))?[i]:[]);
  const base=data.bases.findIndex(b=>[b.en,b.zh,b.area,b.areaZh].some(name=>normalize(name)===q));
  const index=exact>=0?exact:partial.length===1?partial[0]!:
    base>=0?(rec.order.find(i=>stops[i]!.base===base)??stops.findIndex(s=>s.base===base)):-1;
  if(index<0)return normal;
  if(rec.order.includes(index))return {plan:rec,focus:index};
  const next=rec.order.slice();
  const last=next.findLastIndex(i=>stops[i]!.base===stops[index]!.base);
  let position=last<0?next.length:last+(stops[next[last]!]!.key==='gx0'?0:1);
  if(id==='hi'&&index===2)position=1;
  next.splice(position,0,index);
  const plan=recommendedPlan(id,next);
  if(regionalDays(plan).some(d=>d.picks.includes(index)&&regionalClosure(stops[index]!.key,d.date)))return normal;
  return {plan,focus:index};
}

export function fewerMoves(p:RegionalPreferences) {
  const {stops}=regionalGuide(p.id);
  const byBase=[...new Set(p.order.map(i=>stops[i]!.base))];
  const order=byBase.flatMap(b=>p.order.filter(i=>stops[i]!.base===b&&stops[i]!.key!=='gx0')
    .concat(p.order.filter(i=>stops[i]!.base===b&&stops[i]!.key==='gx0')));
  const alt={...p,order};
  const count=(plan:RegionalPreferences)=>regionalDays(plan).filter(d=>d.kind==='transfer').length;
  return count(alt)<count(p)?alt:undefined;
}
export function baseName(b:Base,lang:Language){return lang==='zh'?b.zh:b.en;}
export function areaName(b:Base,lang:Language){return lang==='zh'?b.areaZh:b.area;}
export function visitName(s:RegionGuide['stops'][number],lang:Language,original=false){
  const name=lang==='zh'?s.chinese:s.name;
  return original?name:sightTitle(name);
}
export function routeBases(days:RegionalDay[]) {
  const a:number[]=[];
  for(const d of days){
    if(a.at(-1)!==d.base)a.push(d.base);
    if(d.base!==d.end)a.push(d.end);
  }
  return a;
}
export function dayLabel(guide:RegionGuide,d:RegionalDay,lang:Language,original=false) {
  const t=(en:string,zh:string)=>lang==='zh'?zh:en;
  const from=baseName(guide.data.bases[d.base]!,lang);
  const end=baseName(guide.data.bases[d.end]!,lang);
  switch(d.kind){
    case 'arrive':return t('Arrive in ','抵达')+from;
    case 'leave':return t('Leave ','从')+from+t('','离开');
    case 'transfer':return from+' → '+end;
    case 'free':return t('Free day in ','自由活动 · ')+from;
    case 'visit':return d.picks.map(i=>visitName(guide.stops[i]!,lang,original)).join(' + ');
  }
}
