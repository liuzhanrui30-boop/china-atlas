import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {join, relative, resolve} from 'node:path';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {gzipSync} from 'node:zlib';
import {cities, places} from '../src/catalog.ts';
import {toChinese} from '../src/language.ts';
import {browseCities, regions} from '../src/regions.ts';
import {resolveCity} from '../src/cityLookup.ts';
import {templates} from '../src/planner.ts';
import {routeId} from '../src/routeLookup.ts';
import {scheduledCover} from '../src/routeGuide.ts';
import {galleryFor} from '../src/galleryModel.ts';
import {localOnly, originalFirst} from '../src/guideCovers.ts';
import {guideMedia, guidePlans, publicGuides} from '../deploy/guide-data.mjs';
import {guideIndex} from '../deploy/guide-directory.mjs';
import {guideHtml, sitemap, storeUrl, writeGuidePages} from '../deploy/guide-pages.mjs';

const web = 'https://example.org/atlas', play = 'https://play.google.com/store/apps/details?id=app.chinaatlas.travel';
const media = guideMedia(), guides = publicGuides(media);
const directory = guideIndex(guides), pages = [directory, ...guides];
const get = path => pages.find(g => g.path === path);
const photoSights = ['jiuzhaigou','huanglong','badaling','tiananmen-square'];
const href = (guide, lang) => '/atlas/guides/' + (guide.path ? guide.path + '/' : '') + (lang === 'zh' ? 'zh/' : '');
const image = web + '/assets/a.jpg', card = '/atlas/guides/photos/a.jpg';
const render = (guide, lang = 'en') => guideHtml(guide, lang, web, image, card);
const read = file => readFileSync(file, 'utf8');
const breadcrumb = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/;

test('sitemap covers both indexes and every Discover city, featured route and regional guide in both languages', () => {
  const names = new Set([...Object.keys(browseCities), ...regions.flatMap(r => r.cities)]);
  const citiesAndStops = new Set([...Object.keys(cities), ...[...names].map(name =>
    resolveCity(name).city?.id ?? name.toLowerCase())]);
  const paths = [...[...citiesAndStops].map(id=>'city/'+id), ...templates.map(v=>'route/'+routeId(v)),
    ...regions.map(r=>'journey/'+r.id), ...places.filter(p=>p.outing).map(p=>'place/'+p.id)];
  assert.deepEqual(guides.map(g=>g.path).sort(), paths.sort());
  const xml = sitemap(guides,web);
  const urls = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(urls.sort(), [web+'/guides/',web+'/guides/zh/',
    ...paths.flatMap(path=>['','zh/'].map(lang=>web+'/guides/'+path+'/'+lang))].sort());
  assert.equal(xml.match(/hreflang="zh-Hans"/g).length, (paths.length+1)*2);
  for (const guide of guides) {
    const {credit} = guide;
    const outing=places.find(p=>p.outing&&'place/'+p.id===guide.path);
    if (outing && !photoSights.includes(outing.id)) {
      assert.equal(guide.illustration,outing.id);
      assert.equal(credit,undefined);
      assert.equal(guide.file,undefined);
    } else {
      assert.ok(existsSync(guide.file) && guide.file.startsWith(resolve('assets')),guide.path);
      assert.ok(credit.license && credit.author.trim());
      for (const href of [credit.terms,credit.original]) assert.equal(new URL(href).protocol,'https:');
    }
    assert.equal(guide.en.days.length,guide.zh.days.length);
    assert.ok(guide.en.days.length && guide.en.title !== guide.zh.title && guide.en.description !== guide.zh.description);
    for (const lang of ['en','zh']) {
      const data = guide[lang], html = guideHtml(guide,lang,web,image,card);
      assert.match(html, /<meta name="referrer" content="no-referrer">/);
      assert.equal(html.match(/<h1>/g).length,1);
      assert.equal(html.match(/<dt>/g).length,3);
      assert.equal(html.match(/<li>/g).length,data.days.length);
      assert.ok(html.includes('property="og:image" content="'+image+'"'));
      assert.ok(html.includes('rel="canonical" href="'+web+'/guides/'+guide.path+'/'+(lang==='zh'?'zh/':'')+'"'));
      assert.ok(html.includes('href="/atlas/'+data.app+'/"'));
      if(outing){
        const tariff=lang==='zh'?toChinese(outing.ticketCny):outing.ticketCny;
        assert.deepEqual(data.facts[0],[lang==='zh'?'门票':'Admission',tariff]);
        assert.ok(html.includes(tariff),guide.path+' '+lang+' full admission');
        assert.ok(html.includes(outing.verified));
        assert.ok(html.includes('itemtype="https://schema.org/WebPage"'));
        assert.ok(html.includes('itemprop="image" content="'+image+'"'));
        for(const [j,[,day]] of data.days.entries()){
          const zh=lang==='zh';
          const edge=['mount-emei','chimelong-ocean-kingdom'].includes(outing.id);
          const required=edge&&j===0?(zh?['抵达','提取行李','晚餐']:['Arrive in','Collect luggage','Dinner']):
            edge&&j===data.days.length-1?(zh?['早餐','午餐','取回寄存行李','前往机场','机场值机']:['Breakfast','Lunch','Pick up stored bags','To the airport','Airport check-in']):
            zh?['早餐','午餐','晚餐']:['Breakfast','Lunch','Dinner'];
          for(const label of required)assert.ok(day.toLowerCase().includes(label.toLowerCase()),guide.path+' '+label);
          if(edge&&j===0)assert.doesNotMatch(day,/Breakfast|Check out|早餐|退房/);
          if(edge&&j===data.days.length-1)assert.doesNotMatch(day,/Dinner|Free evening|晚餐|晚上自由活动/);
        }
        if(photoSights.includes(outing.id)){
          assert.equal(guide.illustration,undefined);
          assert.equal(credit.sightId,outing.id);
          assert.equal(credit.license,'Unsplash');
          assert.ok(html.includes(credit.original)&&html.includes(credit.terms));
          assert.ok(html.includes(lang==='zh'?'摄影':'Photo by'));
          assert.ok(html.includes('alt="'+(lang==='zh'?credit.captionZh:credit.captionEn)+'"'));
        }else{
          assert.ok(html.includes(lang==='zh'?'旅行插画':'Travel illustration'));
          assert.doesNotMatch(html,/Photo by|摄影|unsplash\.com/);
        }
        assert.deepEqual(data.sources.map(s=>s.url),[outing.url,...(outing.outing.links??[]).map(s=>s.url)]);
        for(const s of data.sources)assert.ok(html.includes('href="'+s.url+'"'),s.url);
        assert.equal(data.days.length,outing.id==='chimelong-ocean-kingdom'?4:outing.outing.stay?3:1);
        assert.ok(data.days.some(([name])=>name===data.title));
        if(outing.id==='tiananmen-square'){
          assert.match(html,lang==='zh'?/同日游览故宫/:/Forbidden City on the same day/);
          assert.match(html,lang==='zh'?/提前 1 至 7 天.*中午/:/1–7 days ahead.*noon/);
          assert.match(html,lang==='zh'?/免约广场/:/Recheck this exception/);
        }
        if(outing.id==='ming-tombs')assert.match(html,lang==='zh'?/仅标出神路/:/pin marks the Sacred Way only/);
      }else assert.ok(html.includes(credit.license==='Public domain'&&lang==='zh'?'公有领域':credit.license));
      assert.doesNotMatch(html.replace(breadcrumb,''),/play\.google\.com|_expo|offline-register|<script src|<script type|localStorage|document\.cookie|\bfetch\(|backdrop-filter|noindex|undefined|[A-Z]:\\/);
      for (const value of [data.title,data.alt,data.description,...data.facts.flat(),...data.days.flat()]) {
        assert.ok(value.trim(),guide.path);
        if (lang==='zh') assert.doesNotMatch(value.replaceAll('APM',''),/[a-z]{3,}/i,guide.path);
      }
    }
  }
});

test('both guide languages, their covers, indexes and sitemaps are identical across build days', t => {
  const first = Date.parse('2026-12-21T12:00:00+08:00');
  t.mock.timers.enable({apis:['Date'], now:first});
  const expected = new Map();
  // Two full weeks including 25/26 December, then a different planning season.
  for (const now of [...Array.from({length:14}, (_,i)=>first+i*86400000), Date.parse('2027-03-10T12:00:00+08:00')]) {
    t.mock.timers.setTime(now);
    const current = publicGuides(media);
    const compare = (name, value) => {
      if (now === first) expected.set(name,value);
      else assert.equal(value,expected.get(name),name+' on '+new Date().toISOString());
    };
    for (const page of [guideIndex(current), ...current]) for (const lang of ['en','zh']) {
      const path = page.illustration ?? relative(process.cwd(),page.file).replaceAll('\\','/');
      const html = guideHtml(page,lang,web,web+'/assets/'+path,'/atlas/guides/photos/'+path);
      compare(href(page,lang),html);
    }
    for (const home of [false,true]) compare('sitemap '+home,sitemap(current,web,home));
  }
});

test('search and preview titles follow the displayed day count, with brief, unique descriptions', t => {
  const titles = new Set(), descriptions = new Set(), sizes = [];
  for (const page of pages) for (const lang of ['en','zh']) {
    const html = render(page,lang), {title,pageTitle,meta,days} = page[lang];
    const encode = value => value.replaceAll('&','&amp;').replaceAll('"','&quot;');
    assert.ok(pageTitle.length <= 60, pageTitle);
    assert.ok(html.includes('<h1>'+encode(title)+'</h1>'),title);
    if (lang==='zh'||!days) assert.ok(pageTitle.includes(title),pageTitle);
    else if (page.region) {
      const idea = {'journey/fj':'Xiamen and the Maritime Silk Road','journey/nm':'Temples and grasslands'}[page.path] ?? title;
      assert.equal(pageTitle,page.region.en+' '+days.length+'-day itinerary: '+idea);
    } else if (page.visits) {
      const names = new Intl.ListFormat('en-GB').format(page.visits.map(id=>get('city/'+id).en.title));
      const full = days.length+'-day China itinerary: '+names;
      assert.equal(pageTitle,full.length<=60?full:days.length+'-day '+title+' itinerary');
    } else assert.equal(pageTitle,title+' '+days.length+'-day itinerary and travel tips');
    assert.ok(meta.trim() && meta.length <= 155, meta);
    assert.ok(html.includes('<title>'+encode(pageTitle)+'</title>'));
    assert.ok(html.includes('<meta property="og:title" content="'+encode(pageTitle)+'">'));
    for (const tag of ['name="description"','property="og:description"'])
      assert.ok(html.includes('<meta '+tag+' content="'+encode(meta)+'">'));
    if (days) assert.match(pageTitle,new RegExp('\\b'+days.length+(lang==='zh'?' 日':'(?:-day| days?\\b)')));
    titles.add(pageTitle);
    descriptions.add(meta);
    sizes.push({path:href(page,lang),gzip:gzipSync(html).length,raw:Buffer.byteLength(html)});
  }
  assert.equal(titles.size,pages.length*2);
  assert.equal(descriptions.size,pages.length*2);
  assert.equal(get('city/beijing').en.pageTitle,'Beijing 3-day itinerary and travel tips');
  assert.equal(get('city/beijing').zh.pageTitle,'北京 3 日行程和旅行提示 · China Atlas');
  assert.equal(get('route/classic-china').en.pageTitle,'8-day China itinerary: Beijing, Xi’an and Shanghai');
  const largest = sizes.sort((a,b)=>b.gzip-a.gzip)[0];
  assert.ok(largest.gzip < 8192, largest.path);
  t.diagnostic(sizes.length+' HTML fixtures, largest gzip '+largest.gzip+' bytes ('+largest.raw+' raw) at '+largest.path+', excluding images');
});

test('both directories and every related guide are ordinary same-language links with a way back', () => {
  for (const lang of ['en','zh']) {
    const urls = new Set(pages.map(g=>href(g,lang)));
    const inbound = new Set();
    for (const page of pages) {
      const html = render(page,lang).replace(/<script[^>]*>[\s\S]*?<\/script>/g,'');
      const links = [...html.matchAll(/<a [^>]*data-guide[^>]*href="([^"]+)">/g)].map(m=>m[1]);
      assert.ok(html.includes('href="'+href(directory,lang)+'">China Atlas</a>'));
      assert.equal(links.shift(),href(directory,lang));
      assert.equal(new Set(links).size,links.length,page.path);
      if (page === directory) {
        assert.deepEqual(links.sort(),guides.map(g=>href(g,lang)).sort());
        for (const [,id] of html.matchAll(/href="#([^"]+)"/g)) assert.ok(html.includes('id="'+id+'"'));
      } else {
        inbound.add(href(directory,lang));
        assert.ok(links.length);
        const cityLinks = links.filter(url=>url.includes('/city/'));
        if (page.point) {
          assert.ok(cityLinks.length===2 || cityLinks.length===3,page.path);
          assert.ok(links.some(url=>url.includes('/journey/')),page.path);
        } else assert.ok(cityLinks.length,page.path);
      }
      for (const url of links) {
        assert.ok(urls.has(url) && url !== href(page,lang),url);
        inbound.add(url);
      }
    }
    assert.deepEqual(inbound,urls);
    function linked(a,b) {
      assert.ok(render(get(a),lang).includes('data-guide href="'+href(get(b),lang)+'"'),a+' to '+b);
    }
    function pair(a,b) { linked(a,b); linked(b,a); }
    for (const template of templates) for (const id of template.cities) pair('route/'+routeId(template),'city/'+id);
    for (const region of regions) for (const name of region.cities)
      pair('journey/'+region.id,'city/'+(resolveCity(name).city?.id ?? name.toLowerCase()));
    pair('route/peaks-and-rivers','city/yangshuo');
    pair('route/lijiang','city/dali');
    linked('city/beijing','city/tianjin');
    linked('city/beijing','city/chengde');
    assert.doesNotMatch(render(get('city/beijing'),lang),/guides\/city\/kashgar/);
    assert.deepEqual(get('journey/yn').visits,['kunming','dali','lijiang']);
    assert.ok(!get('journey/sd').visits.includes('qufu'));
  }
});

test('only the visible header and heading appear in structured breadcrumbs', () => {
  for (const page of pages) for (const lang of ['en','zh']) {
    const html = render(page,lang);
    assert.equal(html.match(/<script\b/g).length,page.path ? 2 : 1);
    if (!page.path) { assert.doesNotMatch(html,breadcrumb); continue; }
    assert.deepEqual(JSON.parse(html.match(breadcrumb)[1]),{
      '@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
        {'@type':'ListItem',position:1,name:'China Atlas',item:new URL(href(directory,lang),web).href},
        {'@type':'ListItem',position:2,name:page[lang].title,item:new URL(href(page,lang),web).href},
      ],
    });
  }
  const unsafe = {...guides[0],en:{...guides[0].en,title:'</script><script>private</script>'}};
  assert.doesNotMatch(render(unsafe),/<script>private/);
  assert.equal(JSON.parse(render(unsafe).match(breadcrumb)[1]).itemListElement[1].name,unsafe.en.title);
});

test('cover files match the app credit registries and missing credits stop generation', () => {
  const sources = new Map();
  const add = (file,credit) => {
    if (file && credit) sources.set(file,credit.original+'|'+credit.author);
  };
  for (const photo of media.photoCredits) add(media.cityPhotos[photo.city],photo);
  for (const id of Object.keys(cities)) for (const p of galleryFor(id)) add(resolve('assets/guides',p.id+'.jpg'),p);
  for (const place of places) add(media.sightPhoto(place),media.sightAttribution(place));
  for (const row of Object.values(media.images)) add(row.source,{original:row.url,author:row.artist});
  for (const {file,credit,path} of guides) {
    if(path.startsWith('place/')&&!photoSights.includes(path.slice(6)))assert.deepEqual([file,credit],[undefined,undefined]);
    else assert.equal(sources.get(file),credit.original+'|'+credit.author);
  }
  const gallery = new Map(media.gallery), first = gallery.get('city/beijing');
  for(const id of photoSights){
    const missing = new Map(gallery);
    missing.delete('place/'+id);
    assert.throws(()=>publicGuides({...media,gallery:missing}),/credit/);
  }
  gallery.delete('city/beijing');
  assert.throws(()=>publicGuides({...media,gallery}),/credit/);
  gallery.set('city/beijing',{...first,credit:{...first.credit,license:'unknown'}});
  assert.throws(()=>publicGuides({...media,gallery}),/credit/);
  assert.throws(()=>publicGuides({...media,sightAttribution:()=>undefined}),/credit/);
  const unsafe = {...guides[0],en:{...guides[0].en,title:'x"><script>private</script>'}};
  assert.doesNotMatch(guideHtml(unsafe,'en',web,image,card),/<script>private/);
});

test('covers match the reviewed city gallery, scheduled route and recommended journey header', () => {
  const plans = guidePlans();
  function reviewed(page,photo) {
    assert.equal(page.file,resolve('assets/guides',photo.id+'.jpg'));
    assert.equal(page.en.alt,photo.captionEn);
    assert.equal(page.zh.alt,photo.captionZh);
    for (const lang of ['en','zh']) {
      const html = render(page,lang);
      assert.ok(html.includes(photo.author.replaceAll('&','&amp;')));
      assert.ok(html.includes(photo.terms) && html.includes(photo.original.replaceAll('&','&amp;')));
      if (photo.creditEn) assert.ok(html.includes(lang==='zh'?' · 已裁剪':' · cropped'));
    }
  }
  for (const id of Object.keys(cities)) reviewed(get('city/'+id),galleryFor(id)[0]);
  reviewed(directory,galleryFor('beijing')[0]);
  for(const id of photoSights){
    const place=places.find(p=>p.id===id);
    reviewed(get('place/'+id),galleryFor(place.city,id)[0]);
  }
  assert.equal(get('city/beijing').credit.id,'beijing-52');
  assert.equal(get('city/qingdao').credit.id,'qingdao-91');
  for (const template of templates) {
    const page = get('route/'+routeId(template)), cover = scheduledCover(template,plans.route(template));
    const subject = media.routeSubject(template,cover);
    const gallery = !subject ? galleryFor(template.cities[0]) :
      originalFirst.has(subject.id) || localOnly.has(subject.id) ? [] : galleryFor(subject.city,subject.id);
    if (gallery.length) reviewed(page,gallery[0]);
    else assert.equal(page.file,media.routeCover(template,cover));
  }
  for (const {id} of regions) {
    const {order} = plans.region(id);
    const hero = id==='bj' && order.includes(2) ? 2 : order.includes(0) ? 0 : order[0];
    assert.equal(get('journey/'+id).file,media.images[id+hero].source);
  }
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
  for (const lang of ['en','zh']) {
    const html = read(join(dir,'guides',lang==='zh'?'zh':'','index.html'));
    for (const page of sample) assert.ok(html.includes('data-guide href="'+href(page,lang)+'"'));
    assert.ok(html.includes('href="/atlas/"'));
  }
  for(const [i,g] of sample.entries()){
    const html=read(join(dir,'guides',g.path,'index.html'));
    assert.ok(html.includes('https://example.org'+photos[i].path));
    assert.ok(read(join(dir,'guides',g.path,'zh/index.html')).includes('lang="zh-Hans"'));
    const path=html.match(/<img .*?src="\/atlas\/(guides\/photos\/[a-f0-9]+\.jpg)"/)[1];
    assert.equal(readFileSync(join(dir,path)).readUInt16BE(),0xffd8);
  }
  assert.ok(!existsSync(join(dir,'index.html')) && !existsSync(join(dir,'offline-worker.js')));
});

test('parks and separate stays have a local JPEG, matching bilingual guides and no borrowed photo',async t=>{
  const dir=mkdtempSync(resolve('guide-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const sample=[get('city/beijing'),...guides.filter(p=>p.path.startsWith('place/'))];
  assert.equal(sample.length,20);
  const originals=new Set(),previews=new Set();
  assert.equal(sample.filter(p=>p.illustration).length,15);
  const asset=page=>'assets/'+relative(process.cwd(),page.file).replaceAll('\\','/');
  const photos=sample.filter(p=>p.file).map(page=>({path:'/atlas/'+asset(page)}));
  await writeGuidePages(dir,web,photos,sample,'');
  for(const page of sample.slice(1))for(const lang of ['','zh']){
    const html=read(join(dir,'guides',page.path,lang,'index.html'));
    const original=html.match(/property="og:image" content="https:\/\/example.org\/atlas\/(assets\/.+?\.jpg)"/)[1];
    const preview=html.match(/<img .*?src="\/atlas\/(guides\/photos\/[a-f0-9]+\.jpg)"/)[1];
    const source=page.illustration?join(dir,original):page.file;
    for(const file of [source,join(dir,preview)])assert.equal(readFileSync(file).readUInt16BE(),0xffd8);
    if(page.illustration)assert.ok(original.startsWith('assets/illustrations/'+page.illustration+'.'));
    else{
      assert.equal(original,asset(page));
      const fallback=html.match(/data-fallback="\/atlas\/(assets\/illustrations\/.+?\.jpg)"/)[1];
      assert.ok(fallback.startsWith('assets/illustrations/'+page.credit.sightId+'.'));
      assert.equal(readFileSync(join(dir,fallback)).readUInt16BE(),0xffd8);
      assert.equal(html.match(/<img /g).length,1);
      assert.ok(!html.includes('src="/atlas/'+fallback+'"'));
      const label=html.match(/data-label="([^"]+)"/)[1];
      assert.ok(label.endsWith(lang?'旅行插画':'travel illustration'));
      for(const complete of [true,false]){
        let error;
        const cover={src:preview,complete,naturalWidth:0,dataset:{fallback,label},removeAttribute(name){assert.equal(name,'style')},
          addEventListener(event,fn,options){assert.equal(event,'error');assert.equal(options.once,true);error=fn}};
        runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1],{URLSearchParams,location:{search:''},
          document:{getElementById:id=>id==='sight-photo'?cover:undefined}});
        if(!complete){assert.equal(cover.src,preview);error()}
        assert.equal(cover.src,fallback);
        assert.equal(cover.alt,label);
      }
      assert.ok(html.includes('property="og:image:alt" content="'+page[lang||'en'].alt+'"'));
      assert.ok(html.includes('name="twitter:image" content="https://example.org/atlas/'+original+'"'));
    }
    assert.ok(html.includes('itemprop="image" content="https://example.org/atlas/'+original+'"'));
    originals.add(readFileSync(source).toString('base64'));
    previews.add(readFileSync(join(dir,preview)).toString('base64'));
    assert.ok(html.includes('href="/atlas/'+page.path+'/"'));
  }
  assert.equal(originals.size,19);
  assert.equal(previews.size,19);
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
  const related={href:web+'/guides/route/classic-china/'};
  const location={search,hash,assign:value=>assignments.push(value)};
  const window={addEventListener(name,fn){this[name]=fn}};
  runInNewContext(html.match(/<script>([\s\S]+)<\/script>/)[1],{URL,URLSearchParams,location,window,
    document:{getElementById:id=>elements[id],querySelectorAll:selector=>{
      assert.equal(selector,'a[data-guide]');return [related];
    }}});
  return {...elements,related,assignments,location,window};
}

test('Play receives exactly one encoded campaign and never arbitrary parameters or fragments',()=>{
  for(const address of ['http://play.google.com/',play+'&referrer=x',play.replace('travel','other'),'javascript:alert(1)'])
    assert.throws(()=>storeUrl(address));
  for(const name of ['A','post-29','movie-12-A']){
    const {action,language,shared,related}=visit('?invite=secret&campaign='+name+'&email=private');
    const url=new URL(action.href);
    assert.equal(url.origin+url.pathname,'https://play.google.com/store/apps/details');
    assert.deepEqual([...url.searchParams.keys()],['id','referrer']);
    assert.equal(url.searchParams.get('id'),'app.chinaatlas.travel');
    assert.deepEqual(Object.fromEntries(new URLSearchParams(url.searchParams.get('referrer'))),
      {utm_source:'china-atlas',utm_medium:'social',utm_campaign:name});
    assert.equal(language.href,web+'/guides/city/beijing/zh/?campaign='+name);
    assert.equal(related.href,web+'/guides/route/classic-china/?campaign='+name);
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
      for(const link of [page.action,page.shared,page.language,page.related]) assert.doesNotMatch(link.href,/PRIVATE/);
      page.language.click();page.shared.click();
      assert.deepEqual(page.assignments,[web+'/guides/'+path+'/zh/?campaign=post'+hash,web+'/'+reader+'/'+hash]);
      page.location.hash='';page.window.hashchange();
      assert.ok(page.shared.hidden&&!page.action.hidden);
    }
  }
  assert.ok(visit('','#journey=1.gx.private',play,'journey/js').shared.hidden);
  assert.ok(visit('','#trip='+'x'.repeat(9000)).shared.hidden);
});
