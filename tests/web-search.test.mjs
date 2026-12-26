import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {join,relative} from 'node:path';
import {writeHomeAssets} from '../deploy/home-assets.mjs';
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
const entry='/travel/_expo/static/js/web/index-abcdef123456.js';
const shell='<head><title>China Atlas</title><meta name="robots" content="noindex,nofollow">'+
  '<meta name="description" content="old"></head>'+read('deploy/startup.html')+
  '<script fetchpriority="high" id="atlas-shell" src="'+entry+'" defer></script>';
const media={wall:'/travel/assets/home/great-wall.webp',canal:'/travel/assets/home/canal.jpg',
  relief:'/travel/assets/home/terrain.jpg',credit:{focus:[42,47],captionEn:'Canal',captionZh:'运河'}};
const sample=publicGuides().filter(g=>g.path==='city/beijing');

test('only the production home is indexable, every root keeps ordinary English and Chinese guide links',()=>{
  for(const target of ['sites','staging']){
    const host=hostingFor(target,sites),base=new URL(host.web).pathname;
    const page=homePage(shell.replace('/travel/_expo/',base+'/_expo/'),host,undefined,media);
    assert.match(page,/name="robots" content="noindex,nofollow"/);
    assert.doesNotMatch(page,/rel="canonical"|property="og:/);
    assert.ok(page.includes('href="'+new URL(host.web).pathname+'/guides/"'));
    const early='<link rel="preload" as="image" fetchpriority="high" href="'+media.wall+'">'+
      '<link rel="preload" as="script" fetchpriority="high" href="'+entry.replace('/travel/',base+'/')+'">'+
      '<meta name="atlas-relief" content="'+media.relief+'">';
    assert.equal(page.split('</head>')[0],shell.split('</head>')[0].replace('</title>','</title>'+early));
  }
  const host=hostingFor('production',sites);
  assert.throws(()=>homePage(shell,host,'/other/cover.jpg',media));
  assert.throws(()=>homePage(shell.replace(entry,'/other/bundle.js'),host,'/travel/guides/photos/card.jpg',media),/entry script/);
  const html=homePage(shell,host,'/travel/guides/photos/card.jpg',media);
  const tab=html.match(/<button data-start="assistant">([\s\S]*?)<\/button>/)[1];
  assert.match(tab,/tab-translate.*>Translate<.*>翻译</);
  assert.match(tab,/tab-helper.*>Helper<.*>小助手</);
  assert.match(tab,/<svg [^>]*width="25" height="25"/);
  assert.equal(tab.match(/<path d="([^"]+)"/)[1],html.match(/data-start="translate">.*?<path d="([^"]+)"/)[1]);
  assert.match(html,/html\[data-helper=open\] #overview \.tab-translate\{display:none\}/);
  assert.match(html,/#overview \.tab-helper,.*display:none/);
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

test('all destinations share two early route cards, the projected map, bilingual search and private recovery',async t=>{
  const dir=mkdtempSync('home-test-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const root='/travel/',assets=await writeHomeAssets(dir,root);
  const bytes=path=>readFileSync(join(dir,path.slice(root.length)));
  const wall=bytes(assets.wall);
  assert.ok(wall.length<40000);
  assert.equal(wall.toString('ascii',0,4),'RIFF');
  assert.equal(wall.toString('ascii',8,16),'WEBPVP8L');
  assert.equal(wall.readUInt32LE(21)&0x3fff,399);
  assert.equal(wall.readUInt32LE(21)>>>14&0x3fff,207);
  for(const file of [assets.canal,assets.relief])assert.ok(bytes(file).length>2000&&bytes(file).length<50000);
  const pages=['sites','staging','production'].map(target=>homePage(shell,
    {...hostingFor(target,sites),web:productionWeb},'/travel/guides/photos/card.jpg',assets));
  for(const page of pages){
    assert.equal(page.split('</head>')[1],pages[0].split('</head>')[1]);
    const html=page.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
    assert.match(html,/<svg class="overview" viewBox="100 5 490 400"/);
    assert.ok(html.includes('<image href="'+assets.relief+'"'));
    assert.ok(html.includes('fetchpriority="high" href="'+assets.wall+'"'));
    assert.equal((html.match(/<article>/g)??[]).length,2);
    assert.equal((html.match(/<img data-home-cover/g)??[]).length,2);
    assert.match(html,/<img data-home-cover [^>]+great-wall\.[a-f0-9]+\.webp"[^>]+fetchpriority="high"/);
    assert.ok(html.includes(assets.canal));
    const preload='<link rel="preload" as="script" fetchpriority="high" href="'+entry+'">';
    assert.equal(html.split(preload).length,2);
    assert.ok(html.indexOf(assets.wall)<html.indexOf(preload) && html.indexOf(preload)<html.indexOf('</head>'));
    assert.ok(html.indexOf(preload)<html.indexOf('<meta name="robots"'));
    assert.match(html,/<img data-home-cover [^>]+suzhou-09\.[a-f0-9]+\.jpg"[^>]+fetchpriority="low"/);
    assert.ok(bytes(assets.canal).length<20000 && bytes(assets.relief).length<25000);
    for(const term of ['Explore China','探索中国','Search China','搜索中国','type="search"','Classic China','初见中国','8 days · 3 cities','8 天 · 3 座城市',
      'Gardens of Jiangnan','江南园林与水乡','id="boot-help"','id="boot-retry"','/guides/route/classic-china/',
      '/guides/route/jiangnan-gardens/','href="/travel/guides/"','href="/travel/guides/zh/"'])assert.ok(html.includes(term),term);
    assert.doesNotMatch(html,/assets\/guides\/|class="horizon"|backdrop-filter/);
  }
  assert.doesNotMatch(shell,/id="overview"|data-home-cover src=/);
  assert.match(shell,/id="boot-retry"/);
});
