import geography from '../assets/map.json';
import {regionalGuide,type RegionalPreferences,type RegionId} from './regionPlan';

export type Point={x:number;y:number};
export const gap=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y);
// Same Albers projection as the national map and its offline terrain.
export function projectRegion({lon,lat}:{lon:number;lat:number}):Point{
  const r=Math.sqrt(1332423.38-1174718.2*Math.sin(lat*Math.PI/180));
  const a=(lon-105)*.01007142714;
  return {x:369.3+r*Math.sin(a),y:r*Math.cos(a)-598.5};
}
const sizes=new Map<RegionId,Point[]>();
function extent(id:RegionId){
  const old=sizes.get(id);
  if(old)return old;
  const coords=geography.regions[id].match(/-?[\d.]+/g)!.map(Number);
  const xs=coords.filter((_,i)=>i%2===0),ys=coords.filter((_,i)=>i%2===1);
  const value=[{x:Math.min(...xs),y:Math.min(...ys)},{x:Math.max(...xs),y:Math.max(...ys)}];
  sizes.set(id,value);
  return value;
}

// Keep every hit target at least 44 pt. Draw a hairline to the true schematic
// point when several venues are close together, e.g. the two Suzhou museums.
function arrange(points:Point[],width:number,height:number){
  const out:Point[]=[];
  const choices=points.map((p,i)=>({p,i,neighbors:points.filter(q=>gap(p,q)<46).length}));
  // Place isolated points first, keeping room on the far side of a cluster.
  for(const {p,i} of choices.sort((a,b)=>a.neighbors-b.neighbors)){
    let best=p,score=Infinity;
    for(let r=0;r<=180;r+=6){
      if(r>score)break;
      const count=r===0?1:20;
      for(let k=0;k<count;k++){
        const angle=k*2*Math.PI/count-Math.PI/2;
        const q={x:p.x+Math.cos(angle)*r,y:p.y+Math.sin(angle)*r};
        if(q.x<24||q.x>width-24||q.y<24||q.y>height-24)continue;
        if(q.x<52&&q.y<64||q.x<104&&q.y>height-57)continue;
        if(out.some(v=>Math.abs(v.x-q.x)<45&&Math.abs(v.y-q.y)<45))continue;
        const cost=r+points.reduce((n,v,j)=>j===i?n:n+Math.max(0,26-gap(q,v))*.46,0);
        if(cost<score){best=q;score=cost;}
      }
    }
    out[i]=best;
  }
  return out;
}

export function regionMapLayout(p:RegionalPreferences,width:number,height:number,close:boolean){
  const {stops}=regionalGuide(p.id);
  const actual=p.order.map(i=>projectRegion(stops[i]!.location));
  const all=close&&actual.length>1?actual:[...extent(p.id),...actual];
  const x=all.map(q=>q.x),y=all.map(q=>q.y);
  const cx=(Math.max(...x)+Math.min(...x))/2,cy=(Math.max(...y)+Math.min(...y))/2;
  const scale=Math.min(900,(width-80)/(Math.max(...x)-Math.min(...x)||.08),
    (height-80)/(Math.max(...y)-Math.min(...y)||.08));
  const left=cx-width/(2*scale),top=cy-height/(2*scale);
  const projected=actual.map(v=>({x:(v.x-left)*scale,y:(v.y-top)*scale}));
  const centers=arrange(projected,width,height);
  const pins=projected.map((point,i)=>({point,center:centers[i]!,index:p.order[i]!}));
  let path='';
  // Join true points. Displaced labels are explicitly linked to those points.
  projected.forEach((point,i)=>{
    if(!i){path='M'+point.x+','+point.y;return;}
    const a=projected[i-1]!;
    const bx=(a.x+point.x)/2+(point.y-a.y)*.1;
    const by=(a.y+point.y)/2-(point.x-a.x)*.1;
    path+='Q'+bx+','+by+' '+point.x+','+point.y;
  });
  return {pins,path,scale,left,top};
}

type Rect={x:number;y:number;width:number;height:number};
function collides(r:Rect,s:Rect){
  return r.x<s.x+s.width+2&&s.x<r.x+r.width+2&&r.y<s.y+s.height+2&&s.y<r.y+r.height+2;
}
function labelWidth(label:string) {
  return Math.ceil(15+Array.from(label).reduce((w,ch)=>w+(
    /[^\x00-\xff]/.test(ch)?12:/[iljtfr. ']/.test(ch)?4:/[mWMw]/.test(ch)?10.8:/[A-Z]/.test(ch)?8.9:7.3),0));
}
export function mapLabels(pins:ReturnType<typeof regionMapLayout>['pins'],labels:string[],width:number,height:number,active:number){
  const placed:Rect[]=pins.map(({center:c})=>({x:c.x-21,y:c.y-21,width:42,height:42}));
  placed.push({x:0,y:0,width:31,height:41},{x:0,y:height-36,width:82,height:36});
  const results:(Rect&{label:string;index:number})[]=[];
  for(const {center:c,index} of pins.slice().sort((a,b)=>Number(b.index===active)-Number(a.index===active))){
    const name=labels[index]!,w=labelWidth(name),h=22;
    const clamp=(x:number)=>Math.min(Math.max(5,x),width-w-5);
    const lateral=[[c.x+24,c.y-11],[c.x-24-w,c.y-11]] as const;
    const sides=c.x<width/2?lateral:[lateral[1],lateral[0]];
    const candidates=[...sides,...[.5,.08,.92].flatMap(f=>[24,-46].map(offset=>[clamp(c.x-w*f),c.y+offset] as const))];
    for(const [x,y] of candidates){
      const box={x,y,width:w,height:h};
      if(x<4||x+w>width-4||y<4||y+h>height-4||placed.some(other=>collides(other,box)))continue;
      placed.push(box);
      results.push({...box,label:name,index});
      break;
    }
  }
  return results;
}
