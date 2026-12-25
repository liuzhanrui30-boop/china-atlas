import assert from 'node:assert/strict';
import {test} from 'node:test';
import {existsSync,mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {buildCarry,moveHTML} from '../deploy/carry.mjs';
import {publicGuides} from '../deploy/guide-data.mjs';
import {hostingFor} from '../src/hosting.js';
import addresses from '../src/publicConfig.json' with {type:'json'};

test('the old home and every bilingual guide retain a direct destination and the consent-based move',async t=>{
  const host=hostingFor('production',{...addresses,production:{...addresses.production,web:'https://new.example.org/atlas'}});
  const base=mkdtempSync('carry-guides-'),output=join(base,'new'),legacy=join(base,'old'),previous=join(base,'archive');
  t.after(()=>rmSync(base,{recursive:true,force:true}));
  const write=(root,dir,name,text)=>{
    mkdirSync(join(root,dir),{recursive:true});
    writeFileSync(join(root,dir,name),text);
  };
  const read=(root,path)=>readFileSync(join(root,path),'utf8');
  const paths=['',...['guides',...publicGuides().map(g=>'guides/'+g.path)].flatMap(dir=>[dir+'/',dir+'/zh/'])];
  for(const path of [...paths,'privacy/zh/','trips/'])write(output,path,'index.html','app');
  write(previous,'_expo/static/js/web','old.js','original bytes');
  write(previous,'assets','old.jpg','old media');
  write(previous,'','index.html','obsolete');
  write(legacy,'_expo','kept.js','keep me');
  await buildCarry(output,host,{legacy,previous});
  for(const path of paths){
    const html=read(legacy,path+'index.html'),next=host.web+'/'+path;
    assert.ok(html.includes('rel="canonical" href="'+next+'"'),path);
    assert.ok(html.includes('<a href="'+next+'" rel="noreferrer">'),path);
    assert.ok(html.includes('src="'+new URL(host.oldWeb).pathname+'/move/atlas-move.js"'),path);
    assert.doesNotMatch(html,/http-equiv="refresh"|obsolete/i);
    assert.match(html,/noindex,follow/);
    assert.equal(read(output,path+'index.html'),'app');
  }
  assert.equal(read(legacy,'_expo/static/js/web/old.js'),'original bytes');
  assert.equal(read(legacy,'_expo/kept.js'),'keep me');
  assert.equal(read(legacy,'assets/old.jpg'),'old media');
  assert.ok(existsSync(join(legacy,'move/trips.js')));
  assert.match(read(legacy,'privacy/zh/index.html'),/url=https:\/\/new\.example\.org\/atlas\/privacy\/zh\//);
  assert.match(read(legacy,'offline-worker.js'),/unregister/);
  assert.doesNotMatch(read(output,'move/index.html'),/rel="canonical"/);
  for(const path of ['../private','guides/../account','guides/place/x','guides/city/beijing?key=x'])
    assert.throws(()=>moveHTML(host,true,path));
  const exporter=readFileSync('deploy/github-pages.mjs','utf8');
  assert.ok(exporter.indexOf('await writeGuidePages(')<exporter.indexOf('await buildCarry('));
});
