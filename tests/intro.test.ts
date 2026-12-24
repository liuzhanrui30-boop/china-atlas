import assert from 'node:assert/strict';
import {test} from 'node:test';
import {introPreview} from '../src/intro';
import {cityIds} from '../src/catalog';
import {hasReading,loadCityReading} from '../src/cityReading';

test('a city preview keeps both sentences and any closing punctuation intact',()=>{
  for(const [short,rest] of [
    ['A walk of 1.5 km. Where is St. Paul’s?',' Turn left.'],
    ['“Cross here.” Look back.',' The road bends.'],
    ['走到水边。“船来了。”','从这里过江。'],
    ['几点去？太阳落山前。','带件外套。'],
    ['Just one line.',''],
  ] as const)assert.equal(introPreview(short+rest),short);
});

test('all published city introductions have a two-sentence preview and more to read',async()=>{
  for(const id of cityIds.filter(hasReading)){
    const guide=(await loadCityReading(id))!;
    for(const full of guide.intro){
      const preview=introPreview(full);
      assert.ok(full.startsWith(preview)&&full.length>preview.length,id);
      assert.equal(preview.match(/[.。！？?](?=\s|$|[\p{Script=Han}])/gu)?.length,2,id);
    }
  }
});
