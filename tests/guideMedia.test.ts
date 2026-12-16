import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {regions} from '../src/regions';
import {regionIdeas} from '../src/regional';
import {visit,related,plans,amap} from '../src/visit';
import {places} from '../src/catalog';
import tags from '../server/mediaTags.json';
import {languages,quickPairs,quickTranslate} from '../src/quickTranslate';

test('all 34 regional plans have bilingual directions, admission guidance, published media tags and a photo',()=>{
 const files=readdirSync('assets/regions');
 const credits=readFileSync('src/regionMedia.ts','utf8');
 for(const file of files)assert.ok(credits.includes('/'+file+"'"));
 for(const p of places)assert.ok(Object.hasOwn(tags,p.id));
 for(const region of regions){
   assert.ok(files.some(f=>f.startsWith(region.id)&&/\.(jpg|png)$/.test(f)));
   regionIdeas(region).choices.forEach((item,i)=>{
     const g=visit(region.id,i,item.chinese);
     assert.ok(g.en&&g.zh&&plans[g.type]&&g.pin);
     assert.equal(new URL(amap(g.pin)).searchParams.get('keyword'),g.pin);
     assert.ok(Object.hasOwn(tags,related[g.key]??g.key));
     if(related[g.key])assert.ok(g.partner);
   });
 }
});
test('quick translations work in both directions for every language',()=>{
 assert.equal(Object.keys(languages).length,16);
 for(const lang of Object.keys(languages)){
  const pairs=quickPairs(lang,false);
  assert.equal(pairs.length,6);
  for(const [a,b] of pairs){
    assert.equal(quickTranslate(lang,false,a),b);
    assert.equal(quickTranslate(lang,true,b),a);
  }
  assert.equal(quickTranslate(lang,false,'unknown text'),undefined);
 }
});
