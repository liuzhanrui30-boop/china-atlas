import references from './outingLinks.json';
import type {Place} from './catalogTypes';
import type {TimelineItem} from './dayTimeline';
import {cities} from './catalog';
import {arrivalAt,arrivalMinutes,boardingMinutes,departureAt,departureModeFor,departureRide,luggageMinutes,preferredTime} from './dayBoundary';
import {ride,terminal,type Location} from './dayTravel';
import {defaultStation} from './rail';
import {shortDays,type TravelAnswers} from './travelPreferences';
import type {Preferences} from './planner';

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
export function transferDay(p:Place,out:boolean,z:boolean,put:Append,boundary=false){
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
  if(!boundary||!out){
    put('breakfast','breakfast',40,t('Breakfast','早餐'),from);
    put('pack','luggage',20,t('Check out','退房'),out?t('Take your bags and confirm the next check-in.','带上行李，确认下一处住宿的入住安排。'):
      t('Take your bags and check storage on arrival.','带上行李，确认抵达后的寄存安排。'));
  }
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
  if(!out)local();
  else if(!boundary)put('to-station','move',45,t('To the station','前往车站'),a+' · '+verify);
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
  if(boundary&&!out)return {area:to,altitude:false};
  if(out&&aba)lunch();
  if(out)local();
  else put('to-city','move',45,t('Back to ','返回')+base,t('Check local transport and bag storage.','确认市内交通和行李寄存。'));
  if(!boundary&&!long&&!(out&&aba))lunch();
  put('checkin','checkin',30,out?t('Check in or leave bags','入住或寄存行李'):t('Drop off bags','安顿行李'),
    to+' · '+t('Confirm with the hotel or a luggage desk.','请向酒店或寄存处确认。'));
  return {area:to,altitude:out&&aba};
}

// Use the normal rail example as a meeting point for the estimate. The
// Chengdu train still needs a station check. No park or mountain coordinate
// is a substitute for the terminal on a ticket.
export function connectionPoint(city:Place['city'],point?:string){
  const station=defaultStation(city),[en,cn]=station.split(' · ');
  const text=point?.trim();
  const same=text&&(text.toLowerCase().includes(en!.toLowerCase())||cn&&text.includes(cn));
  const rail=!!same||departureModeFor(text)==='train';
  const name=same?station:!text?undefined:city==='guangzhou'&&/baiyun|白云/i.test(text)?'CAN':
    city==='chengdu'&&/tianfu|天府/i.test(text)?'TFU':city==='chengdu'&&/shuangliu|双流/i.test(text)?'CTU':text;
  const hub=terminal(city,name,!rail);
  return {mode:rail?'train' as const:'flight' as const,point:hub.point,id:hub.code,known:!text||!!hub.point};
}
export type ConnectionPoint=ReturnType<typeof connectionPoint>;

// Keep only what the route estimate needs when removing private addresses.
export function publicConnections(p:Preferences){
  return {arrival:connectionPoint(p.arrival,p.arrivalPoint),departure:connectionPoint(p.departure,p.departurePoint)};
}

// Build the actual transfer once for both placement and rendering. The two
// outer rows on arrival and the airport/station departure are drawn by the
// same functions as a normal day. Keep a previous saved visit even when its
// original choice of dates no longer fits.
export function boundaryJourney(p:Place,out:boolean,answers:TravelAnswers&Partial<Pick<Preferences,'pace'>>,z:boolean,
    endpoint=connectionPoint(p.city,out?answers.arrivalPoint:answers.departurePoint)){
  const t=(en:string,zh:string)=>z?zh:en;
  const city=cities[p.city],base=z?city.chinese:city.name;
  const name=defaultStation(p.city),station:Location={name:name.split(' · ')[+z]!,point:terminal(p.city,name,false).point};
  const hub={name:'',...endpoint},slow=shortDays(answers)||!!answers.childAges?.length;
  const trip=ride(out?hub:station,out?station:hub,{answers,slow},'taxi',out?50:departureRide(endpoint.mode));
  const start=out?arrivalAt(answers):450;
  const end=departureAt(answers,preferredTime(answers.startTime,answers.pace));
  const cutoff=out?1140:end-boardingMinutes(endpoint.mode,slow)-trip.minutes;
  let cursor=start+(out?arrivalMinutes+luggageMinutes:0);
  const steps:TimelineItem[]=[];
  const put:Append=(id,kind,duration,title,context,extra)=>{
    steps.push({id,kind,start:cursor,end:cursor+duration,title,context,details:[],fixed:true,...extra});
    cursor+=duration;
  };
  const free=(until:number,where:string)=>{
    if(cursor<until)put('free-'+cursor,'free',until-cursor,t('Free time','自由活动'),where);
  };
  const check=p.outing!.stay==='emei'?t('Chengdu East is an example. Check the station on your ticket.',
    '按成都东站估算，请以车票上的车站为准。'):t('Guangzhou South · Check the connection.','广州南站 · 请确认接驳。');
  if(out){
    put('to-station','move',Math.max(45,trip.minutes),t('To the station','前往车站'),check,{mode:trip.mode,km:trip.km});
    if(cursor<=780){
      free(690,station.name);
      put('lunch','lunch',45,t('Lunch','午餐'),t('At the station. Keep your bags with you.','在车站用餐，随身带好行李。'));
    }
  }
  const {area}=transferDay(p,out,z,put,true);
  if(out){
    free(1080,area);
    const fits=endpoint.known&&cursor<=cutoff;
    put('dinner','dinner',60,t('Dinner','晚餐'),area);
    put('evening','evening',60,t('Free evening','晚上自由活动'),area);
    return {start,base,steps,station,hub,fits};
  }
  // Stay at the arriving station for lunch. A detour to a city hotel
  // would create a booking on a night the traveller has already left.
  put('store','luggage',15,t('Leave bags at the station','在车站寄存行李'),check+' '+
    t('Confirm storage and pickup hours.','请确认寄存和取件时间。'));
  put('lunch','lunch',45,t('Lunch','午餐'),station.name);
  free(cutoff-15,station.name);
  put('pickup','luggage',15,t('Pick up stored bags','取回寄存行李'),station.name);
  return {start,base,steps,station,hub,fits:endpoint.known&&cursor<=cutoff};
}
