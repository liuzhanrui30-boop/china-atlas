import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cityIds,type CityId} from '../src/catalog';
import {toChinese} from '../src/language';
import {cityPoint} from '../src/mapCities';
import {fitPhoneTrip,markerLayout,phoneMapReservations,routeBend,type MapStop} from '../src/mapLayout';
import {templatePreferences,templates,tripRoute} from '../src/planner';
import {defaultRegionPlan,regionalIds} from '../src/regionPlan';
import {regionalFeature} from '../src/tripHub';

const sizes=[[320,150],[320,214],[320,304],[390,304],[430,304],[768,445]] as const;

function check(route:CityId[],width:number,height:number,zh:boolean,stops:MapStop[]=[]) {
  const points=stops.length ? stops.map(stop=>stop.point) : route.map(cityPoint);
  const box=fitPhoneTrip(points,width,height);
  const scale=width/box[2];
  const name=(stops.length?stops.map(s=>s.id):route).join(' → ')+' '+width+'×'+height+(zh?' zh':' en');
  assert.ok(Math.abs(scale*box[3]-height)<1e-6,name);
  // Search ends 6px above the plane. The Regions button starts 58px
  // above the sheet, which covers the bottom 8px of the plane.
  const buttonTop=height-8-58;
  const clear=(x:number,y:number,r:number)=>{
    assert.ok(x-r>=0 && x+r<=width && y-r>=0 && y+r<buttonTop,name+' at '+x+','+y);
  };
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i]!;
    clear((x-box[0])*scale,(y-box[1])*scale,12);
    if(!i)continue;
    // A quadratic Bézier stays within the triangle of its endpoints and
    // control point. Include the outer 7px stroke and both rounded ends.
    const bend=routeBend(points[i-1]!,[x,y]);
    clear((bend[0]-box[0])*scale,(bend[1]-box[1])*scale,3.5);
  }
  const blocks=phoneMapReservations(width,height,zh?125:150,false);
  const pins=markerLayout(box,width,height,route,zh?toChinese:s=>s,blocks,1,stops,!stops.length).filter(p=>p.rank);
  assert.equal(pins.length,stops.length||new Set(route).size,name);
  for(const pin of pins) {
    const r=pin.label;
    assert.ok(r,name+' missing '+pin.name);
    assert.ok(r.y>=0 && r.y+r.h<=height && r.x>=0 && r.x+r.w<=width,name);
    for(const b of blocks)assert.ok(r.x>=b.x+b.w||r.x+r.w<=b.x||r.y>=b.y+b.h||r.y+r.h<=b.y,name+' '+pin.name);
    blocks.push(r);
  }
}

test('every city pair in both directions fits its numbered pins and curved line clear of Discover controls',()=>{
  for(const a of cityIds)for(const b of cityIds) {
    const route=a===b?[a]:[a,b];
    for(const zh of [false,true])check(route,320,304,zh);
  }
});

test('fitted trip labels clear Search and All regions on short phones, phones and tablets',()=>{
  const routes:CityId[][]=[['beijing','xian'],['xian','beijing'],['shanghai','suzhou','hangzhou','nanjing','huangshan','jingdezhen'],
    ['kashgar','harbin','hongkong','shenzhen','macao','sanya','kashgar'],
    ...templates.map(t=>tripRoute(templatePreferences(t)))];
  for(const [w,h] of sizes)for(const zh of [false,true]) {
    for(const route of routes)check(route,w,h,zh);
    for(const id of regionalIds){
      const plan=defaultRegionPlan(id,'2030-05-08',[0,1,2,3]);
      const {stops}=regionalFeature(plan,zh?'zh':'en','2030-05-06');
      check([],w,h,zh,stops);
    }
  }
});
