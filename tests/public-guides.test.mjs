import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';
import {cities, places} from '../src/catalog.ts';
import {browseCities, regions} from '../src/regions.ts';
import {resolveCity} from '../src/cityLookup.ts';
import {templates} from '../src/planner.ts';
import {routeId} from '../src/routeLookup.ts';
import {guideMedia, publicGuides} from '../deploy/guide-data.mjs';
import {guideHtml, sitemap, storeUrl, writeGuidePages} from '../deploy/guide-pages.mjs';

const web = 'https://example.org/atlas', play = 'https://play.google.com/store/apps/details?id=app.chinaatlas.travel';
const media = guideMedia(), guides = publicGuides(media);
const image = web + '/assets/a.jpg', card = '/atlas/guides/photos/a.jpg';
const read = file => readFileSync(file, 'utf8');

test('sitemap covers every Discover city, featured route and regional guide in both languages', t => {
  const names = new Set([...Object.keys(browseCities), ...regions.flatMap(r => r.cities)]);
  const citiesAndStops = new Set([...Object.keys(cities), ...[...names].map(name =>
    resolveCity(name).city?.id ?? name.toLowerCase())]);
  const paths = [...[...citiesAndStops].map(id=>'city/'+id), ...templates.map(v=>'route/'+routeId(v)),
    ...regions.map(r=>'journey/'+r.id)];
  assert.deepEqual(guides.map(g=>g.path).sort(), paths.sort());
  const xml = sitemap(guides,web);
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(urls.sort(), paths.flatMap(path=>['','zh/'].map(lang=>web+'/guides/'+path+'/'+lang)).sort());
  assert.equal(xml.match(/hreflang="zh-Hans"/g).length, paths.length*2);
  let largest = 0;
  for (const guide of guides) {
    assert.ok(existsSync(guide.file) && guide.file.startsWith(resolve('assets')),guide.path);
    const {credit} = guide;
    assert.ok(credit.license && credit.author.trim());
    for (const href of [credit.terms,credit.original]) assert.equal(new URL(href).protocol,'https:');
    assert.equal(guide.en.days.length,guide.zh.days.length);
    assert.ok(guide.en.days.length && guide.en.title !== guide.zh.title && guide.en.description !== guide.zh.description);
    for (const lang of ['en','zh']) {
      const data = guide[lang], html = guideHtml(guide,lang,web,image,card);
      largest = Math.max(largest, gzipSync(html).length);
      assert.match(html, /<meta name="referrer" content="no-referrer">/);
      assert.equal(html.match(/<h1>/g).length,1);
      assert.equal(html.match(/<dt>/g).length,3);
      assert.equal(html.match(/<li>/g).length,data.days.length);
      assert.ok(html.includes('property="og:image" content="'+image+'"'));
      assert.ok(html.includes('rel="canonical" href="'+web+'/guides/'+guide.path+'/'+(lang==='zh'?'zh/':'')+'"'));
      assert.ok(html.includes('href="/atlas/'+data.app+'/"'));
      assert.ok(html.includes(credit.license==='Public domain'&&lang==='zh'?'公有领域':credit.license));
      assert.doesNotMatch(html,/play\.google\.com|_expo|offline-register|<script src|<script type|localStorage|document\.cookie|\bfetch\(|backdrop-filter|noindex|undefined|[A-Z]:\\/);
      for (const value of [data.title,data.alt,data.description,...data.facts.flat(),...data.days.flat()]) {
        assert.ok(value.trim(),guide.path);
        if (lang==='zh') assert.doesNotMatch(value.replaceAll('APM',''),/[a-z]{3,}/i,guide.path);
      }
    }
  }
  t.diagnostic(guides.length*2+' pages, largest HTML gzip '+largest+' bytes, excluding images');
});

test('cover files match the app credit registries and missing credits stop generation', () => {
  const sources = new Map();
  const add = (file,credit) => {
    if (file && credit) sources.set(file,credit.original+'|'+credit.author);
  };
  for (const photo of media.photoCredits) add(media.cityPhotos[photo.city],photo);
  for (const place of places) add(media.sightPhoto(place),media.sightAttribution(place));
  for (const row of Object.values(media.images)) add(row.source,{original:row.url,author:row.artist});
  for (const {file,credit} of guides) assert.equal(sources.get(file),credit.original+'|'+credit.author);
  assert.throws(()=>publicGuides({...media,photoCredits:[]}),/credit/);
  assert.throws(()=>publicGuides({...media,photoCredits:media.photoCredits.map(c=>({...c,license:'unknown'}))}),/credit/);
  const unsafe = {...guides[0],en:{...guides[0].en,title:'x"><script>private</script>'}};
  assert.doesNotMatch(guideHtml(unsafe,'en',web,image,card),/<script>private/);
});

test('the page writer uses fingerprinted originals, separate small cards and no shell or offline entries',async t=>{
  const dir = mkdtempSync(resolve('guide-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const sample = ['city/beijing','city/qufu','route/classic-china','journey/gx'].map(path=>guides.find(g=>g.path===path));
  const photos = sample.map(g=>({path:'/atlas/assets/'+relative(process.cwd(),g.file).replaceAll('\\','/')
    .replace(/\.jpg$/,'.'+'f'.repeat(32)+'.jpg')}));
  const original = structuredClone(photos);
  await assert.rejects(writeGuidePages(dir,web,[],sample),/photograph/);
  await writeGuidePages(dir,web,photos,sample,'');
  assert.deepEqual(photos,original);
  assert.equal(read(join(dir,'sitemap.xml')),sitemap(sample,web));
  for(const [i,g] of sample.entries()){
    const html=read(join(dir,'guides',g.path,'index.html'));
    assert.ok(html.includes('https://example.org'+photos[i].path));
    assert.ok(read(join(dir,'guides',g.path,'zh/index.html')).includes('lang="zh-Hans"'));
    const path=html.match(/<img .*?src="\/atlas\/(guides\/photos\/[a-f0-9]+\.jpg)"/)[1];
    assert.equal(readFileSync(join(dir,path)).readUInt16BE(),0xffd8);
  }
  assert.ok(!existsSync(join(dir,'index.html')) && !existsSync(join(dir,'offline-worker.js')));
});

// Exercise the exact standalone script in the generated file with no app runtime.
function visit(search,hash='',store=play,path='city/beijing') {
  const html=guideHtml(guides.find(g=>g.path===path),'en',web,image,card,store);
  const elements={}, assignments=[];
  for(const id of ['language','action','shared']){
    const tag=html.match(new RegExp('<a id="'+id+'"[^>]+>'))[0];
    elements[id]={href:new URL(tag.match(/href="([^"]+)"/)[1],web).href,
      dataset:{play:tag.match(/data-play="1"/)?.[0],region:tag.match(/data-region="([^"]*)"/)?.[1]},
      addEventListener(name,fn){this[name]=()=>fn({preventDefault(){}})}};
  }
  const location={search,hash,assign:value=>assignments.push(value)};
  const window={addEventListener(name,fn){this[name]=fn}};
  runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1],{URL,URLSearchParams,location,window,
    document:{getElementById:id=>elements[id]}});
  return {...elements,assignments,location,window};
}

test('Play receives exactly one encoded campaign and never arbitrary parameters or fragments',()=>{
  for(const address of ['http://play.google.com/',play+'&referrer=x',play.replace('travel','other'),'javascript:alert(1)'])
    assert.throws(()=>storeUrl(address));
  for(const name of ['A','post-29','movie-12-A']){
    const {action,language,shared}=visit('?invite=secret&campaign='+name+'&email=private');
    const url=new URL(action.href);
    assert.equal(url.origin+url.pathname,'https://play.google.com/store/apps/details');
    assert.deepEqual([...url.searchParams.keys()],['id','referrer']);
    assert.equal(url.searchParams.get('id'),'app.chinaatlas.travel');
    assert.deepEqual(Object.fromEntries(new URLSearchParams(url.searchParams.get('referrer'))),
      {utm_source:'china-atlas',utm_medium:'social',utm_campaign:name});
    assert.equal(language.href,web+'/guides/city/beijing/zh/?campaign='+name);
    assert.ok(shared.hidden);
  }
  for(const query of ['','?campaign=','?campaign=a_b','?campaign=%E5%8C%97','?campaign=a%26x','?campaign=x%0A',
    '?campaign=one&campaign=two','?campaign=hi+there','?campaign=one.two'])
    assert.equal(visit(query).action.href,play);
  assert.equal(visit('?campaign=post-2','','').action.href,web+'/city/beijing/');
});

test('only an explicit same-origin navigation hands a shared fragment to the existing reader',()=>{
  for(const [path,hash,reader] of [['route/classic-china','#trip=PRIVATE','trips'],['journey/gx','#journey=1.gx.PRIVATE','journey/gx']]){
    for(const setting of ['',play]){
      const page=visit('?campaign=post&invite=PRIVATE',hash,setting,path);
      assert.equal(page.action.hidden,!setting);
      assert.equal(page.shared.hidden,false);
      assert.deepEqual(page.assignments,[]);
      for(const link of [page.action,page.shared,page.language]) assert.doesNotMatch(link.href,/PRIVATE/);
      page.language.click();page.shared.click();
      assert.deepEqual(page.assignments,[web+'/guides/'+path+'/zh/?campaign=post'+hash,web+'/'+reader+'/'+hash]);
      page.location.hash='';page.window.hashchange();
      assert.ok(page.shared.hidden&&!page.action.hidden);
    }
  }
  assert.ok(visit('','#journey=1.gx.private',play,'journey/js').shared.hidden);
  assert.ok(visit('','#trip='+'x'.repeat(9000)).shared.hidden);
});
