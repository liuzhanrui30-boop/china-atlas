import {cities,cityIds} from './catalog';
import {placeNames,regionalGuide,regionalIds,visitName} from './regionPlan';
import {normalize} from './sightNames';
import {stopForecastId,type ForecastId} from './forecastPoints';

export type WeatherPlace={
  id:ForecastId;en:string;zh:string;area?:{en:string;zh:string};keys:string[];also:string[];
};
let directory:WeatherPlace[]|undefined;
export function weatherPlaces():WeatherPlace[]{
  if(directory)return directory;
  const center=cityIds.map(id=>{
    const {name:en,chinese:zh}=cities[id];
    return {id,en,zh,keys:[id,en,zh,zh+'市'].map(normalize),also:[]};
  });
  const spots=regionalIds.flatMap(r=>{
    const {region,stops,data}=regionalGuide(r);
    return stops.flatMap(stop=>{
      const id=stopForecastId(stop.key);
      const base=data.bases[stop.base]!;
      return !id?[]:[{id,en:visitName(stop,'en'),zh:visitName(stop,'zh'),area:{en:region.name,zh:region.chinese},
        keys:placeNames(stop).map(normalize),also:[region.name,region.chinese,base.en,base.zh].map(normalize)}];
    });
  });
  directory=[...center,...spots];
  return directory;
}
export function findWeatherPlaces(query:string){
  const q=normalize(query);
  if(!q)return weatherPlaces();
  function rank(p:WeatherPlace){
    if(p.keys.includes(q))return p.area?5:6;
    if(p.keys.some(k=>k.startsWith(q)))return 4;
    if(p.also.includes(q))return 3;
    if(p.keys.some(k=>k.includes(q)))return 2;
    return p.also.some(k=>k.includes(q))?1:0;
  }
  return weatherPlaces().map(p=>({p,rank:rank(p)})).filter(v=>v.rank>0).sort((a,b)=>b.rank-a.rank).map(v=>v.p);
}

export function specificWeather(query:string){
  if(!/weather|rain|forecast|天气|下雨|气温/.test(query))return;
  const tomorrow=/tomorrow|明天/.test(query);
  // Only infer today or tomorrow. Leave forecasts for other dates and
  // open-ended itinerary changes to the assistant.
  const place=query.replace(/^(?:what(?:'s| is| will) |how(?:'s| is) |show me |check |请查|查询|查看)/,'')
    .replace(/\b(today|tomorrow)(?:'s)?\b/g,'').replace(/今天|明天/g,'').trim()
    .replace(/^(?:the )?(?:weather|forecast|will it rain|is it raining|rain)(?: forecast)?(?: be)?(?: like)?(?: in| for| at)?(?: the)?\s+/,'')
    .replace(/(?:'s)? (?:weather|forecast|rain|weather forecast)$/,'')
    .replace(/(?:的?天气(?:预报)?|气温|会?下雨)(?:怎么样|如何|吗|呢)?$/,'')
    .replace(/\s+(?:like|be)$/,'').trim();
  if(!place||place.length>68||!findWeatherPlaces(place).length)return;
  return {kind:tomorrow?'tomorrow':'weather',search:place} as const;
}
export function exactWeatherPlace(input:string){
  const list=findWeatherPlaces(input),q=normalize(input);
  const exact=list.filter(p=>p.keys.includes(q));
  const center=exact.find(p=>!p.area);
  return center??(exact.length===1?exact[0]:undefined);
}
