import type {CityId} from './catalogTypes';

// IDs only. The route planner runs before any city guides or maps load.
// A higher rank gets first use of a suitable day, after the traveller's pins.
export const signatures:Record<CityId,readonly string[]>={
  beijing:['palace','great-wall','temple-heaven','summer-palace'],
  xian:['army','wall','tang-city','pagoda','shaanxi-museum'],
  shanghai:['bund','yuyuan','sh-museum','lujiazui','tower'],
  suzhou:['humble-garden','pingjiang','shantang'],
  hangzhou:['west-lake','longjing','bai'],
  chengdu:['panda-base','chengdu-teahouse','wuhou','jinli'],
  chongqing:['hongyadong','yangtze-cableway','liziba','ciqikou'],
  guilin:['li-river','yulong-river','elephant-hill'],
  zhangjiajie:['wulingyuan','tianmen','golden-whip','yellow-dragon-cave'],
  lijiang:['lijiang-old-town','jade-dragon','black-dragon'],
  guangzhou:['chen-clan','canton-tower','shamian'],
  shenzhen:['shenzhen-bay','oct-loft','lianhuashan','shenzhen-museum'],
  hongkong:['victoria-harbour','victoria-peak','ngong-ping','m-plus'],
  nanjing:['sun-yat-sen','fuzimiao','ming-xiaoling'],
  xiamen:['gulangyu','nanputuo','huandao'],
  harbin:['ice-snow-world','saint-sophia','central-street-hl'],
  dunhuang:['mogao','crescent-lake','shazhou-market','dunhuang-museum'],
  urumqi:['tianchi','xinjiang-museum','grand-bazaar'],
  tianjin:['tj-river','tj-avenues','tj-old-street'],
  qingdao:['qd-badaguan','qd-zhanqiao','qd-may-fourth'],
  chengde:['cd-resort','cd-putuo','cd-puning'],
  datong:['dt-yungang','dt-hanging','dt-huayan'],
  pingyao:['py-wall','py-bank','py-street'],
  hohhot:['hh-grassland','hh-dazhao','hh-museum'],
  luoyang:['ly-longmen','ly-old-town','ly-white-horse','ly-museum'],
  wuhan:['wh-crane','wh-museum','wh-ferry'],
  huangshan:['hs-mountain','hs-hongcun','hs-tunxi','hs-museum'],
  jingdezhen:['jd-kiln','jd-taoxichuan','jd-museum'],
  changsha:['cs-museum','cs-yuelu','cs-orange'],
  guiyang:['gy-huangguoshu','gy-xijiang','gy-jiaxiu'],
  kunming:['km-stone-forest','km-green-lake','km-flower'],
  dali:['dl-erhai','dl-town','dl-xizhou'],
  sanya:['sy-yalong','sy-wuzhizhou','sy-nanshan'],
  shenyang:['sys-palace','sys-marshal','sys-beiling'],
  yanji:['yj-changbai','yj-market','yj-folk','yj-university'],
  yinchuan:['yc-tombs','yc-rock','yc-market'],
  xining:['xn-lake','xn-kumbum','xn-tibetan','xn-museum'],
  lhasa:['ls-potala','ls-jokhang','ls-barkhor'],
  kashgar:['kg-old-city','kg-id-kah','kg-karakul'],
  macao:['mo-senado','mo-taipa','mo-cotai'],
  taipei:['tp-palace','tp-101','tp-shilin','tp-jiufen'],
};

export function rank(city:CityId,id:string){
  const i=signatures[city].indexOf(id);
  return i<0?Infinity:i;
}

// Compare the number of second choices, then thirds and so on. When a
// move exchanges two equal ranks, use the night for the longer visit.
export function firstVisitCoverage(cities:readonly CityId[],scheduled:Set<string>,minutes:Map<string,number>){
  const tiers:number[]=[];
  let time=0;
  for(const city of cities)signatures[city].forEach((id,i)=>{
    if(i&&scheduled.has(id)){
      tiers[i-1]=(tiers[i-1]??0)+1;
      time+=minutes.get(id)??0;
    }
  });
  return {tiers,time};
}
export function coversMore(a:ReturnType<typeof firstVisitCoverage>,b:ReturnType<typeof firstVisitCoverage>){
  for(let i=0;i<Math.max(a.tiers.length,b.tiers.length);i++){
    const delta=(a.tiers[i]??0)-(b.tiers[i]??0);
    if(delta)return delta>0;
  }
  return a.time>b.time;
}

// The lighting, night market or river view is the point of these stops.
// Daytime interiors with an evening exterior are deliberately separate.
const afterDark=new Set([
  'tang-city','bund','hongyadong','victoria-harbour','fuzimiao','shantang',
  'jinli','canton-tower','shazhou-market','tj-river','tj-italian','qd-may-fourth',
  'cd-luohe','dt-wall','py-street','hh-saishang','ly-old-town','ly-yingtian',
  'wh-ferry','hs-tunxi','jd-taoyangli','cs-pozi','gy-qingyun',
  'km-flower','km-old-street','dl-town','sy-market','sys-zhongjie','yj-university',
  'yc-market','xn-mojia','mo-cotai','tp-shilin','tp-101','ls-barkhor',
  'gy-jiaxiu','yj-river','jd-taoxichuan',
]);
export const isNightSight=(id:string)=>afterDark.has(id);
