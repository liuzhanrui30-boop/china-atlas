import { cities, cityIds, type Place } from './catalog';
import {cityLookup} from './prefectures';
import { normalize, sightAliases } from './sightNames';
export { normalize } from './sightNames';
import { ranked, searchText, searchWords, spellingMatch } from './searchWords';
import { toChinese } from './language';
import { phrases, type Phrase } from './phrases';

const cards: { group: string; card: Phrase }[] = Object.entries(phrases).flatMap(([group, items]) =>
  items.map(card => ({ group, card })));
const dishes = cityIds.flatMap(city => (cities[city].dishes ?? []).map(dish => ({ city, dish })));

export function searchAtlas(query: string, catalog: Place[]) {
  const {key, parts, score} = searchWords(query);
  const {city,guess,provinces}=cityLookup(query);
  if (!key || city || provinces) return {city,provinces, places:city ? catalog.filter(place => place.city === city.id) : [], food:[], phrases:[]};
  const places = ranked(catalog, place => score([place.name, toChinese(place.name), place.address, place.zone,
    ...sightAliases(place.id), ...(parts.length > 1 ? [cities[place.city].name, cities[place.city].chinese] : [])]));
  const wall=['great-wall','badaling','cd-jinshanling'];
  const wallQuery=['greatwall','greatwallofchina','thegreatwall','thegreatwallofchina','长城','万里长城','中国长城'].includes(normalize(searchText(query)));
  const food = ranked(dishes, ({dish}) => score([dish.name, dish.chinese, dish.pinyin]));
  const phrases = ranked(cards, ({group,card}) => score([group, toChinese(group), ...card]));
  // A close city spelling must never hide an exact name in another group.
  if (![places[0], food[0], phrases[0]].some(hit => hit?.score === 4)) {
    if (guess) return {city:guess,guess, places:catalog.filter(place => place.city === guess.id), food:[], phrases:[]};
  }
  return {city, places:wallQuery?wall.flatMap(id=>catalog.filter(p=>p.id===id)):places.map(hit => hit.item), food:food.map(hit => hit.item), phrases:phrases.map(hit => hit.item)};
}

export const shortcuts=[
  {topic:'Payments',label:'Payments & SIM',icon:'wallet',keys:['alipay','wechatpay','pay in china','paying','card declined','payment','cash','支付宝','微信支付','支付','刷卡','现金']},
  {topic:'Connectivity',label:'Payments & SIM',icon:'wallet',keys:['sim','手机上网','esim','sim card','wifi','internet','roaming','mobile data','流量','无线上网','手机卡','漫游']},
  {topic:'visa',label:'Entry requirements',icon:'globe',keys:['visa','transit without','240 hour','entry rules','entry requirements','签证','免签','入境']},
  {topic:'Transport',label:'Transport',icon:'train',keys:['railway','high speed','trains','train ticket','metro','12306','didi','taxi','subway','地铁','高铁','打车','滴滴','火车']},
  {topic:'translate',label:'Translate',icon:'translate',keys:['translation','translate','mandarin','phrasebook','翻译','普通话']},
  {topic:'dietary',label:'Food and allergy cards',icon:'food',keys:['halal','vegan','vegetarian','allerg','peanut','gluten','dairy','清真','过敏','素食']},
  {topic:'currency',label:'Currency converter',icon:'cash',keys:['currency','exchange rate','yuan','rmb','cny','dollar','usd','汇率','换钱','人民币']},
  {topic:'apps',label:'Essential apps',icon:'phone',keys:['apps','amap','baidu map','google map','ride hailing','app store','地图','高德','应用']},
  {topic:'offline',label:'Offline access',icon:'offline',keys:['offline','download','离线','下载']},
  {topic:'emergency',label:'Emergency and safety',icon:'rescue',keys:['lost passport','passport lost','emergency','doctor','ambulance','police','hospital','scam','theft','help me','紧急','求助','医院','急救','报警','护照丢']},
] as const;
export type Shortcut=typeof shortcuts[number]['topic'];
export function suggestedTools(text:string){
  const query=normalize(searchText(text));
  if(query.length<2)return [];
  return ranked(shortcuts, item => item.keys.some(s=>query.includes(normalize(s)) || (query.length>=3&&normalize(s).startsWith(query))) ? 2 :
    spellingMatch(query,item.keys) ? 1 : 0).map(hit=>hit.item)
    .filter((item,i,all)=>all.findIndex(other=>other.label===item.label)===i).slice(0,3);
}

// Suggest a nearby spelling. We never silently send the traveler to another city.
function distance(a:string,b:string){
  const rows=[Array.from({length:b.length+1},(_,i)=>i)];
  for(let i=1;i<=a.length;i++){
    const row=[i],last=rows[i-1]!;
    for(let j=1;j<=b.length;j++){
      const swap=i>1&&j>1&&a[i-1]===b[j-2]&&b[j-1]===a[i-2];
      row[j]=Math.min(last[j]!+1,row[j-1]!+1,last[j-1]!+(a[i-1]===b[j-1]?0:1),swap?rows[i-2]![j-2]!+1:Infinity);
    }
    rows.push(row);
  }
  return rows[a.length]![b.length]!;
}
export function corrections(text:string,catalog:Place[],extra:string[]=[]){
  const query=normalize(text);
  if(!/^[a-z]{4,32}$/.test(query))return [];
  const threshold=query.length>=8?2:1;
  if(cityLookup(text).provinces)return [];
  const candidates=[...new Set([...cityIds.map(id=>cities[id].name),...extra,...catalog.flatMap(p=>[p.name,...sightAliases(p.id)])])];
  return candidates.flatMap(name=>{
    const key=normalize(name);
    if(!/^[a-z]+$/.test(key)||Math.abs(query.length-key.length)>threshold)return [];
    const cost=distance(key,query);
    return cost>0&&cost<=threshold?[{name,cost}]:[];
  }).sort((a,b)=>a.cost-b.cost).slice(0,3).map(item=>item.name);
}
