import {cityIds,type CityId} from '../src/catalog';
import {buildTrip,defaultPreferences,paces,templatePreferences,templates,type Preferences} from '../src/planner';

export const start='2027-04-07';
export const cases:[CityId[],number,Partial<Preferences>?][]=[
  [['beijing','xian','shanghai'],10],[['beijing'],7],[['xian'],4,{pace:'Full'}],
  [['shanghai'],5],[['chengdu','chongqing'],7],[['guilin'],4,{people:3,childAges:[5]}],
  [['suzhou','hangzhou'],6],
];
for(const [i,c] of cityIds.filter(c=>!cases.some(([ids])=>ids.includes(c))).entries()){
  cases.push([[c],4,{pace:paces[i%3]}]);
}
export const build=([ids,days,options]:typeof cases[number])=>buildTrip({...defaultPreferences(days,ids),start,pace:'Balanced',...options});

export function dayCases(){
  return [...templates.map(t=>buildTrip({...templatePreferences(t),start:'2030-05-05'})),...cases.map(build)];
}
