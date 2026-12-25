// Operator only. Intercept the real Pages origin and serve the local export.
// Optional --before=<directory> compares the previous export's first script.
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {config} from '../src/hosting.js';
import settings from '../deploy/play-links.json' with {type:'json'};
import ids from '../src/routeIds.json' with {type:'json'};

const output=resolve('dist/github-pages'), web=config.web, root=new URL(web+'/');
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
assert.ok(bytes<=505000,bytes+' bytes gzip');
if(previous)assert.ok(bytes<=firstBytes(previous),'First script grew since the previous export');
console.log('First script gzip bytes',bytes,previous?'compared with '+firstBytes(previous):'previous export not supplied');
const worker=readFileSync(local(web+'/offline-worker.js'),'utf8');
const index=JSON.parse(worker.match(/^const atlas = (.+);\n/)[1]);
assert.ok(!index.core.some(path=>path.startsWith(root.pathname+'guides/')||path.endsWith('/sitemap.xml')));
const urls=[...readFileSync(local(web+'/sitemap.xml'),'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
assert.equal(new Set(urls).size,urls.length);
assert.ok(urls.length>=2*(41+Object.keys(ids).length));
for(const id of Object.values(ids))assert.ok(urls.includes(web+'/guides/route/'+id+'/'));
for(const path of ['city/beijing/','route/classic-china/','journey/gx/','trips/','404.html']){
  assert.match(readFileSync(local(web+'/'+path),'utf8'),/id="atlas-shell"/);
}

const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try {
  const errors=[], requests=[];
  async function mobile(width,javaScriptEnabled=true) {
    const page=await browser.newPage({viewport:{width,height:812},isMobile:true,hasTouch:true,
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
  for (const url of urls) {
    const zh=url.endsWith('/zh/');
    await page.goto(url+'?campaign=route-42&ignore=x');
    const result=await page.evaluate(()=>{
      const attr=(selector,name='content')=>document.querySelector(selector)?.getAttribute(name);
      const shown=[...document.links].filter(a=>!a.hidden);
      return {
        lang:document.documentElement.lang, canonical:attr('[rel=canonical]','href'),
        title:document.title, description:attr('meta[name=description]'), heading:document.querySelector('h1')?.textContent,
        image:attr('[property="og:image"]'), alt:attr('[property="og:image:alt"]'), social:attr('[property="og:url"]'),
        preview:attr('[property="og:title"]'), twitter:attr('meta[name="twitter:image"]'),
        loaded:[...document.images].every(img=>img.naturalWidth>0&&img.alt),
        facts:document.querySelectorAll('dl dd').length,days:document.querySelectorAll('ol li').length,
        overflow:document.documentElement.scrollWidth>innerWidth+1,
        links:shown.map(a=>({url:a.href,name:a.textContent.trim(),w:a.offsetWidth,h:a.offsetHeight,id:a.id})),
        primary:shown.filter(a=>a.classList.contains('primary')).length,
        alternates:[...document.querySelectorAll('link[hreflang]')].map(a=>a.href),
      };
    });
    assert.equal(result.lang,zh?'zh-Hans':'en');
    assert.ok(result.title.includes(result.heading)&&result.description&&result.heading);
    assert.equal(result.canonical,url);assert.equal(result.social,url);assert.equal(result.preview,result.title);
    assert.ok(result.image.startsWith(web+'/assets/')&&result.alt&&result.loaded,url);
    assert.equal(result.twitter,result.image);
    local(result.image);
    assert.ok(result.alternates.length===3 && result.alternates.every(a=>urls.includes(a)));
    assert.equal(result.facts,3);assert.ok(result.days>0);assert.equal(result.primary,1);
    assert.equal(result.overflow,false,url);
    for (const link of result.links) {
      assert.ok(link.w>=44&&link.h>=44&&link.name,JSON.stringify(link));
      const href=new URL(link.url);
      assert.equal(href.protocol,'https:');
      if (href.origin===root.origin) local(link.url);
      else assert.ok(['commons.wikimedia.org','creativecommons.org','unsplash.com','play.google.com'].includes(href.hostname),link.url);
      if (link.id==='language') assert.equal(href.search,'?campaign=route-42');
      if (link.id==='action') {
        if(settings.store){
          assert.equal(href.hostname,'play.google.com');
          assert.equal(new URLSearchParams(href.searchParams.get('referrer')).get('utm_campaign'),'route-42');
        } else assert.equal(href.origin,root.origin);
      }
    }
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
  const plain=await mobile(390,false);
  await plain.goto(web+'/guides/route/classic-china/');
  await plain.getByRole('heading',{name:'Classic China',exact:true}).waitFor();
  assert.equal(await plain.locator('ol li').count(),7);
  assert.equal(await plain.locator('a.primary:visible').count(),1);
  assert.deepEqual(errors,[]);
  console.log('PASS',urls.length,'guide pages,',requests.length,'intercepted requests, no live traffic');
} finally { await browser.close(); }
