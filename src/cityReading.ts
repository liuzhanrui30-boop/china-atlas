import type {CityId} from './catalog';
import {chunk} from './chunks';
import type {Pair} from './sightGuides';

type NamedNote = {name:Pair; note:Pair};
export type CityReading = {
  intro:Pair;
  suits:Pair;
  stay:Pair;
  areas:NamedNote[];
  months:{low:number; high:number; note:Pair}[];
  meals:Pair[];
  transport:Pair;
  trips:NamedNote[];
  customs:Pair;
  mistakes:Pair[];
};

const loaders = {
  beijing:()=>import('./cityGuides/beijing.json'),
  xian:()=>import('./cityGuides/xian.json'),
  shanghai:()=>import('./cityGuides/shanghai.json'),
  chengdu:()=>import('./cityGuides/chengdu.json'),
  chongqing:()=>import('./cityGuides/chongqing.json'),
  guilin:()=>import('./cityGuides/guilin.json'),
  zhangjiajie:()=>import('./cityGuides/zhangjiajie.json'),
  hangzhou:()=>import('./cityGuides/hangzhou.json'),
  suzhou:()=>import('./cityGuides/suzhou.json'),
  guangzhou:()=>import('./cityGuides/guangzhou.json'),
  hongkong:()=>import('./cityGuides/hongkong.json'),
  lijiang:()=>import('./cityGuides/lijiang.json'),
  shenzhen:()=>import('./cityGuides/shenzhen.json'),
  nanjing:()=>import('./cityGuides/nanjing.json'),
  xiamen:()=>import('./cityGuides/xiamen.json'),
  harbin:()=>import('./cityGuides/harbin.json'),
  dunhuang:()=>import('./cityGuides/dunhuang.json'),
  tianjin:()=>import('./cityGuides/tianjin.json'),
  qingdao:()=>import('./cityGuides/qingdao.json'),
  luoyang:()=>import('./cityGuides/luoyang.json'),
  wuhan:()=>import('./cityGuides/wuhan.json'),
  huangshan:()=>import('./cityGuides/huangshan.json'),
  changsha:()=>import('./cityGuides/changsha.json'),
  kunming:()=>import('./cityGuides/kunming.json'),
  dali:()=>import('./cityGuides/dali.json'),
  sanya:()=>import('./cityGuides/sanya.json'),
  macao:()=>import('./cityGuides/macao.json'),
  urumqi:()=>import('./cityGuides/urumqi.json'),
  chengde:()=>import('./cityGuides/chengde.json'),
  datong:()=>import('./cityGuides/datong.json'),
  pingyao:()=>import('./cityGuides/pingyao.json'),
  hohhot:()=>import('./cityGuides/hohhot.json'),
  jingdezhen:()=>import('./cityGuides/jingdezhen.json'),
  guiyang:()=>import('./cityGuides/guiyang.json'),
  shenyang:()=>import('./cityGuides/shenyang.json'),
  yanji:()=>import('./cityGuides/yanji.json'),
  yinchuan:()=>import('./cityGuides/yinchuan.json'),
  xining:()=>import('./cityGuides/xining.json'),
  lhasa:()=>import('./cityGuides/lhasa.json'),
  kashgar:()=>import('./cityGuides/kashgar.json'),
  taipei:()=>import('./cityGuides/taipei.json'),
} satisfies Record<CityId,()=>Promise<unknown>>;
export const hasReading = (id?:CityId):id is keyof typeof loaders => !!id && Object.hasOwn(loaders,id);

export async function loadCityReading(id:CityId):Promise<CityReading | undefined> {
  if (!hasReading(id)) return;
  const {default:guide} = await chunk(loaders[id], 'city');
  return guide as unknown as CityReading;
}

export const topics = {
  Districts: [['Neighbourhoods','街区'], 'map'],
  Seasons: [['When to go','什么时候去'], 'weather'],
  Meals: [['What to eat','吃什么'], 'food'],
  Travel: [['Getting around','交通指南'], 'train'],
  Outings: [['Day trips','周边一日游'], 'route'],
  Advice: [['Good to know','实用信息'], 'help'],
} as const;
export type Topic = keyof typeof topics;
export const topicKeys = Object.keys(topics) as Topic[];

export const mealNames:Pair[] = [['Breakfast','早餐'],['Lunch','午餐'],['Dinner','晚餐'],['Late night','宵夜']];
export const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export const holidays:Pair = [
  'Expect more visitors around Spring Festival (January or February), Labour Day (1–5 May) and National Day (1–7 October).',
  '春节（1月或2月）、五一劳动节（5月1日至5日）和国庆节（10月1日至7日）前后，游客通常较多。',
];

// Dates in the trip and China clock are already local calendar dates.
export function monthOrder(today:string, travel?:string) {
  const first = Number((travel && travel >= today ? travel : today).slice(5,7)) - 1;
  return months.map((_,index) => (first + index) % 12);
}
