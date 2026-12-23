import {cities,type CityId,type Place} from './catalog';
import type {Language} from './language';
import type {Stop} from './dayModel';
import type {Point,Pair} from './sightGuides';
import regionalIndoor from './indoorPlaces.json';
import {diningGuide} from './diningGuide';
import waypoints from './dayEveningStops.json';
import evenings from './dayEvenings.json';
import {points,ride,type Location} from './dayTravel';

type Evening={name:Pair;area:Pair;idea:Pair;wgs84:Point;kind?:'indoor'|'show'};
export const nightGuide=evenings as unknown as Record<CityId,Evening[]>;
// Some streets are also the city's dining meeting point. Never turn a
// second label for the same place into a separate stop.
const sameStreet:Partial<Record<CityId,string>>={
  beijing:'qianmen',xian:'muslim-quarter',hangzhou:'hefang',lijiang:'lijiang-old-town',nanjing:'fuzimiao',
  xiamen:'zhongshan-road-xm',harbin:'central-street-hl',dunhuang:'shazhou-market',urumqi:'grand-bazaar',
  pingyao:'py-street',hohhot:'hh-saishang',luoyang:'ly-old-town',huangshan:'hs-tunxi',jingdezhen:'jd-taoxichuan',
  changsha:'cs-pozi',guiyang:'gy-qingyun',sanya:'sy-market',shenyang:'sys-zhongjie',yanji:'yj-market',
  yinchuan:'yc-market',xining:'xn-mojia',lhasa:'ls-barkhor',kashgar:'kg-old-city',taipei:'tp-shilin',
};
export function localStops(city:CityId,lang:Language){
  const d=diningGuide[city],z=lang==='zh',k=z?1:0;
  const walks=nightGuide[city].map((v,i):Stop=>({
    id:'walk-'+city+'-'+i,en:v.name[0],zh:v.name[1],name:v.name[k],area:v.area[k],pin:v.name[1]+' · '+v.area[1],
    point:v.wgs84,minutes:45,closed:false,night:v.idea[k],indoor:v.kind==='indoor',show:v.kind==='show',suggested:true,
  }));
  if(!sameStreet[city]&&!d.name.includes('Restaurant'))walks.push({
    id:'food-'+city,en:d.name,zh:d.zh,name:z?d.zh:d.name,area:z?d.district:d.area,minutes:55,
    pin:d.address,point:points[city].dining,closed:false,suggested:true,
  });
  // The same public streets also work as independent short daytime walks.
  for(const [i,w] of waypoints[city].entries()){
    const point=w.wgs84 as unknown as Point;
    const nearest=nearby({name:'',point},walks.filter(s=>s.night),false)[0]?.s;
    const district=city==='guilin'&&nearest?.pin.endsWith('阳朔')?'阳朔 ':'';
    walks.push({id:'lane-'+city+'-'+i,en:w.name[0]!,zh:w.name[1]!,name:w.name[k]!,area:nearest?.area??w.name[k]!,
      point,minutes:55,closed:false,suggested:true,pin:cities[city].chinese+' '+district+w.name[1]!});
  }
  return walks;
}
// Use the existing regional indoor record when it is a better match
// for the overnight district, including stays outside central Guilin.
export function coveredPlace(city:CityId,district:string,lang:Language):Stop|undefined{
  const key=city==='guilin'&&district==='Yangshuo'?'gx1':city==='dali'?'yn1':
    city==='lijiang'?'yn2':city==='kashgar'?'xj1':city==='sanya'?'hi0':undefined;
  if(!key)return;
  const {title,pin}=regionalIndoor[key];
  return {id:'indoor-'+key,name:lang==='zh'?pin:title,en:title,zh:pin,area:pin,pin,minutes:75,closed:false,indoor:true};
}
const museums=new Set(['reed-flute','yellow-dragon-cave','py-bank','py-county','tj-porcelain','jd-workshop','sys-marshal','tower','tp-101','cs-xiejiaping']);
export function indoors(place:Place){
  return (place.id!=='palace'&&/museum|gallery|aquarium/i.test(place.name))||museums.has(place.id);
}
export function nearby(from:Location,stops:Stop[],slow:boolean){
  return stops.flatMap(s=>{
    if(!s.point||s.closed||s.show)return [];
    const trip=ride(from,s,slow,s.mode);
    return trip.minutes<=30&&trip.km!==undefined?[{s,trip}]:[];
  }).sort((a,b)=>a.trip.minutes-b.trip.minutes||a.trip.km-b.trip.km);
}
