import {routeAliases} from './routeLookup';
import {cities,type CityId} from './catalog';
import {toChinese} from './language';
import type {routeCategories} from './planner';
import {routeId,type RoutePreview} from './routeGuide';
import {searchText,spellingMatch} from './searchWords';
import {missingCity} from './prefectures';
import {normalize} from './sightNames';

export type RouteFilter={
  category:typeof routeCategories[number];city?:CityId;days:number;query:string;
  saved:boolean;relaxed:boolean;lowTransfer:boolean;limit:number;
};
export const clearFilter:RouteFilter={category:'All',days:0,query:'',saved:false,relaxed:false,lowTransfer:false,limit:0};

export function matchesRoute(preview:RoutePreview,filter:RouteFilter,bookmarks:readonly string[]){
  return routeScore(preview,filter,bookmarks)>0;
}

export function routeScore(preview:RoutePreview,filter:RouteFilter,bookmarks:readonly string[]){
  const {template:r,estimate,legs}=preview;
  if(filter.category!=='All'&&r.category!==filter.category)return 0;
  if(filter.city&&!r.cities.includes(filter.city))return 0;
  if(filter.days&&r.days>filter.days)return 0;
  if(filter.saved&&!bookmarks.includes(routeId(r)))return 0;
  if(filter.relaxed&&r.pace!=='Relaxed')return 0;
  if(filter.lowTransfer&&legs.length>1)return 0;
  if(filter.limit&&(estimate.preliminary||estimate.perPerson[1]>filter.limit))return 0;
  const query=searchText(filter.query);
  if(!query)return 1;
  if(missingCity(normalize(query)))return 0;
  const words=[r.name,...routeAliases(r),r.description,routeId(r),...r.cities.flatMap(c=>[c,cities[c].name,cities[c].chinese])];
  const fields=[...words,...words.map(toChinese)];
  const keys=fields.map(normalize);
  if(keys.includes(normalize(query)))return 3;
  const text=keys.join('|');
  const missing=query.split(/[\s,，/→]+/).map(normalize).filter(word=>!text.includes(word));
  return !missing.length?2:missing.every(word=>spellingMatch(word,fields))?1:0;
}
