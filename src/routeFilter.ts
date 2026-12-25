import {routeAliases} from './routeLookup';
import {cities,type CityId} from './catalog';
import {toChinese} from './language';
import type {routeCategories} from './planner';
import {routeId,type RoutePreview} from './routeGuide';
import {normalize} from './sightNames';

export type RouteFilter={
  category:typeof routeCategories[number];city?:CityId;days:number;query:string;
  saved:boolean;relaxed:boolean;lowTransfer:boolean;limit:number;
};
export const clearFilter:RouteFilter={category:'All',days:0,query:'',saved:false,relaxed:false,lowTransfer:false,limit:0};

export function matchesRoute(preview:RoutePreview,filter:RouteFilter,bookmarks:readonly string[]){
  const {template:r,estimate,legs}=preview;
  if(filter.category!=='All'&&r.category!==filter.category)return false;
  if(filter.city&&!r.cities.includes(filter.city))return false;
  if(filter.days&&r.days>filter.days)return false;
  if(filter.saved&&!bookmarks.includes(routeId(r)))return false;
  if(filter.relaxed&&r.pace!=='Relaxed')return false;
  if(filter.lowTransfer&&legs.length>1)return false;
  if(filter.limit&&(estimate.preliminary||estimate.perPerson[1]>filter.limit))return false;
  if(!filter.query.trim())return true;
  const words=[r.name,...routeAliases(r),r.description,routeId(r),...r.cities.flatMap(c=>[c,cities[c].name,cities[c].chinese])];
  const text=normalize([...words,...words.map(toChinese)].join('|'));
  return filter.query.trim().split(/[\s,，/→]+/).filter(Boolean).every(word=>text.includes(normalize(word)));
}
