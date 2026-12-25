import {cities} from './catalog';
import type {Answers} from './planFlow';
import type {Preferences} from './planner';
import {toChinese} from './language';

export function tripStats(stops:number,legs:number,zh:boolean){
  const sights=zh?stops+' 处景点':stops+(stops===1?' sight':' sights');
  if(!legs)return sights;
  return sights+' · '+legs+(zh?' 次换城':legs===1?' trip between cities':' trips between cities');
}

// Group related defaults. If only one value is inferred, mark that value alone.
export function reviewPair(first:string,second:string,firstDefault:boolean,secondDefault:boolean,zh:boolean){
  const mark=zh?'（默认）':' (default)';
  return first+(firstDefault&&!secondDefault?mark:'')+' · '+second+(secondDefault?mark:'');
}

export function logisticsText(f:Preferences,a:Answers,zh:boolean){
  const t=(value:string)=>zh?toChinese(value):value;
  const tier=f.hotel??f.budget;
  const hotel=t(tier)+(zh?tier==='Premium'?'酒店':'型酒店':' hotel');
  const budget=t(f.budget)+(zh?'预算':' budget');
  const place=(city:Preferences['arrival'],point?:string)=>
    [zh?cities[city].chinese:cities[city].name,point].filter(Boolean).join(' ');
  const arrive=place(f.arrival,f.arrivalPoint),leave=place(f.departure,f.departurePoint);
  const entry=zh?(f.arrivalTime?f.arrivalTime+' ':'')+'抵达'+arrive:
    ['Arrive',arrive,f.arrivalTime].filter(Boolean).join(' ');
  const exit=zh?(f.departureTime?f.departureTime+' ':'')+'离开'+leave:
    ['Leave',leave,f.departureTime].filter(Boolean).join(' ');
  return reviewPair(hotel,budget,!a.hotel,!a.budget,zh)+'\n'+
    reviewPair(entry,exit,!a.arrival&&!a.arrivalPoint&&!a.arrivalTime,
      !a.departure&&!a.departurePoint&&!a.departureTime,zh);
}
