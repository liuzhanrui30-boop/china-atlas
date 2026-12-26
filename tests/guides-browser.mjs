import transport from '../src/outingLinks.json' with {type:'json'};
import {browserClock} from './browser-clock.mjs';
// Operator only. Intercept the real Pages origin and serve the local export.
// Optional --before=<directory> compares the previous export's first script.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, readdirSync, statSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {hostingFor} from '../src/hosting.js';
import {templates} from '../src/homeRoutes.ts';
import settings from '../deploy/play-links.json' with {type:'json'};
import ids from '../src/routeIds.json' with {type:'json'};
import attractions from '../src/attractions.json' with {type:'json'};
import gallery from '../src/guidePhotos.json' with {type:'json'};

const wall=browserClock();
const routeDays=new Map(templates.map(t=>[ids[t.cover],t.days]));
const output=resolve('dist/github-pages');
const appHome=readFileSync(resolve(output,'index.html'),'utf8');
const config=hostingFor(appHome.match(/name="atlas-host" content="(sites|staging|production)"/)[1]);
const web=config.web,root=new URL(web+'/');
const files=new Set(readdirSync(output,{recursive:true}).map(name=>name.replaceAll('\\','/')));
function local(url) {
  const {origin,pathname}=new URL(url);
  assert.equal(origin,root.origin);
  assert.ok(pathname.startsWith(root.pathname),pathname);
  const file=decodeURIComponent(pathname.slice(root.pathname.length))+(pathname.endsWith('/')?'index.html':'');
  assert.ok(files.has(file),'Missing file or case mismatch: '+file);
  return resolve(output,file);
}
function firstBytes(folder) {
  const html=readFileSync(resolve(folder,'index.html'),'utf8');
  const src=html.match(/id="atlas-shell" src="([^"]+)"/)?.[1];
  assert.ok(src?.startsWith(root.pathname+'_expo/'));
  return gzipSync(readFileSync(resolve(folder,src.slice(root.pathname.length)))).length;
}
const bytes=firstBytes(output), previous=process.argv.find(arg=>arg.startsWith('--before='))?.slice(9);
assert.ok(bytes <= firstScriptLimit,bytes+' bytes gzip');
if(previous)assert.ok(bytes<=firstBytes(previous),'First script grew since the previous export');
console.log('First script gzip bytes',bytes,previous?'compared with '+firstBytes(previous):'previous export not supplied');
const worker=readFileSync(local(web+'/offline-worker.js'),'utf8');
const index=JSON.parse(worker.match(/^const atlas = (.+);\n/)[1]);
assert.ok(!index.core.some(path=>path.startsWith(root.pathname+'guides/')||path.endsWith('/sitemap.xml')));
const listed=[...readFileSync(local(web+'/sitemap.xml'),'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
const hosted=config.target!=='sites',published=hosted?hostingFor('production').web:web;
assert.equal(listed.filter(url=>url===published+'/').length,hosted?1:0);
assert.ok(listed.every(url=>url===published+'/'||url.startsWith(published+'/guides/')));
const urls=listed.filter(url=>url!==published+'/').map(url=>web+url.slice(published.length));
if(config.target==='production'){
  assert.ok(appHome.includes('<meta name="robots" content="index,follow">'));
  assert.ok(appHome.includes('<link rel="canonical" href="'+web+'/">'));
  local(appHome.match(/property="og:image" content="([^"]+)"/)[1]);
}else assert.match(appHome,/name="robots" content="noindex,/);
if(hosted)assert.equal(readFileSync(local(web+'/robots.txt'),'utf8'),'User-agent: *\nAllow: /\nSitemap: '+published+'/sitemap.xml\n');
const directories=[web+'/guides/',web+'/guides/zh/'];
assert.equal(new Set(urls).size,urls.length);
assert.ok(urls.length>=2*(52+Object.keys(ids).length+34+1));
for(const p of attractions)for(const lang of ['','zh/'])assert.ok(urls.includes(web+'/guides/place/'+p.id+'/'+lang));
for (const dir of directories) assert.ok(urls.includes(dir));
for(const id of Object.values(ids))assert.ok(urls.includes(web+'/guides/route/'+id+'/'));
const sizes=urls.map(url=>{
  const html=readFileSync(local(url));
  assert.equal(html.toString().includes('name="robots" content="noindex,follow"'),config.target==='staging',url);
  const src=html.toString().match(/<img [^>]*src="([^"]+)"/)?.[1];
  assert.ok(src?.startsWith(root.pathname+'guides/photos/'),url);
  const jpeg=statSync(local(new URL(src,url))).size, gzip=gzipSync(html).length;
  return {url,raw:html.length,gzip,jpeg,htmlGzipPlusJpeg:gzip+jpeg};
});
const largest=sizes.sort((a,b)=>b.gzip-a.gzip)[0];
console.log('Largest guide HTML by gzip',largest);
console.log('Largest guide by gzip HTML plus JPEG',sizes.sort((a,b)=>b.htmlGzipPlusJpeg-a.htmlGzipPlusJpeg)[0]);
assert.ok(largest.gzip<8192,largest.url);
for(const path of ['city/beijing/','route/classic-china/','journey/gx/','trips/','404.html']){
  const app=readFileSync(local(web+'/'+path),'utf8');
  assert.match(app,/id="atlas-shell"/);
  assert.match(app,/name="robots" content="noindex,/);
  assert.doesNotMatch(app,/rel="canonical"|property="og:url"/);
}

const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try {
  const errors=[], requests=[];
  async function mobile(width,javaScriptEnabled=true) {
    const page=await wall.page(browser,{viewport:{width,height:812},isMobile:true,hasTouch:true,
      serviceWorkers:'block',javaScriptEnabled,reducedMotion:'reduce'});
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',route=>{
      const request=route.request(), url=request.url();
      requests.push(url);
      try {
        assert.equal(request.method(),'GET');
        assert.equal(request.headers().referer,undefined);
        assert.ok(!url.includes('/_expo/')&&!url.includes('offline-register')&&!url.includes('PRIVATE'),url);
        return route.fulfill({path:local(url)});
      } catch (e) { errors.push(e.message); return route.abort(); }
    });
    return page;
  }
  const page=await mobile(320);
  const graph=new Map(), titles=new Set(), descriptions=new Set();
  for (const url of urls) {
    const zh=url.endsWith('/zh/');
    const directory=directories[Number(zh)], isIndex=url===directory;
    await page.goto(url+'?campaign=route-42&ignore=x');
    if(isIndex){
      for(const colorScheme of ['dark','light']){
        await page.emulateMedia({colorScheme});
        const ratio=await page.locator('#action').evaluate(el=>{
          const style=getComputedStyle(el);
          const light=rgb=>{
            const [r,g,b]=rgb.match(/\d+/g).slice(0,3).map(Number).map(c=>c/255)
              .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
            return .2126*r+.7152*g+.0722*b;
          };
          return (light(style.color)+.05)/(light(style.backgroundColor)+.05);
        });
        assert.ok(ratio>=4.5,colorScheme+' guide action '+ratio);
      }
    }
    const result=await page.evaluate(()=>{
      const attr=(selector,name='content')=>document.querySelector(selector)?.getAttribute(name);
      const shown=[...document.links].filter(a=>!a.hidden);
      return {
        lang:document.documentElement.lang, canonical:attr('[rel=canonical]','href'),
        title:document.title, description:attr('meta[name=description]'), heading:document.querySelector('h1')?.textContent,
        image:attr('[property="og:image"]'), alt:attr('[property="og:image:alt"]'), social:attr('[property="og:url"]'),
        preview:attr('[property="og:title"]'), twitter:attr('meta[name="twitter:image"]'),
        previewDescription:attr('[property="og:description"]'), hero:document.querySelector('main img')?.src,
        imageAlt:document.querySelector('main img')?.alt, credits:document.querySelector('footer')?.innerText,
        footer:[...document.querySelectorAll('footer a')].map(a=>a.href),
        illustration:attr('meta[itemprop="image"]'),schema:[...document.querySelectorAll('script[type="application/ld+json"]')].map(el=>JSON.parse(el.textContent)),
        brand:document.querySelector('header a[data-guide]')?.textContent,
        groups:[...document.querySelectorAll('nav a')].map(a=>document.getElementById(a.hash.slice(1))?.textContent===a.textContent),
        loaded:[...document.images].every(img=>img.naturalWidth>0&&img.alt),
        facts:document.querySelectorAll('dl dd').length,days:document.querySelectorAll('ol li').length,
        overflow:document.documentElement.scrollWidth>innerWidth+1,
        links:shown.map(a=>({url:a.href,name:a.textContent.trim(),w:a.offsetWidth,h:a.offsetHeight,id:a.id,
          guide:a.hasAttribute('data-guide'),home:a.classList.contains('brand')})),
        primary:shown.filter(a=>a.classList.contains('primary')).length,
        alternates:[...document.querySelectorAll('link[hreflang]')].map(a=>a.href),
      };
    });
    assert.equal(result.lang,zh?'zh-Hans':'en');
    if(url.includes('/guides/city/beijing/')){
      assert.equal(await page.locator('ol li:nth-child(2) div span').textContent(),zh?'慕田峪长城':'Mutianyu Great Wall');
      assert.equal(await page.locator('ol li:last-child div span').textContent(),zh?'故宫 · 离开':'Forbidden City · Departure');
    }
    assert.ok(result.description&&result.heading);
    if(zh||isIndex)assert.ok(result.title.includes(result.heading));
    else if(url.includes('/city/')||url.includes('/place/'))assert.equal(result.title,result.heading+' '+result.days+'-day itinerary and travel tips');
    else if(url.includes('/journey/')){
      const idea=url.endsWith('/fj/')?'Xiamen and the Maritime Silk Road':url.endsWith('/nm/')?'Temples and grasslands':result.heading;
      assert.ok(result.title.endsWith(' '+result.days+'-day itinerary: '+idea),url);
    }else{
      const cities=result.links.filter(a=>a.guide&&a.url.includes('/city/')).map(a=>a.name);
      assert.ok(cities.length,url);
      const full=result.days+'-day China itinerary: '+new Intl.ListFormat('en-GB').format(cities);
      assert.equal(result.title,full.length<=60?full:result.days+'-day '+result.heading+' itinerary');
    }
    assert.ok(result.title.length<=60 && result.description.length<=155,url);
    titles.add(result.title);
    descriptions.add(result.description);
    assert.equal(result.canonical,url);assert.equal(result.social,url);assert.equal(result.preview,result.title);
    assert.equal(result.previewDescription,result.description);
    assert.ok(result.image.startsWith(web+'/assets/')&&result.alt&&result.loaded,url);
    assert.equal(result.twitter,result.image);
    local(result.image);
    assert.equal(result.imageAlt,result.alt);
    const card=createHash('sha256').update(new URL(result.image).pathname).digest('hex').slice(0,20);
    assert.equal(result.hero,web+'/guides/photos/'+card+'.jpg');
    const route=url.match(/\/guides\/route\/([^/]+)\//)?.[1];
    if(route)assert.equal(result.days,routeDays.get(route),url);
    const city=isIndex?'beijing':url.match(/\/guides\/city\/([^/]+)\//)?.[1];
    const place=attractions.find(p=>url===web+'/guides/place/'+p.id+'/'+(zh?'zh/':''));
    const first=Object.entries(gallery).find(([,photo])=>place?photo.sightId===place.id:photo.city===city);
    const sources=place?[place.url,...(transport[place.id]??[]).map(s=>s.url),...(place.outing.links??[]).map(s=>s.url)].map(s=>new URL(s).href):[];
    if(place){
      if(!first){
        assert.ok(result.image.startsWith(web+'/assets/illustrations/'+place.id+'.'));
        assert.deepEqual(result.footer,[web+'/terms/'+(zh?'zh/':'')]);
        assert.ok(result.credits.includes(zh?'旅行插画':'Travel illustration'));
      }
      assert.equal(result.illustration,result.image);
      assert.equal(result.days,place.id==='chimelong-ocean-kingdom'?4:place.outing.stay?3:1);
      for(const source of sources)assert.ok(result.links.some(a=>a.url===source),source);
    }
    if(first){
      const [id,photo]=first;
      assert.ok(result.image.includes('/assets/guides/'+id+'.'),url);
      assert.equal(result.alt,zh?photo.captionZh:photo.captionEn);
      assert.deepEqual(result.footer,[photo.original,photo.terms,web+'/terms/'+(zh?'zh/':'')].map(value=>new URL(value).href));
      assert.ok(result.credits.includes(photo.author)&&result.credits.includes(photo.license));
      if(photo.creditEn)assert.ok(result.credits.includes(zh?'已裁剪':'cropped'));
    }
    if(url.includes('/journey/yn/'))assert.match(result.image,/\/yn0\./);
    if(url.includes('/route/classic-china/'))assert.match(result.image,/\/great-wall\./);
    assert.ok(result.alternates.length===3 && result.alternates.every(a=>urls.includes(a)));
    assert.equal(result.primary,1);
    assert.equal(result.brand,'China Atlas');
    if(isIndex){
      assert.deepEqual(result.groups,[true,true,true,true]);
      assert.deepEqual(result.schema,[]);
      assert.equal(result.days,0);
    }else{
      assert.equal(result.facts,3);assert.ok(result.days>0);
      assert.match(result.title,new RegExp('\\b'+result.days+(zh?' 日':'(?:-day| days?\\b)')));
      assert.deepEqual(result.schema,[{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:[
        {'@type':'ListItem',position:1,name:result.brand,item:directory},
        {'@type':'ListItem',position:2,name:result.heading,item:url},
      ]}]);
    }
    assert.equal(result.overflow,false,url);
    const neighbours=[];
    for (const link of result.links) {
      assert.ok(link.w>=44&&link.h>=44&&link.name,JSON.stringify(link));
      const href=new URL(link.url);
      if(sources.includes(link.url)){
        if(href.protocol==='http:')assert.ok(['www.songpan.gov.cn','www.wuzhen.com.cn'].includes(href.hostname));
        else assert.equal(href.protocol,'https:');
        assert.equal(href.hash,'');
        continue;
      }
      assert.equal(href.protocol,'https:');
      if (href.origin===root.origin) local(link.url);
      else assert.ok(['commons.wikimedia.org','creativecommons.org','unsplash.com','play.google.com'].includes(href.hostname),link.url);
      if (link.id==='language') assert.equal(href.search,'?campaign=route-42');
      if (link.guide) {
        assert.equal(href.search,'?campaign=route-42');
        assert.equal(href.hash,'');
        const target=href.origin+href.pathname;
        assert.ok(urls.includes(target) && target.endsWith('/zh/')===zh,target);
        if (link.home) assert.equal(target,directory);
        else { assert.notEqual(target,url); neighbours.push(target); }
      }
      if (link.id==='action') {
        if(settings.store){
          assert.equal(href.hostname,'play.google.com');
          assert.equal(new URLSearchParams(href.searchParams.get('referrer')).get('utm_campaign'),'route-42');
        } else {
          assert.equal(href.origin,root.origin);
          assert.equal(link.name,zh?'打开 China Atlas':'Open China Atlas');
          assert.doesNotMatch(href.pathname,/\/guides\//);
          assert.ok(readFileSync(local(link.url),'utf8').includes('id="atlas-shell"'));
        }
      }
    }
    assert.equal(new Set(neighbours).size,neighbours.length);
    if (isIndex) assert.deepEqual(neighbours.sort(),urls.filter(u=>u!==directory && u.endsWith('/zh/')===zh).sort());
    else if(city) {
      const nearby=neighbours.filter(u=>u.includes('/city/'));
      assert.ok(nearby.length===2||nearby.length===3,url);
      assert.ok(neighbours.some(u=>u.includes('/journey/')),url);
    } else assert.ok(neighbours.length&&neighbours.every(u=>u.includes('/city/')),url);
    graph.set(url,neighbours);
  }
  assert.equal(titles.size,urls.length);
  assert.equal(descriptions.size,urls.length);
  for(const [source,targets] of graph) {
    if(directories.includes(source))continue;
    for(const target of targets)if(!source.includes('/city/')||!target.includes('/city/'))
      assert.ok(graph.get(target).includes(source),source+' needs a return link from '+target);
  }
  await page.goto(web+'/guides/city/beijing/?campaign=bad_name#trip=PRIVATE');
  assert.doesNotMatch(await page.content(),/PRIVATE|bad_name/);
  await page.getByRole('link',{name:'简体中文'}).click();
  assert.equal(page.url(),web+'/guides/city/beijing/zh/#trip=PRIVATE');
  await page.getByRole('link',{name:'打开共享行程'}).waitFor();
  assert.doesNotMatch(await page.content(),/PRIVATE/);
  await page.goto(web+'/guides/journey/gx/#journey=1.gx.PRIVATE');
  await page.getByRole('link',{name:'Open shared trip'}).waitFor();
  assert.doesNotMatch(await page.content(),/PRIVATE/);
  await page.locator('header a[data-guide]').click();
  assert.equal(page.url(),web+'/guides/');
  await page.goto(web+'/guides/?campaign=film-1&ignore=x');
  await page.locator('main a[href*="/city/beijing/"]').click();
  assert.equal(page.url(),web+'/guides/city/beijing/?campaign=film-1');
  await page.locator('main a[href*="/route/classic-china/"]').click();
  assert.equal(page.url(),web+'/guides/route/classic-china/?campaign=film-1');
  const plain=await mobile(390,false);
  {
    const home=await wall.page(browser,{viewport:{width:390,height:844},javaScriptEnabled:false,serviceWorkers:'block'});
    await home.route('**/*',route=>route.fulfill({path:local(route.request().url())}));
    await home.goto(web+'/');
    if(config.target==='production')assert.equal(await home.title(),'China Atlas: plan your China trip, map and itineraries');
    else assert.equal(await home.locator('meta[name=robots]').getAttribute('content'),'noindex,nofollow');
    await home.getByRole('heading',{name:'Explore China',exact:true}).waitFor();
    await home.locator('#overview .overview image').waitFor({state:'attached'});
    assert.equal(await home.getByRole('searchbox').count(),1);
    assert.equal(await home.locator('#overview article').count(),2);
    assert.ok(await home.locator('[data-home-cover]').first().evaluate(el=>el.naturalWidth>0 && el.getAttribute('fetchpriority')==='high'));
    const links=home.locator('#boot nav a');
    assert.deepEqual(await links.evaluateAll(nodes=>nodes.map(n=>n.href)),directories);
    await links.first().click();
    assert.equal(home.url(),directories[0]);
    await home.close();
  }
  await plain.goto(web+'/guides/');
  await plain.getByRole('link',{name:'Beijing',exact:true}).click();
  await plain.getByRole('heading',{name:'Routes through Beijing'}).waitFor();
  await plain.getByRole('link',{name:/^Classic China/}).click();
  await plain.getByRole('heading',{name:'Classic China',exact:true}).waitFor();
  assert.equal(await plain.locator('ol li').count(),routeDays.get('classic-china'));
  assert.equal(await plain.locator('a.primary:visible').count(),1);
  await plain.getByRole('link',{name:'Xi’an',exact:true}).click();
  await plain.getByRole('link',{name:'简体中文'}).click();
  await plain.getByRole('heading',{name:'西安',exact:true}).waitFor();
  await plain.locator('header a[data-guide]').click();
  assert.equal(plain.url(),web+'/guides/zh/');
  assert.equal(await plain.locator('main a[data-guide]').count(),urls.length/2-1);
  assert.deepEqual(errors,[]);
  console.log('PASS',urls.length,'guide pages,',requests.length,'intercepted requests, no live traffic');
} finally { await browser.close(); }
