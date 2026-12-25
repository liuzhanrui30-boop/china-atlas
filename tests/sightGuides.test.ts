import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {z} from 'zod';
import {attractionPoints} from './attractionPoints';
import {places} from '../src/catalog';
import {loadSightGuides} from '../src/sightGuides';
import {regionalGuide} from '../src/regionPlan';
import {toChinese} from '../src/language';

const pair=z.tuple([z.string().trim().regex(/[a-z]/i),z.string().trim().regex(/[\u3400-\u9fff]/)]);
const record=z.strictObject({
  id:z.string().regex(/^[a-z0-9-]+$/),wgs84:z.tuple([z.number().min(100).max(125),z.number().min(25).max(43)]),
  why:pair,entry:pair,steps:z.array(z.strictObject({name:pair,minutes:z.int().positive()})).min(3).max(6),
  photo:pair,avoid:pair,children:pair,access:pair,again:z.array(z.strictObject({focus:z.int().nonnegative(),why:pair,avoid:pair})).optional(),passport:z.boolean().optional(),ahead:z.int().positive().optional(),
});

test('every Beijing, Xi’an and Shanghai city and regional sight has one bilingual walking guide',async()=>{
  const prose=new Set<string>();
  for(const [city,region] of [['beijing','bj'],['xian','sn'],['shanghai','sh']] as const){
    const unplotted=record.omit({wgs84:true});
    const rows=z.array(z.unknown()).parse(JSON.parse(readFileSync('src/sightGuides/'+city+'.json','utf8'))).map(raw=>{
      const {id}=z.object({id:z.string()}).parse(raw);
      return places.some(p=>p.id===id&&p.outing)&&!attractionPoints[id]?unplotted.parse(raw):record.parse(raw);
    });
    const loaded=await loadSightGuides(city);
    const cityPlaces=places.filter(p=>p.city===city);
    const ids=cityPlaces.map(p=>p.id);
    const regional=regionalGuide(region).stops;
    for(const s of regional){
      const key=s.partner?.id??(s.key==='sn3'?'small-pagoda':s.key);
      if(!ids.includes(key))ids.push(key);
      assert.deepEqual(loaded[key]?.wgs84,[s.location.lon,s.location.lat]);
    }
    assert.deepEqual(rows.map(r=>r.id).sort(),ids.sort());
    assert.deepEqual(Object.keys(loaded).sort(),ids);
    for(const row of rows){
      assert.deepEqual(loaded[row.id],row);
      for(const sentence of [...row.why,...row.photo,...row.avoid]){
        assert.ok(!prose.has(sentence),sentence);prose.add(sentence);
      }
      for(const a of row.again??[]){
        assert.ok(row.steps[a.focus]);
        for(const text of [...a.why,...a.avoid]){
          assert.ok(!prose.has(text),text);prose.add(text);
        }
      }
      const p=cityPlaces.find(p=>p.id===row.id);
      if(p){
        assert.match(toChinese(p.name),/[\u3400-\u9fff]/);
        assert.ok(p.address&&p.hours&&p.ticketCny&&p.bookingTip,p.id);
        assert.equal(row.steps.reduce((n,s)=>n+s.minutes,0),p.minutes,p.id);
      }
      if(row.id==='tiananmen-square')assert.equal(row.ahead,7);
      else if(row.ahead)assert.equal(row.id,'shaanxi-museum');
    }
  }
  assert.equal(Object.keys(await loadSightGuides('chengdu')).length,11);
  assert.equal(Object.keys(await loadSightGuides('shenzhen')).length,6);
  assert.equal(Object.keys(await loadSightGuides('urumqi')).length,6);
});
