import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildTrip,defaultPreferences} from '../src/planner';
import {saveTrip} from '../src/tripsStore';
import {defaultRegionPlan,regionalIds,regionalDays,regionalGuide} from '../src/regionPlan';
import {toChinese} from '../src/language';
import {nameLimit,renameTrip} from '../src/tripNames';
import {hubTitle,personalTitle,regionalFeature,tripHub} from '../src/tripHub';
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

test('unmarked trip names translate only exact generated names and their copy numbers',()=>{
  const item=one.items[0]!;
  const english=item.name,chinese=english.split(' → ').map(toChinese).join(' → ');
  const region=regionalGuide('yn').region;
  for(const kind of ['city','region'] as const){
    const en=kind==='city'?english:region.name,zh=kind==='city'?chinese:region.chinese;
    assert.notEqual(en,zh);
    const named=(name:string)=>kind==='city'?{kind,item:{...item,name}}:{kind,item:{...yn,name}};
    for(const base of [en,zh])for(const suffix of ['',' (2)',' (12)']){
      const old=named(base+suffix);
      assert.equal(personalTitle(old),undefined);
      assert.equal(hubTitle(old,false,toChinese),en+suffix);
      assert.equal(hubTitle(old,true,toChinese),zh+suffix);
    }
    for(const custom of ['Family (2)','春游',en+' with Sam',zh+' (1)','History','<b>Trip</b>']){
      assert.equal(personalTitle(named(custom)),custom);
      for(const lang of [true,false])assert.equal(hubTitle(named(custom),lang,toChinese),custom);
    }
    const renamed=renameTrip(named(en),'  '+zh+'  ').next;
    assert.equal(hubTitle(renamed,false,toChinese),zh,'explicit names remain literal');
    assert.equal(renamed.item.customName,true);
    assert.throws(()=>renameTrip(renamed,'  \n '));
    assert.throws(()=>renameTrip(renamed,'行'.repeat(nameLimit+1)));
    assert.equal(renameTrip(renamed,'山'.repeat(nameLimit)).next.item.name,'山'.repeat(nameLimit));
    assert.equal(renameTrip(renamed,'  Spring\ntrip  ').next.item.name,'Spring trip');
  }
});

test('saving an edited route updates generated names and keeps personal names',()=>{
  const item=one.items[0]!,trip=buildTrip({...defaultPreferences(3,['chengdu']),start:now});
  const saved=saveTrip(one,trip,item.id).items[0]!;
  assert.equal(saved.name,'Chengdu');
  assert.equal(hubTitle({kind:'city',item:saved},true,toChinese),'成都');
  for(const copy of [{...item,name:'Going west'}, {...item,customName:true}]){
    const edited=saveTrip({...one,items:[copy]},trip,item.id).items[0]!;
    assert.equal(edited.name,copy.name);
    assert.equal(hubTitle({kind:'city',item:edited},true,toChinese),copy.name);
  }
});

test('Chinese city chips shorten only an exact unmarked bilingual title without editing the saved trip',()=>{
  const trip=buildTrip({...defaultPreferences(),start:now,cities:['beijing'],arrival:'beijing',departure:'beijing',days:3});
  const name='Beijing · 北京';
  const item={...one.items[0]!,trip,name};
  const row={kind:'city' as const,item};
  assert.equal(hubTitle(row,true,toChinese),'北京');
  assert.equal(personalTitle(row,true),'北京');
  assert.equal(hubTitle(row,false,toChinese),name);
  assert.equal(item.name,name);
  for(const literal of [name,name+' 2026','Beijing · 家人']){
    const renamed=renameTrip(row,literal).next;
    assert.equal(hubTitle(renamed,true,toChinese),literal);
    assert.equal(personalTitle(renamed,true),literal);
  }
  assert.equal(hubTitle({kind:'city',item:{...item,name:'Beijing · 家人'}},true,toChinese),'Beijing · 家人');
});
