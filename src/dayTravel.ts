import type {CityId} from './catalog';
import {dayRail,type DayRail} from './dayRail';
import locations from './dayPoints.json';
import stations from './dayStations.json';
import type {DayModel,Mode} from './dayModel';
import type {Point} from './sightGuides';
import type {Band} from './estimate';

type Locations={center:Point;hotels:Record<string,Point>;sights:Record<string,Point>;airports:Record<string,Point>;dining:Point};
// WGS84, longitude first. These are area centres for budgeting, never a pin
// for a particular hotel, an entrance or a ticketed departure.
export const points=locations as unknown as Record<CityId,Locations>;
export function distance(a:Point,b:Point){
  const r=Math.PI/180;
  const x=Math.sin((b[1]-a[1])*r/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin((b[0]-a[0])*r/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(x,1)));
}
// A meeting place can have a verified address but no verified coordinates.
// In that case use the usual route allowance, never the sight's own point.
export type Location={name:string;point?:Point;meeting?:{name:string;point?:Point};pin?:string;hotel?:boolean;area?:string;id?:string;mode?:Mode;direct?:boolean};
export function terminal(city:CityId|undefined,name:string|undefined,air:boolean){
  const key=name?.split(' · ').at(-1)?.trim();
  const station=key&&Object.keys(stations).find(k=>key===k);
  if(station)return {point:stations[station as keyof typeof stations] as unknown as Point};
  if(!city||!air)return {};
  const airports=points[city].airports;
  const codes=Object.keys(airports);
  const code=name?codes.find(c=>new RegExp('\\b'+c+'\\b','i').test(name)):codes.length===1?codes[0]:undefined;
  return code?{point:airports[code],code}:{};
}
const nearestFive=(v:number)=>5*Math.round(v/5);
export function taxiCost(km:number):Band{
  const extra=Math.max(0,km*1.35-3);
  return [nearestFive(10+extra*1.9),nearestFive(14+extra*3.6)];
}
const publicRides:Record<string,Mode>={
  'great-wall':'bus',army:'bus','qd-laoshan':'metro','hs-mountain':'bus',
  tianchi:'bus','tp-jiufen':'bus','jd-wuyuan':'bus',wulingyuan:'bus','ngong-ping':'bus',
  'km-stone-forest':'bus','xn-kumbum':'bus',
};
const airportModes:Record<string,Mode>={
  PEK:'train',PKX:'train',XIY:'metro',PVG:'metro',SHA:'metro',HGH:'metro',TFU:'metro',CTU:'metro',CKG:'metro',
  CAN:'metro',SZX:'metro',HKG:'train',NKG:'metro',HRB:'bus',TSN:'metro',TAO:'metro',WUH:'metro',CSX:'metro',
  KWE:'metro',KMG:'metro',INC:'bus',TPE:'metro',
};
const round=(n:number)=>Math.ceil(n/5)*5;
export type WalkingProfile=boolean|Pick<DayModel,'slow'|'answers'|'direct'|'preferMetro'>;
type Ride={mode:Mode;minutes:number;km:number|undefined;reason?:'mobility'|'toddler';
  rail?:DayRail;taxiMinutes?:number;budgetMinutes?:number;directReason?:'children'|'schedule'};
// The slower approach applies in either direction. Regional stop keys
// use the same terrain as their partner sights.
const mountainRoads=new Set([
  'great-wall','bj2','cd-jinshanling','hs-mountain','ah0','hs-hongcun','ah1','tianchi','yj-changbai','jl0',
  'tp-jiufen','wulingyuan','tianmen','jade-dragon','gy-xijiang','gy-huangguoshu','gz0','sn2',
  'dt-hanging','kg-karakul','ls-yamdrok','xn-lake','yc-rock','ngong-ping','qd-laoshan',
  'he1','xj2','hn0','xz2','qh0','gx2','tw2','ly-shaolin','ha1','jd-wuyuan','jx1','jx2','sd2','gz1','fj1',
]);
export function taxiMinutes(km:number,slow:boolean,from?:string,to?:string){
  const road=km*1.35;
  const mountain=mountainRoads.has(from??'')||mountainRoads.has(to??'');
  const approach=Math.min(road,40)/(road>15?45:20);
  const beyond=Math.max(0,road-40)/(mountain?55:70);
  return round((approach+beyond)*60+(slow?10:5));
}
export const transferWait=5;
export function ride(from:Location,to:Location,profile:WalkingProfile,preferred?:Mode,allowance=35):Ride{
  const slow=typeof profile==='boolean'?profile:profile.slow;
  const group=typeof profile==='boolean'?undefined:profile.answers;
  const limited=group?.mobility?'mobility':group?.childAges?.some(age=>age!==null&&age<3)?'toddler':undefined;
  const a=(from.meeting??from).point,b=(to.meeting??to).point;
  const km=a&&b?distance(a,b):undefined;
  if(km===undefined)return {mode:'check' as const,minutes:allowance+(slow?10:0),km};
  // Both of these airport links are recorded in the city guide. Depending
  // on the hotel, their straight-line distance can fall just below 25 km.
  const connected=[from.id,to.id].some(code=>code==='KMG'||code==='INC');
  const rail=km>25?dayRail(from.id,to.id,slow):undefined;
  const transit=rail?'train':(km>25||connected)&&(publicRides[to.id??'']??publicRides[from.id??'']??airportModes[from.id??'']??airportModes[to.id??'']);
  const pudong=(id?:string)=>id==='lujiazui'||id==='tower';
  const crossesRiver=(pudong(from.id)||pudong(to.id))&&pudong(from.id)!==pudong(to.id);
  // Slower walking changes the time estimate. Only a mobility need or
  // a very young child justifies cutting the walking radius to 350 m.
  const short=km<=(limited ? 0.35 : slow ? 1 : 1.25);
  const metro=typeof profile!=='boolean'&&profile.preferMetro&&!limited&&!preferred&&!short&&km<=12&&
    (from.hotel||to.hotel)&&![from.id,to.id].includes('longjing');
  const mode=transit||(crossesRiver||metro?'metro':undefined)||(short&&(!preferred||preferred==='taxi')?'walk':preferred??'taxi');
  const reason=mode==='taxi'&&km<=1?limited:undefined;
  const speed=mode==='train'?125:mode==='bus'?(km>30?60:35):mode==='walk'?(slow?2.5:4):mode==='ferry'?25:km>18?45:24;
  const taxi=taxiMinutes(km,slow,from.id,to.id);
  const minutes=mode==='taxi'?taxi:
    round(km*1.25/speed*60+(mode==='walk'?0:mode==='train'?45:12))+(slow&&mode!=='walk'?10:0);
  // Only buses and metro need the road-based waiting floor.
  // Airport express trains keep their own allowance. Booked transfers
  // between hotel bases have a separate timetable and station buffer.
  if(km>15&&(mode==='train'||mode==='bus'||mode==='metro')){
    const total=mode==='train'?rail?.minutes??minutes:Math.max(minutes,round(taxi*1.5+transferWait));
    const children=group?.childAges?.some(age=>age!==null&&age<7);
    if((children||from.direct||to.direct||typeof profile!=='boolean'&&profile.direct)&&(!rail||taxi<total)){
      return {mode:'taxi',km,minutes:taxi,directReason:children?'children':'schedule'};
    }
    return {mode,km,rail,taxiMinutes:taxi,budgetMinutes:minutes,minutes:total};
  }
  return {mode,km,reason,minutes:Math.max(5,minutes)};
}
