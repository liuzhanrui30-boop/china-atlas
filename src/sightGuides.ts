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
  shenzhen:()=>import('./sightGuides/shenzhen.json'),
  nanjing:()=>import('./sightGuides/nanjing.json'),
  xiamen:()=>import('./sightGuides/xiamen.json'),
  harbin:()=>import('./sightGuides/harbin.json'),
  dunhuang:()=>import('./sightGuides/dunhuang.json'),
  tianjin:()=>import('./sightGuides/tianjin.json'),
  qingdao:()=>import('./sightGuides/qingdao.json'),
  luoyang:()=>import('./sightGuides/luoyang.json'),
  wuhan:()=>import('./sightGuides/wuhan.json'),
  huangshan:()=>import('./sightGuides/huangshan.json'),
  changsha:()=>import('./sightGuides/changsha.json'),
  kunming:()=>import('./sightGuides/kunming.json'),
  dali:()=>import('./sightGuides/dali.json'),
  sanya:()=>import('./sightGuides/sanya.json'),
  macao:()=>import('./sightGuides/macao.json'),
  urumqi:()=>import('./sightGuides/urumqi.json'),
  chengde:()=>import('./sightGuides/chengde.json'),
  datong:()=>import('./sightGuides/datong.json'),
  pingyao:()=>import('./sightGuides/pingyao.json'),
  hohhot:()=>import('./sightGuides/hohhot.json'),
  jingdezhen:()=>import('./sightGuides/jingdezhen.json'),
  guiyang:()=>import('./sightGuides/guiyang.json'),
  shenyang:()=>import('./sightGuides/shenyang.json'),
  yanji:()=>import('./sightGuides/yanji.json'),
  yinchuan:()=>import('./sightGuides/yinchuan.json'),
  xining:()=>import('./sightGuides/xining.json'),
  lhasa:()=>import('./sightGuides/lhasa.json'),
  kashgar:()=>import('./sightGuides/kashgar.json'),
  taipei:()=>import('./sightGuides/taipei.json'),
} satisfies Record<CityId,()=>Promise<unknown>>;
const regionalCities:Record<RegionId,CityId>={
  bj:'beijing',sn:'xian',sh:'shanghai',sc:'chengdu',cq:'chongqing',gx:'guilin',hn:'zhangjiajie',
  zj:'hangzhou',js:'suzhou',gd:'guangzhou',hk:'hongkong',yn:'lijiang',
  fj:'xiamen',hl:'harbin',gs:'dunhuang',tj:'tianjin',sd:'qingdao',ha:'luoyang',hb:'wuhan',ah:'huangshan',hi:'sanya',mo:'macao',
  xj:'urumqi',he:'chengde',sx:'datong',nm:'hohhot',jx:'jingdezhen',gz:'guiyang',
  ln:'shenyang',jl:'yanji',nx:'yinchuan',qh:'xining',xz:'lhasa',tw:'taipei',
};
export const guideCity = (id:RegionId) => regionalCities[id];

// Join the guide to the current catalog by ID at presentation time. Prices,
// hours and entry rules must follow the venue updates, including offline.
export async function loadSightGuides(city?:CityId):Promise<Guides>{
  await loadChinese(); // English visits also show the Chinese name.
  if(!city||!Object.hasOwn(loaders,city))return {};
  const {default:rows}=await chunk(loaders[city]);
  return Object.fromEntries(rows.map(row=>[row.id,row as unknown as SightGuide]));
}
