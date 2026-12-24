import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {cities} from '../src/catalog.ts';
import {signatures} from '../src/signatures.ts';
import {byId,loadGuides} from '../server/knowledge.mjs';
import {rainSight} from '../server/rain-sights.mjs';

test('each ranked sight has one rain decision with a verbatim guide sentence or an explicit gap',async()=>{
  const rows=readFileSync(new URL('../docs/rain-sights.md',import.meta.url),'utf8').split('\n').filter(s=>s.startsWith('| ')).slice(2);
  const seen=new Set(),labels={covered:'covered',jacket:'fine with a rain jacket',avoid:'avoid in rain'};
  for(const row of rows){
    const [,city,sight,choice,quote,source]=row.split('|').map(c=>c.trim());
    const [,file,id,field]=source.match(/^`src\/sightGuides\/([a-z]+)\.json` · `([\w-]+)`(?: · `(\w+)\[0\]`)?$/)??[];
    const p=byId.get(id);
    assert.ok(p&&!seen.has(id),source);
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
    ['covered','jacket','avoid','avoid','avoid']);
});
