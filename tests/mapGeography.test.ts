import assert from 'node:assert/strict';
import {test} from 'node:test';
import {toChinese} from '../src/language';
import {previewCities,templates} from '../src/homeRoutes';
import {cityPoint} from '../src/mapCities';
import {clearMapControls,fit,fitPhoneTrip,labelLeader,markerLayout,national,nearestStop,phoneMapReservations,routeBend,routeBounds,type MapStop} from '../src/mapLayout';
import {defaultRegionPlan} from '../src/regionPlan';
import {regionalFeature} from '../src/tripHub';

const cities = templates.map(previewCities);
const yunnan = defaultRegionPlan('yn','2030-05-08');
const saved = (lang:'zh'|'en') => regionalFeature(yunnan,lang,'2030-05-06').stops;

// Check the actual SVG quadratic independently of the layout's subdivisions.
// Samples at most two pixels apart also catch the edge of the blue stroke.
function clearRoute(points:[number,number][],box:number[],unit:number,r:{x:number;y:number;w:number;h:number},context:string){
  for(let i=1;i<points.length;i++){
    const a=points[i-1]!,b=points[i]!,c=routeBend(a,b);
    const steps=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])*unit*.55)||1;
    for(let j=0;j<=steps;j++){
      const t=j/steps,u=1-t;
      const x=(u*u*a[0]+2*u*t*c[0]+t*t*b[0]-box[0]!)*unit;
      const y=(u*u*a[1]+2*u*t*c[1]+t*t*b[1]-box[1]!)*unit;
      if(x>=r.x-3&&x<=r.x+r.w+3&&y>=r.y-3&&y<=r.y+r.h+3)assert.fail(context+' crosses route');
    }
  }
}

test('saved trips and route previews keep their geography at every width from 320 to 1440',()=>{
  const regional = {en:saved('en'),zh:saved('zh')};
  for(let width=320;width<=1440;width++)for(const scale of [1,1.4])for(const lang of ['en','zh'] as const){
    // Same 844px viewport height as review-shots. Also exercise the sheet's
    // minimum map height on small phones in mapHitTargets and mapTripFit.
    const phone=width<945||width/scale<930, zh=lang==='zh', regionsWidth=zh?125:150;
    const w=phone?width:Math.round(width-Math.min(420,Math.max(360,width*.3))-24);
    const h=phone?844-68-58-Math.round(422*Math.min(1.25,scale))+8:844-92-24;
    const base=fit(national,w,h);
    for(const route of [...cities,['beijing','xian'] as const,[]]){
      const stops:readonly MapStop[]=route.length?[]:regional[lang];
      const points=stops.length?stops.map(s=>s.point):route.map(cityPoint);
      const bounds=routeBounds(points);
      const localRoute=route.length>1&&Math.max(bounds[2],bounds[3])<148;
      const cases=localRoute?['saved','preview','reset']:route.length?['saved','preview']:['saved'];
      for(const mode of cases){
        const local=mode==='preview'&&localRoute;
        const zoom=mode!=='saved'&&!local?base:fit(bounds,w,h);
        const blocks=phone?phoneMapReservations(w,h,regionsWidth,local):[
          {x:w-330,y:h-55,w:240,h:65},{x:w-62,y:h-108,w:68,h:150},{x:w-62,y:0,w:70,h:62}];
        const box=phone&&mode==='saved'?fitPhoneTrip(points,w,h):clearMapControls(zoom,points,w,h,blocks);
        const quiet=phone&&!stops.length;
        const pins=markerLayout(box,w,h,route,zh?toChinese:s=>s,blocks,scale,stops,quiet);
        const context=[width,scale,lang,mode,route.join('/')||'yn'].join(' ');
        assert.equal(pins.filter(p=>p.rank).length,stops.length||new Set(route).size,context);
        const buttons:{x:number;y:number}[]=[];
        for(const pin of pins){
          const {x,y,label:r,rank,point,target}=pin, unit=w/box[2];
          assert.ok(Math.hypot(x-(point[0]!-box[0])*unit,y-(point[1]!-box[1])*unit)<=6,context);
          const leader=labelLeader(pin,quiet&&!pin.diameter);
          if(rank){
            assert.ok(r,context+' missing '+pin.id);
            assert.equal(nearestStop(pins,x,y)?.id,pin.id,context+' cannot tap '+pin.id);
          }else {
            assert.equal(leader,undefined,context);
            if(points.length>1&&!stops.some(s=>s.approximate)){
              assert.ok(r,context+' missing background name '+pin.id);
              clearRoute(points,box,unit,r,context+' '+pin.id);
            }
            assert.ok(x===target.x&&y===target.y,context);
          }
          assert.ok(!blocks.some(b=>x>b.x&&x<b.x+b.w&&y>b.y&&y<b.y+b.h),context+' dot under control '+pin.id);
          if(r){
            const gap=Math.hypot(Math.max(0,r.x-x,x-r.x-r.w),Math.max(0,r.y-y,y-r.y-r.h));
            assert.ok(gap>0&&(rank?gap<=40:gap<=16)||leader,context+' detached '+pin.id);
            buttons.push({x:r.x+r.w/2,y:r.y+r.h/2});
          }
          if(leader){
            assert.ok(rank&&r,context);
            const endX=x+leader.dx,endY=y+leader.dy;
            assert.ok(endX>=r.x&&endX<=r.x+r.w&&endY>=r.y&&endY<=r.y+r.h,context);
          }
          buttons.push(target);
        }
        for(const [i,{x,y}] of buttons.entries()){
          assert.ok(x>=12&&x<=w-12&&y>=12&&y<=h-12,context);
          assert.ok(!blocks.some(b=>x+12>b.x&&x-12<b.x+b.w&&y+12>b.y&&y-12<b.y+b.h),context);
          for(let j=0;j<i;j++)assert.ok(Math.max(Math.abs(x-buttons[j]!.x),Math.abs(y-buttons[j]!.y))>=25,context);
        }
      }
    }
  }
});

test('the saved Beijing to Xi’an map hides crowded background cities and restores them at higher zoom',()=>{
  const route=['beijing','xian'] as const;
  const w=390,h=304,box=fitPhoneTrip(route.map(cityPoint),w,h);
  const blocks=phoneMapReservations(w,h,150,false);
  const pins=markerLayout(box,w,h,route,s=>s,blocks,1,[],true);
  for(const width of [320,390]){
    const view=fitPhoneTrip(route.map(cityPoint),width,h);
    const pin=markerLayout(view,width,h,route,s=>s,phoneMapReservations(width,h,150,false),1,[],true).find(p=>p.id==='pingyao');
    assert.ok(pin?.label,'use another side of Pingyao before hiding it');
    clearRoute(route.map(cityPoint),view,width/view[2],pin.label,'Pingyao '+width);
  }
  for(const city of ['tianjin','hohhot'] as const){
    const pin=pins.find(p=>p.id===city);
    if(city==='hohhot')assert.ok(!pin);
    else {
      assert.ok(pin?.label);
      assert.equal(pin.x,(cityPoint(city)[0]-box[0])*(w/box[2]));
      assert.ok(pin.label.x>pin.x);
    }
    const [x,y]=cityPoint(city);
    const closer=markerLayout(fit([x-24,y-24,48,48],w,h),w,h,route,s=>s,blocks,1,[],true);
    assert.ok(closer.find(pin=>pin.id===city)?.label);
  }
});

test('close stops keep their numbers and separate controls, with the nearest dot winning a tap and route order breaking ties',()=>{
  const w=390,h=304,box=fit(national,w,h);
  const route=['shenzhen','hongkong'] as const;
  const pins=markerLayout(box,w,h,route,s=>s,phoneMapReservations(w,h,150,false),1,[],true).filter(p=>p.rank);
  assert.equal(pins.length,2);
  for(const p of pins){
    assert.ok(p.label&&p.diameter&&p.caption.includes(String(p.rank)));
    assert.equal(nearestStop(pins,p.x,p.y),p);
    assert.equal(p.x,(p.point[0]!-box[0])*(w/box[2]));
    assert.equal(p.y,(p.point[1]!-box[1])*(w/box[2]));
  }
  assert.equal(nearestStop([{x:10,y:10,rank:2},{x:12,y:10,rank:1}],11,10)?.rank,1);
  assert.equal(nearestStop(pins,10,10),undefined);
});

test('a pair can share the 6px allowance without losing the centres of either target',()=>{
  const box:[number,number,number,number]=[0,0,320,200];
  const stops=[{id:'a',rank:1,name:'A',point:[100,100] as [number,number]},
    {id:'b',rank:2,name:'B',point:[115,100] as [number,number]}];
  const pins=markerLayout(box,320,200,[],s=>s,[],1,stops).filter(p=>p.rank);
  assert.equal(pins.length,2);
  for(const p of pins){
    assert.ok(Math.abs(p.x-p.point[0]!)>5&&Math.abs(p.x-p.point[0]!)<=6);
    assert.deepEqual(p.target,{x:p.x,y:p.y});
  }
  assert.ok(Math.abs(pins[0]!.x-pins[1]!.x)>=25);
});
