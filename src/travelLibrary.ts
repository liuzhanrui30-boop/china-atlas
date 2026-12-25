import {sightTitle} from './sightTitle';
import {cities,places} from './catalog';
import {browseCities,regions} from './regions';
import {isRegionId} from './regionPlan';
import {findRoute} from './routeLookup';
import {decodeRoute,encodeRoute} from './router';
import {read,write} from './storage';
import {storedObject} from './localFields';

export type TravelLibrary={saved:string[];recent:string[];enabled:boolean};
export const libraryKey='travel-library-v1';
const names=new Map<string,string>([
  ...Object.keys(browseCities).map(name=>[name,name] as const),
  ...regions.flatMap(r=>r.cities.map(name=>[name,name] as const)),
  ...Object.values(cities).map(c=>[c.id,c.name] as const),
]);
const byId=new Map(places.map(p=>[p.id,sightTitle(p.name)]));

export const regionalSlug=(id:string)=>'region-'+id;
export function savedRegion(slug:string){
  const id=slug.startsWith('region-')?slug.slice(7):'';
  if(isRegionId(id))return id;
}
const known=(slug:string)=>!!findRoute(slug)||!!savedRegion(slug);
export function lookupPage(path:string){
  if(typeof path!=='string'||path.length>250)return;
  const route=decodeRoute(path);
  if(encodeRoute(route)!==path)return;
  const title=route.name==='route'?findRoute(route.id)?.name:
    route.name==='city'?names.get(route.key):route.name==='place'?byId.get(route.id):
    (route.name==='region'||route.name==='journey')?regions.find(r=>r.id===route.id)?.name:undefined;
  if(title)return {route,title};
}
export function loadLibrary():TravelLibrary{
  let raw:Partial<TravelLibrary>|undefined;
  try{raw=JSON.parse(read(libraryKey)??'null')}catch{}
  const enabled=raw?.enabled!==false;
  return {enabled,
    saved:Array.isArray(raw?.saved)?[...new Set(raw.saved.filter(s=>typeof s==='string'&&known(s)))]:[],
    recent:enabled&&Array.isArray(raw?.recent)?[...new Set(raw.recent.filter(lookupPage))].slice(0,20):[]};
}
export function saveLibrary(value:TravelLibrary){
  const raw=storedObject(read(libraryKey));
  // A visit updates recent pages even when a newer saved route is unknown.
  const unseen=Array.isArray(raw.saved)?raw.saved.filter(s=>typeof s==='string'&&!known(s)):[];
  write(libraryKey,JSON.stringify({...raw,...value,saved:[...new Set([...value.saved,...unseen])]}));
}
export function rememberPage(state:TravelLibrary,path:string):TravelLibrary{
  if(!state.enabled||state.recent[0]===path||!lookupPage(path))return state;
  return {...state,recent:[path,...state.recent.filter(s=>s!==path)].slice(0,20)};
}
export function saveRoute(state:TravelLibrary,slug:string):TravelLibrary{
  if(!known(slug))return state;
  const old=state.saved;
  return {...state,saved:old.includes(slug)?old.filter(item=>item!==slug):[slug,...old]};
}
