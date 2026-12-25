import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {helperTrip} from '../src/helperTrip.ts';

export function saved(cities,days=3,start='2027-05-12'){
  const trip=buildTrip({...defaultPreferences(days,[cities].flat(),start),people:2});
  return JSON.parse(JSON.stringify(helperTrip({kind:'city',item:{trip}})));
}
export const classic=['beijing','xian','shanghai'];
export const rainyRoutes=[classic,['shanghai','suzhou','hangzhou'],['guangzhou','guilin']];

export function lastRequests(){
  return [
    ['Keep the history sights on my Beijing trip.',saved('beijing'),'replan_trip',{interests:['History']}],
    ['西安的三天多安排些美食。',saved('xian'),'replan_trip',{interests:['Food']}],
    ['Replan Beijing, Xi’an and Shanghai for more nature.',saved(classic,9,'2027-09-13'),'replan_trip',{interests:['Nature']}],
    ['桂林行程想多吃点当地小吃。',saved('guilin'),'replan_trip',{interests:['Food']}],
    ['Make time for food and history in Chengdu.',saved('chengdu',6,'2027-10-22'),'replan_trip',{interests:['Food','History']}],
    ['杭州第二天下雨，换成室内景点。',saved('hangzhou'),'replan_day',{day:2,rain:true}],
    ['Plan for rain in Shanghai, Suzhou and Hangzhou.',saved(rainyRoutes[1],9),'replan_trip',{rain:true}],
    ['青岛这三天想少走路。',saved('qingdao'),'replan_trip',{lessWalking:true}],
    ['We land Saturday morning, please drop Qianmen.',saved('beijing',5,'2032-04-10'),'remove_stop',{day:3,id:'qianmen'}],
    ['请帮我订酒店并把第二天改到十点出发。',saved('beijing')]
  ];
}

export function fullDayRequests(){
  return [
    ['Replan my six days in Beijing around the modern city.',saved('beijing',6,'2027-10-22'),'replan_trip',{interests:['Modern city']}],
    ['上海四天想多看自然风光。',saved('shanghai',4,'2027-07-04'),'replan_trip',{interests:['Nature']}],
    ['Replan my four days in Beijing for history.',saved('beijing',4,'2027-07-04'),'replan_trip',{interests:['History']}],
    ['西安行程遇到雨天，请调整。',saved('xian',6,'2027-10-22'),'replan_trip',{rain:true}],
    ['Plan my Beijing trip for rain.',saved('beijing',6,'2027-10-22'),'replan_trip',{rain:true}],
    ['苏州这几天下雨，帮我调整行程。',saved('suzhou',4,'2027-07-04'),'replan_trip',{rain:true}]
  ];
}

export function repairRequests(){
  const start='2027-09-01',route=['xian','chengdu'];
  return [
    ['Plan less walking from Xi’an to Chengdu.',saved(route,8,start),'replan_trip',{lessWalking:true}],
    ['西安到成都的八天行程，带一个孩子。',saved(route,8,start),'replan_trip',{children:1}],
    ['Make my week in Lijiang more relaxed.',saved('lijiang',7,'2032-04-10'),'replan_trip',{pace:'Relaxed'}],
    ['拉萨这几天会下雨，请调整行程。',saved('lhasa',3,start),'replan_trip',{rain:true}],
    ['Plan my Shanghai trip for rain.',saved('shanghai',4,start),'replan_trip',{rain:true}]
  ];
}
