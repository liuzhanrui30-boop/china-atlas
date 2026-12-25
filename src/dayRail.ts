import {durationText} from './durationText';
import {corridorHours} from './rail';
import type {Pair} from './sightGuides';

// Allowances in minutes, never departures. The Dali corridor uses the
// upper end of the catalogue range. See docs/content-to-check.md for
// transfers and services that need checking against a dated timetable.
type Connection={city:Pair;station:Pair;access:number;train:number;onward:number};
const dali:Connection={
  city:['Lijiang station','丽江站'],station:['Dali station','大理站'],access:35,
  train:60*corridorHours('lijiang','dali')!,onward:40,
};
const falls:Connection={
  city:['Guiyang (check ticket)','贵阳（以车票为准）'],station:['Anshun West','安顺西站'],access:30,train:45,onward:60,
};
const lines:Record<string,Connection>={
  'dali-old-town':dali,erhai:{...dali,onward:35},
  'yj-changbai':{city:['Yanji West','延吉西站'],station:['Changbaishan station','长白山站'],access:35,train:80,onward:50},
  'gy-huangguoshu':falls,gz0:falls,
  'gy-xijiang':{city:falls.city,station:['Kaili South','凯里南站'],access:30,train:65,onward:70},
  sc2:{city:['Chengdu East','成都东站'],station:['Leshan station','乐山站'],access:40,train:60,onward:40},
  sn2:{city:['Xi’an North','西安北站'],station:['Huashan North','华山北站'],access:45,train:45,onward:35},
};

export function dayRail(from:string|undefined,to:string|undefined,slow:boolean){
  const back=!!from&&Object.hasOwn(lines,from);
  // A ride between two outlying sights does not start or end at the city base.
  if(back&&to&&Object.hasOwn(lines,to))return;
  const key=back?from:to;
  if(!key||!Object.hasOwn(lines,key))return;
  const {access,train,onward,city,station}=lines[key]!;
  const first=(back?onward:access)+(slow?5:0);
  const last=(back?access:onward)+(slow?5:0);
  const wait=30;
  return {back,first,wait,train,last,minutes:first+wait+train+last,from:back?station:city,to:back?city:station};
}
export type DayRail=NonNullable<ReturnType<typeof dayRail>>;

export function railDetails(leg:DayRail,z:boolean,printing=false){
  const start=leg.from[+z],end=leg.to[+z];
  const duration=(n:number)=>durationText(n,z,printing);
  const parts=z?
    ['前往车站 '+duration(leg.first),'进站候车 '+duration(leg.wait),'火车 '+duration(leg.train),'出站接驳 '+duration(leg.last)]:
    ['To station '+duration(leg.first),'At station '+duration(leg.wait),'Train '+duration(leg.train),'Onward '+duration(leg.last)];
  return [
    {label:z?'火车区间':'Rail segment',value:start+(printing?' → ':z?' 至 ':' to ')+end},
    {label:z?'分段估算':'Estimated times',value:parts.join(' · ')},
  ];
}
