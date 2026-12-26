import references from './outingLinks.json';
import type {Place} from './catalogTypes';
import type {TimelineItem} from './dayTimeline';
import {cities} from './catalog';

// Minutes reserved in the example, not timetable or route data. No
// coordinates enter this table. References for the checked legs and the
// scope of each allowance are in docs/outing-transport.md.
export const allowances:Readonly<Record<string,number>>={
  badaling:120,dujiangyan:90,'mount-qingcheng':90,zhujiajiao:90,wuzhen:120,zhouzhuang:120,
  'zhangye-danxia':75,
};

type Link={name:string[];url:string};
export const connectionLinks:Record<string,Link[]>=references;

export type Append=(id:string,kind:TimelineItem['kind'],minutes:number,title:string,context:string,extra?:Partial<TimelineItem>)=>void;

// Both directions use one chain in reverse. Every clock slot includes
// planning slack. Only the context names a sourced journey duration.
export function transferDay(p:Place,out:boolean,z:boolean,put:Append){
  const t=(en:string,zh:string)=>z?zh:en;
  const kind=p.outing!.stay!,aba=kind==='aba',long=kind==='zhangye',emei=kind==='emei';
  const city=cities[p.city],base=z?city.chinese:city.name;
  const area=aba?(p.id==='jiuzhaigou'?t('Jiuzhaigou','九寨沟'):t('Huanglong','黄龙')):
    emei?t('Baoguo','报国寺片区'):long?t('Zhangye','张掖'):t('Zhuhai','珠海');
  const from=out?base:area,to=out?area:base;
  const a=aba?t('Chengdu East','成都东站'):kind==='zhuhai'?t('Guangzhou South','广州南站'):base;
  const b=aba?t('Huanglongjiuzhai','黄龙九寨站'):emei?t('Emeishan','峨眉山站'):area;
  const route=out?a+' → '+b:b+' → '+a;
  const verify=t('Example only. Check the station and departure on 12306.','示例时段，请在 12306 核对车站和车次。');
  put('breakfast','breakfast',40,t('Breakfast','早餐'),from);
  put('pack','luggage',20,t('Check out','退房'),out?t('Take your bags and confirm the next check-in.','带上行李，确认下一处住宿的入住安排。'):
    t('Take your bags and check storage on arrival.','带上行李，确认抵达后的寄存安排。'));
  function local(){
    const target=out?to:aba||emei?b+t(' station',''):b;
    if(aba){
      const tip=p.id==='jiuzhaigou'?t('Allow about 2 h. Check the direct bus and leave time to change.','约需 2 小时。请核对直达巴士班次，预留换乘时间。'):
        t('Flexible connection. Check the bus and pickup point before booking the train.','接驳时段可调整。订火车票前请确认巴士班次和上车点。');
      put('bus','move',150,t('Bus to ','巴士前往')+target,tip);
    }else if(emei){
      put('bus','move',45,t('Bus 12 to ','乘 12 路公交前往')+target,
        t('Our allowance is about 45 min. Check the connection.','建议预留约 45 分钟，请核对接驳。'));
    }else put('local','move',40,t('To ','前往')+target+(out?t(' hotel','住宿处'):t(' station','站')),
      t('Check the station and local route.','请确认车站和当地路线。'));
  }
  if(out)put('to-station','move',45,t('To the station','前往车站'),a+' · '+verify);
  else local();
  put('station','station',45,t('Security and boarding','安检候车'),verify);
  const train=t('Train · ','火车 · ')+route;
  const lunch=(onboard=false)=>put('lunch','lunch',45,onboard?t('Packed lunch on the train','在列车上吃自备午餐'):t('Lunch','午餐'),
    onboard?t('Bring food and water.','提前备好餐食和水。'):out&&aba?b:to);
  if(long){
    put('train','journey',210,train,t('About 4–8 h in total. Check your train on 12306.','全程约 4–8 小时，请在 12306 查车次。'),{mode:'train'});
    lunch(true);
    put('train-later','journey',225,t('Continue by train','继续乘车'),t('Keep the afternoon flexible for a slower train.','为较慢的车次留出下午的时间。'),{mode:'train'});
  }else{
    const time=aba?(out?t('About 2 h. Fastest from Chengdu East is 1 h 39 min.','约 2 小时。成都东站出发最快 1 小时 39 分钟。'):t('About 2 h.','约 2 小时。')):emei?t('About 1 h.','约 1 小时。'):t('About 1–1½ h.','约 1–1.5 小时。');
    put('train','journey',aba?120:emei?60:90,train,time+' '+verify,{mode:'train'});
  }
  if(out&&aba)lunch();
  if(out)local();
  else put('to-city','move',45,t('Back to ','返回')+base,t('Check local transport and bag storage.','确认市内交通和行李寄存。'));
  if(!long&&!(out&&aba))lunch();
  put('checkin','checkin',30,out?t('Check in or leave bags','入住或寄存行李'):t('Drop off bags','安顿行李'),
    to+' · '+t('Confirm with the hotel or a luggage desk.','请向酒店或寄存处确认。'));
  return {area:to,altitude:out&&aba};
}
