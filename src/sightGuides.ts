import {loadChinese} from './dictionary';
import {chunk} from './chunks';
import type {CityId} from './catalog';
import type {RegionId} from './regionPlan';

export type Pair = readonly [english:string, chinese:string];
export type Point = readonly [longitude:number, latitude:number];
export type SightGuide = {
  id:string;
  wgs84:Point; // Approximate sightseeing centre, never a pickup pin.
  why:Pair;
  entry:Pair;
  steps:{name:Pair;minutes:number}[];
  photo:Pair;
  avoid:Pair;
  passport?:boolean;
  ahead?:number;
  again?:{focus:number;why:Pair;avoid:Pair}[];
};
export type Guides = Readonly<Record<string,SightGuide>>;
const loaders = {
  beijing:()=>import('./sightGuides/beijing.json'),
  xian:()=>import('./sightGuides/xian.json'),
  shanghai:()=>import('./sightGuides/shanghai.json'),
};
export const guideCity = (id:RegionId):CityId|undefined =>
  id==='bj'?'beijing':id==='sn'?'xian':id==='sh'?'shanghai':undefined;

// Join the guide to the current catalog by ID at presentation time. Prices,
// hours and entry rules must follow the venue updates, including offline.
export async function loadSightGuides(city?:CityId):Promise<Guides>{
  await loadChinese(); // English visits also show the Chinese name.
  if(!city||!Object.hasOwn(loaders,city))return {};
  const {default:rows}=await chunk(loaders[city as keyof typeof loaders]);
  return Object.fromEntries(rows.map(row=>[row.id,row as unknown as SightGuide]));
}
