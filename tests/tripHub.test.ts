import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildTrip,defaultPreferences} from '../src/planner';
import {saveTrip} from '../src/tripsStore';
import {defaultRegionPlan,regionalIds,regionalDays} from '../src/regionPlan';
import {regionalFeature,tripHub} from '../src/tripHub';
import {fit,markerLayout,routeBounds} from '../src/mapLayout';

const now='2031-01-06';
const one=saveTrip({items:[],activeId:''},buildTrip({...defaultPreferences(),start:'2031-02-01'}));
const city='city/'+one.activeId;
const yn={plan:defaultRegionPlan('yn','2031-01-05'),updated:1,done:[]};
const gx={plan:defaultRegionPlan('gx','2031-03-05'),updated:2,done:[]};
const mo={plan:defaultRegionPlan('mo','2030-01-05'),updated:0,done:[]};

test('one list restores intentional trip choices and falls back when a saved route disappears',()=>{
  const all={yn,gx,mo};
  const {list,focused}=tripHub(one,all,now);
  assert.deepEqual(list.map(v=>v.key),['region/yn',city,'region/gx','region/mo']);
  assert.equal(focused?.key,'region/yn');
  for(const {key} of list)assert.equal(tripHub(one,all,now,{key,date:now}).focused?.key,key);
  assert.equal(tripHub(one,all,'2031-01-07',{key:city,date:now}).focused?.key,'region/yn');
  assert.equal(tripHub(one,{gx,mo},now,{key:'region/yn',date:now}).focused?.key,city);
  assert.equal(tripHub(one,all,'2031-01-30',{key:'region/gx',date:now}).focused?.key,'region/gx');
  assert.equal(tripHub({items:[],activeId:''},{},now).focused,undefined);
  assert.equal(tripHub(one,all,'2031-02-01',{key:'region/gx',date:now}).focused?.key,city);
});

test('a home map pin and the active cover point to the corresponding day, even after reordering',()=>{
  for(const id of regionalIds){
    const p=defaultRegionPlan(id,now,[3,1,0,2]);
    for(const [i,d] of regionalDays(p).entries()){
      const view=regionalFeature(p,'en',d.date);
      assert.equal(view.active,i);
      assert.deepEqual(view.stops.map(s=>s.index),p.order);
      assert.ok(p.order.includes(view.photoIndex));
      if(d.picks.length)assert.equal(view.photoIndex,d.picks[0]);
      assert.ok(view.stops.every(s=>s.title&&s.name&&s.point.every(Number.isFinite)));
    }
  }
});

test('all 34 regions keep four tappable labels in dense home maps without covering the controls',()=>{
  for(const lang of ['en','zh'] as const)for(const [w,h,scale] of [[320,221,1],[320,221,1.35],[390,295,1],[768,332,1.2],[900,490,1]] as const){
    const mobile=w<=768;
    const reserved=[{x:0,y:h-(mobile?14:55),w:240,h:65},{x:w-60,y:h-(mobile?60:108),w:68,h:150},
      ...(!mobile?[{x:0,y:0,w:355,h:52},{x:w-62,y:0,w:70,h:62}]:[])];
    for(const id of regionalIds){
      const p=defaultRegionPlan(id,now,[0,1,2,3]);
      const {stops}=regionalFeature(p,lang,now);
      const box=fit(routeBounds(stops.map(s=>s.point)),w,h);
      const pins=markerLayout(box,w,h,[],s=>s,reserved,scale,stops).filter(p=>p.rank);
      const desc=id+' '+lang+' '+w+' '+scale;
      assert.equal(pins.length,4,desc);
      const seen=[...reserved];
      for(const pin of pins){
        const r=pin.label;
        assert.ok(r,desc+' '+pin.name);
        assert.ok(r.x>=0&&r.y>=0&&r.x+r.w<=w&&r.y+r.h<=h,desc);
        assert.ok(!seen.some(b=>r.x<b.x+b.w&&r.x+r.w>b.x&&r.y<b.y+b.h&&r.y+r.h>b.y),desc);
        seen.push(r);
      }
    }
  }
});
