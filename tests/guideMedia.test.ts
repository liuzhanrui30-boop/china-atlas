import { createRequire } from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {regions} from '../src/regions';
import {regionIdeas} from '../src/regional';
import {visit,related,plans,amap} from '../src/visit';
import {places} from '../src/catalog';
import {regionPhotoKeys} from '../src/offlinePack';
import tags from '../server/mediaTags.json';
import {languages,quickPairs,quickTranslate} from '../src/quickTranslate';

test('all 34 regional plans have bilingual directions, admission guidance, published media tags and a photo',()=>{
 const files=readdirSync('assets/regions');
 const credits=readFileSync('src/regionPhotos.ts','utf8')+readFileSync('src/regionMedia.ts','utf8')+readFileSync('src/fieldPhotos.ts','utf8');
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
  assert.equal(pairs.length,18);
  for(const [a,b] of pairs){
    assert.equal(quickTranslate(lang,false,a),b);
    assert.equal(quickTranslate(lang,true,b),a);
  }
  assert.equal(quickTranslate(lang,false,'unknown text'),undefined);
 }
});

test('136 regional cards use 135 distinct credited photographs and the Hohhot museum illustration',()=>{
  const loader=createRequire(import.meta.url);
  const extensions=['.jpg','.png','.mp4'];
  const before=extensions.map(ext=>loader.extensions[ext]);
  try{
    for(const ext of extensions)loader.extensions[ext]=(m,f)=>{m.exports=f};
    const {images,illustrations,suitableMedia}=loader('../src/regionMedia') as typeof import('../src/regionMedia');
    assert.deepEqual(Object.keys(illustrations),['nm3']);
    const museum=illustrations.nm3!;
    assert.equal(museum.id,'hh-museum');
    assert.ok(tags['hh-museum'].endsWith(museum.address));
    assert.equal(suitableMedia(museum.id,'File:Inner Mongolia Museum.JPG'),false);
    assert.equal(suitableMedia('nm3','File:Inner_Mongolia_Museum.JPG'),false);
    assert.ok(suitableMedia(museum.id,'File:Inner Mongolia Museum exhibit.jpg'));
    const files=new Set<string>();
    for(const region of regions){
      regionIdeas(region).choices.forEach((_,i)=>{
        const key=region.id+i;
        const media=images[key];
        assert.equal(regionPhotoKeys(region.id).includes(key),key!=='nm3');
        if(key==='nm3'){
          assert.equal(media,undefined);
          assert.equal(related[key],museum.id);
          return;
        }
        assert.ok(media?.source&&media.artist&&media.license&&media.terms&&media.url,key);
        assert.match(media.url,/^https:\/\//);
        assert.match(media.terms,/^https:\/\//);
        const file=String(media.source);
        assert.ok(readFileSync(file).byteLength>2500);
        files.add(file);
      });
    }
    assert.equal(files.size,135);
  }finally{
    extensions.forEach((ext,i)=>{
      if(before[i])loader.extensions[ext]=before[i]!;
      else delete loader.extensions[ext];
    });
  }
});
