import {loadChinese} from './dictionary';
import {chunk} from './chunks';
import type {CityId} from './catalog';
import type {RegionId} from './regionPlan';

export type Pair = readonly [english:string, chinese:string];
export type Point = readonly [longitude:number, latitude:number];
export type SightGuide = {
  id:string;
  wgs84?:Point; // Approximate sightseeing centre, never a pickup pin.
  why:Pair;
  entry:Pair;
  steps:{name:Pair;minutes:number}[];
  photo:Pair;
  children:Pair;
  access:Pair;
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
  chengdu:()=>import('./sightGuides/chengdu.json'),
  chongqing:()=>import('./sightGuides/chongqing.json'),
  guilin:()=>import('./sightGuides/guilin.json'),
  zhangjiajie:()=>import('./sightGuides/zhangjiajie.json'),
  hangzhou:()=>import('./sightGuides/hangzhou.json'),
  suzhou:()=>import('./sightGuides/suzhou.json'),
  guangzhou:()=>import('./sightGuides/guangzhou.json'),
  hongkong:()=>import('./sightGuides/hongkong.json'),
  lijiang:()=>import('./sightGuides/lijiang.json'),
};
const regionalCities:Partial<Record<RegionId,CityId>>={
  bj:'beijing',sn:'xian',sh:'shanghai',sc:'chengdu',cq:'chongqing',gx:'guilin',hn:'zhangjiajie',
  zj:'hangzhou',js:'suzhou',gd:'guangzhou',hk:'hongkong',yn:'lijiang',
};
export const guideCity = (id:RegionId) => regionalCities[id];

// Join the guide to the current catalog by ID at presentation time. Prices,
// hours and entry rules must follow the venue updates, including offline.
export async function loadSightGuides(city?:CityId):Promise<Guides>{
  await loadChinese(); // English visits also show the Chinese name.
  if(!city||!Object.hasOwn(loaders,city))return {};
  const {default:rows}=await chunk(loaders[city as keyof typeof loaders]);
  return Object.fromEntries(rows.map(row=>[row.id,row as unknown as SightGuide]));
}
