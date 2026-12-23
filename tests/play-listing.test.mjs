import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {entrySources} from '../src/entryCheck.ts';

test('both listing drafts fit Play limits and cite the same official pages as the entry tool',()=>{
  const doc=readFileSync('docs/google-play.md','utf8');
  const fields=doc.split(/\*\*[^*]+\*\*\n\n/g).slice(1).map(part=>part.split('\n## ')[0].trim());
  assert.equal(fields.length,6);
  for(const offset of [0,3]){
    for(const [i,limit] of [30,80,4000].entries()){
      const length=[...fields[offset+i]].length;
      assert.ok(length>0&&length<=limit,'Field '+(offset+i)+' has '+length+' characters');
    }
    const full=fields[offset+2];
    for(const link of [entrySources.exemption,entrySources.transit])assert.ok(full.includes(link));
    assert.ok(full.includes(offset?'China Atlas 不是政府应用':'China Atlas is not a government app'));
    for(const feature of offset?['停留时长','出租车司机','常用语','火车站','过敏原']:['start time','taxi driver','phrases','railway station','allergy'])
      assert.ok(full.includes(feature),feature);
  }
});
