import {test} from 'node:test';
import assert from 'node:assert/strict';
import {regions} from '../src/regions';
import {regionIdeas,regionHit} from '../src/regional';
for(const region of regions)test('Regional guide '+region.name,()=>{
 const guide=regionIdeas(region);
 assert.ok(guide.advice.length>25 && guide.zh.length>5);
 assert.equal(new Set(guide.choices.map(p=>p.chinese)).size,4);
 for(const item of guide.choices){
   assert.match(item.chinese,/[\u3400-\u9fff]/);
   assert.ok(regionHit(region,item.chinese));
   assert.ok(regionHit(region,item.name));
 }
});
