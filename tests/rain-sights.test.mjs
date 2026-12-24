import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {cities} from '../src/catalog.ts';
import {signatures} from '../src/signatures.ts';
import {byId,loadGuides} from '../server/knowledge.mjs';
import {savedTool} from '../server/trip-tools.mjs';
import {schedule} from '../server/full-days.mjs';
import {saved} from './helper-replan-cases.mjs';
import {rainSight} from '../server/rain-sights.mjs';

test('each ranked sight has one rain decision with guide evidence, an explicit gap or a reviewer decision',async()=>{
  const rows=readFileSync(new URL('../docs/rain-sights.md',import.meta.url),'utf8').split('\n').filter(s=>s.startsWith('| ')).slice(2);
  const seen=new Set(),labels={covered:'covered',jacket:'fine with a rain jacket',avoid:'avoid in rain',view:'covered, but the view goes'};
  for(const row of rows){
    const [,city,sight,choice,quote,source]=row.split('|').map(c=>c.trim());
    const decision=source.match(/^`([\w-]+)`$/)?.[1];
    if(decision){
      const p=byId.get(decision),key=rainSight.get(decision);
      assert.ok(p&&!seen.has(decision)&&reviewed[key]?.includes(decision),source);
      assert.deepEqual([city,sight,choice],[cities[p.city].name,p.name,labels[key]]);
      assert.match(quote,/^reviewer's choice — .+\.$/);
      seen.add(decision);
      continue;
    }
    const [,file,id,field]=source.match(/^`src\/sightGuides\/([a-z]+)\.json` · `([\w-]+)`(?: · `(\w+)\[0\]`)?$/)??[];
    const p=byId.get(id);
    assert.ok(p&&!seen.has(id)&&!Object.values(reviewed).flat().includes(id),source);
    seen.add(id);
    assert.deepEqual([file,city,sight,choice],[p.city,cities[p.city].name,p.name,labels[rainSight.get(id)]]);
    const guide=(await loadGuides(file))[id];
    assert.ok(guide,id);
    if(quote==='not stated'){
      assert.equal(field,undefined);
      assert.equal(rainSight.get(id),'avoid',id);
    }else assert.ok(guide[field]?.[0].split(/(?<=[.!?]) /).includes(quote),source+' — '+quote);
  }
  assert.deepEqual(seen,new Set(Object.values(signatures).flat()));
  assert.deepEqual(seen,new Set(rainSight.keys()));
  assert.deepEqual(['army','palace','great-wall','li-river','yangtze-cableway'].map(id=>rainSight.get(id)),
    ['covered','jacket','avoid','jacket','jacket']);
});

const reviewed={
  jacket:'ls-potala lijiang-old-town gulangyu hs-tunxi ly-longmen xn-kumbum longjing tp-jiufen gy-huangguoshu victoria-harbour wh-ferry yangtze-cableway li-river grand-bazaar yj-market yc-market tp-shilin yc-tombs sys-marshal oct-loft py-bank'.split(' '),
  covered:'yellow-dragon-cave'.split(' '),
  view:'tower canton-tower tp-101'.split(' ')
};
test('the final reviewer classifications cover the 25 specified sights',()=>{
  const changes=Object.entries(reviewed).flatMap(([key,ids])=>ids.map(id=>[id,key]));
  assert.equal(new Set(changes.map(([id])=>id)).size,25);
  assert.deepEqual(changes.map(([id])=>[id,rainSight.get(id)]),changes);
});

test('rain retains saved towers with one cloud warning and never introduces a tower',async()=>{
  for(const [city,id,count] of [['shanghai','tower',4],['guangzhou','canton-tower',3],['taipei','tp-101',3]]){
    const t=saved(city,count,'2027-09-01');
    assert.ok(t.days.some(d=>d.stops.includes(id)));
    for(const lang of ['en','zh']){
      const p=await savedTool(t,'replan_trip',{rain:true},lang);
      assert.ok(p.trip.days.some(d=>d.stops.includes(id)));
      assert.equal(p.changes.filter(c=>(lang==='zh'?/云层/:/cloud/i).test(c)).length,1);
    }
  }
  for(const date of ['2027-05-12','2027-09-01']){
    const t=saved('shanghai',3,date);
    assert.ok(!t.days.some(d=>d.stops.includes('tower')));
    for(const args of [{rain:true},{rain:true,interests:['Modern city']}]){
      const p=await savedTool(t,'replan_trip',args);
      assert.ok(!(await schedule(p.trip,'en')).some(v=>v.items.some(r=>r.stop?.id==='tower')));
    }
  }
  const p=await savedTool(saved('lhasa',3,'2027-09-01'),'replan_trip',{rain:true});
  assert.ok(p.trip.days.some(d=>d.stops.includes('ls-potala')));
});
