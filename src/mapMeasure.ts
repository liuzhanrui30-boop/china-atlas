import type {Point} from './regionMapLayout';

export type GeoPoint={lat:number;lon:number};
const rad=Math.PI/180,earthKm=6371.0088;

export function inverseProject(p:Point):GeoPoint{
  const u=p.x-369.3,v=p.y+598.5;
  return {lat:Math.asin(Math.max(-1,Math.min(1,(1332423.38-u*u-v*v)/1174718.2)))/rad,
    lon:105+Math.atan2(u,v)/.01007142714};
}

export function separation(a:GeoPoint,b:GeoPoint){
  const h=Math.sin((a.lat-b.lat)*rad/2)**2
    +Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lon-b.lon)*rad/2)**2;
  return 2*earthKm*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));
}

export function distanceText(km:number,zh:boolean){
  if(km<.5)return zh?'不到 0.5 公里':'under 0.5 km';
  return (km<10?km.toFixed(1):Math.round(km))+(zh?' 公里':' km');
}

// A local scale along the horizontal through the center. The Albers
// projection changes both scale and true-north direction across the country.
export function rulerFor(center:Point,scale:number,pixels=76){
  const half=pixels/(2*scale);
  const span=separation(inverseProject({...center,x:center.x-half}),inverseProject({...center,x:center.x+half}));
  if(!Number.isFinite(span)||span<=0)return;
  const step=10**Math.floor(Math.log10(span));
  const units=span/step;
  const km=(units>=5?5:units>=2?2:1)*step;
  return {km,pixels:km/span*pixels,north:-Math.atan2(center.x-369.3,center.y+598.5)/rad};
}
