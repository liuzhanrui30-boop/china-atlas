import type {Place} from './catalog';
import {points} from './dayTravel';
import {toChinese} from './language';
import type {MapStop} from './mapLayout';
import {projectRegion} from './regionMapLayout';
import {sightTitle} from './sightTitle';

// Map-only WGS84 centres. No Point tuple, Location or navigation address
// is exposed. See docs/outing-transport.md for provenance and licence.
export type AreaPoint=Readonly<{kind:'area';longitude:number;latitude:number}>;
const area=(longitude:number,latitude:number):AreaPoint=>({kind:'area',longitude,latitude});
const areas=new Map<string,AreaPoint>([
  ['jiuzhaigou',area(103.9168,33.2690)],['huanglong',area(103.8332,32.7411)],
  ['badaling',area(116.0121,40.3576)],['dujiangyan',area(103.6093,31.0034)],
  ['mount-qingcheng',area(103.5708,30.9003)],['mount-emei',area(103.3285,29.5444)],
  ['zhujiajiao',area(121.0492,31.1163)],['ocean-park',area(114.1708,22.2348)],
]);
export const areaPoint=(id:string)=>areas.get(id);
export function areaCaption(id:string,zh:boolean){
  if(!areas.has(id))return;
  if(id==='mount-emei')return zh?'大致区域在山上，距报国寺入口约 12 公里。请另查入口。':
    'Approximate area on the mountain, about 12 km from the Baoguo entrance. Check your entrance separately.';
  return zh?'大致区域。请另查景区入口。':'Approximate area. Check the entrance separately.';
}

// Convert directly to drawing coordinates. No connecting line can imply
// an entrance, a walking route or a verified transfer.
export function outingPins(visits:Place[],zh:boolean):MapStop[]{
  if(!visits.some(p=>p.outing))return [];
  const pins:MapStop[]=[];
  for(const place of visits){
    const point=points[place.city].sights[place.id];
    const region=areaPoint(place.id);
    if(!point&&!region)return [];
    const {x,y}=projectRegion(region?{lon:region.longitude,lat:region.latitude}:{lon:point![0],lat:point![1]});
    const title=place.outing?.pointName?.[zh?1:0]??sightTitle(zh?toChinese(place.name):place.name);
    const name=region?title+(zh?' · 大致区域':' · approximate area'):title;
    pins.push({id:'visit-'+place.id,name,point:[x,y],rank:pins.length+1,...(region?{approximate:true}:{})});
  }
  return pins;
}
