import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {homePage,homeTitle,robots} from '../deploy/search.mjs';
import {writeGuidePages} from '../deploy/guide-pages.mjs';
import {publicGuides} from '../deploy/guide-data.mjs';
import {prepareAssets} from '../deploy/cloudflare-assets.mjs';
import {buildHelp} from '../deploy/store-pages.mjs';
import {hostingFor} from '../src/hosting.js';
import addresses from '../src/publicConfig.json' with {type:'json'};

const read=file=>readFileSync(file,'utf8');
const sites={...addresses,
  staging:{web:'https://preview.example.org/rehearsal',cloud:'https://preview.example.org',allowedOrigins:[]},
  production:{web:'https://visit.example.org/travel',cloud:'https://api.example.org',allowedOrigins:[]}};
const productionWeb=sites.production.web;
const shell='<head><title>China Atlas</title><meta name="robots" content="noindex,nofollow">'+
  '<meta name="description" content="old"></head>'+read('deploy/startup.html');
const sample=publicGuides().filter(g=>g.path==='city/beijing');

test('only a production home replaces the private shell, including ordinary English and Chinese guide links',()=>{
  for(const target of ['sites','staging'])assert.equal(homePage(shell,hostingFor(target,sites)),shell);
  const host=hostingFor('production',sites);
  assert.throws(()=>homePage(shell,host,'/other/cover.jpg'));
  const html=homePage(shell,host,'/travel/guides/photos/card.jpg');
  assert.equal(homeTitle,'China Atlas: plan your China trip, map and itineraries');
  assert.ok(homeTitle.length<=60);
  assert.equal(html.match(/<title>([^<]+)<\/title>/)[1],homeTitle);
  assert.equal(html.match(/name="robots"/g).length,1);
  assert.match(html,/name="robots" content="index,follow"/);
  assert.doesNotMatch(html,/noindex/);
  assert.ok(html.includes('rel="canonical" href="'+host.web+'/"'));
  assert.equal(html.match(/name="description"/g).length,1);
  const description=html.match(/name="description" content="([^"]+)"/)[1];
  assert.ok(description.length>50&&description.length<=155);
  for(const [name,value] of Object.entries({title:homeTitle,description,url:host.web+'/',image:host.web+'/guides/photos/card.jpg'}))
    assert.ok(html.includes('property="og:'+name+'" content="'+value+'"'));
  const plain=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
  for(const lang of ['','zh/'])assert.ok(plain.includes('href="/travel/guides/'+lang+'"'));
  assert.deepEqual(html.match(/<script[\s\S]*?<\/script>/g),shell.match(/<script[\s\S]*?<\/script>/g));
  assert.match(shell,/noindex,nofollow/);
});

for(const target of ['staging','production'])test(target+' publishes production-only discovery files and readable robots directives',async t=>{
  const host=hostingFor(target,sites),base=new URL(host.web).pathname;
  const dir=mkdtempSync('search-test-'),output=join(dir,'pages'),assets=join(dir,'assets');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  mkdirSync(output);
  const photos=sample.map(g=>({path:base+'/assets/'+relative(process.cwd(),g.file).replaceAll('\\','/')
    .replace(/\.jpg$/,'.'+'f'.repeat(32)+'.jpg')}));
  const cover=await writeGuidePages(output,host.web,photos,sample,'',{target,productionWeb});
  assert.ok(readFileSync(join(output,cover.slice(base.length))).length>0);
  for(const path of ['guides','guides/zh','guides/city/beijing','guides/city/beijing/zh']){
    const html=read(join(output,path,'index.html'));
    assert.equal(html.includes('name="robots" content="noindex,follow"'),target==='staging');
    assert.ok(html.includes('rel="canonical" href="'+host.web+'/'+path+'/"'));
  }
  buildHelp(output,host);
  for(const page of ['support','privacy','delete-account'])for(const lang of ['','zh'])
    assert.match(read(join(output,page,lang,'index.html')),/name="robots" content="noindex,follow"/);
  const xml=read(join(output,'sitemap.xml'));
  assert.deepEqual([...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]),
    ['/','/guides/','/guides/zh/','/guides/city/beijing/','/guides/city/beijing/zh/'].map(p=>productionWeb+p));
  assert.doesNotMatch(xml,/preview\.example|github\.io/);
  writeFileSync(join(output,'robots.txt'),robots(productionWeb));
  prepareAssets(output,assets,base,host);
  assert.equal(read(join(assets,'robots.txt')),'User-agent: *\nAllow: /\nSitemap: '+productionWeb+'/sitemap.xml\n');
  assert.equal(read(join(assets,base,'sitemap.xml')),xml);
  const headers=read(join(assets,'_headers'));
  assert.ok(headers.includes('\n'+(target==='staging'?'':host.cloud)+'/*\n  X-Robots-Tag: noindex, follow'));
});
