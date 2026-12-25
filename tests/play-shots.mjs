import {browserClock,reviewStart,passStart} from './browser-clock.mjs';
// Listing drafts only. These are web captures. Replace them with real Android
// release screenshots before publishing. All network traffic stays in Playwright.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,statSync,writeFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {exerciseHelper,passShots} from './helper-browser-fixture.mjs';
import {createCityTrip} from './plan-fixture.mjs';
import {waitForPhotos} from './photo-readiness.mjs';
import config from '../src/publicConfig.json' with {type:'json'};
import chinese from '../src/zh.json' with {type:'json'};

const wall=browserClock(reviewStart);
const root=new URL(config.web+'/'), build=resolve('dist/github-pages');
const out=resolve('dist/google-play/web-preview-v2'),shots=[];
assert.ok(existsSync(resolve(build,'index.html')),'Missing Pages export');
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||'chrome'});
try{
  for(const lang of ['en','zh']){
    const p=await wall.page(browser,{viewport:{width:360,height:640},deviceScaleFactor:3,
      isMobile:true,hasTouch:true,timezoneId:'Asia/Shanghai',locale:lang==='zh'?'zh-CN':'en-US',
      reducedMotion:'reduce',serviceWorkers:'block',colorScheme:'light'});
    const errors=[],covers=new Set();
    p.on('pageerror',e=>errors.push(e.message));
    p.setDefaultTimeout(15000);
    const serve=route=>{
      const req=route.request(), url=new URL(req.url());
      if(req.method()!=='GET'||!url.href.startsWith(root.href))return route.abort();
      let path=resolve(build,decodeURIComponent(url.pathname.slice(root.pathname.length)));
      if((path!==build&&!path.startsWith(build+sep))||!existsSync(path))return route.abort();
      if(statSync(path).isDirectory())path=resolve(path,'index.html');
      return existsSync(path)?route.fulfill({path}):route.abort();
    };
    await p.route(/^https?:\/\//,serve);
    const go=async path=>{
      await p.goto(new URL(path,root).href);
      await p.getByTestId('atlas-ready').waitFor();
    };
    const label=name=>p.getByText(lang==='zh'?chinese[name]:name,{exact:true}).first();
    const shot=async(name,ready)=>{
      await ready.waitFor();
      await p.evaluate(async()=>{
        await document.fonts.ready;
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        if(document.documentElement.scrollWidth>innerWidth+1)throw Error('Horizontal overflow');
      });
      await waitForPhotos(p,name);
      if(/^(03|04|05)-/.test(name)){
        // Use the actual photo on the day, sight and city pages. On the day
        // sheet the itinerary underneath must not supply the image.
        const scope=name.startsWith('03-')?p.getByTestId('day-page-1'):p.locator('[data-page]');
        const cover=await scope.evaluate(root=>[...root.querySelectorAll('img')]
          .find(img=>{
            const b=img.getBoundingClientRect();
            return img.naturalWidth>=200&&b.width>0&&b.height>0&&b.bottom>0&&b.top<innerHeight;
          })?.currentSrc);
        assert.ok(cover,name+' has no visible photograph');
        assert.ok(!covers.has(cover),name+' reuses a listing photograph');
        covers.add(cover);
      }
      const file=lang+'-'+name+'-web.png';
      const bytes=await p.screenshot({path:resolve(out,file),scale:'device',animations:'disabled',caret:'hide'});
      assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[1080,1920]);
      shots.push({lang,file,source:'China Atlas web build',width:1080,height:1920});
    };
    // Use the planner, persistence and day pages themselves. No injected trip or UI.
    await go('plan/');
    await createCityTrip(p);
    await p.evaluate(language=>localStorage.setItem('china-atlas:language',language),lang);
    await go('');await shot('01-discover',label('Classic China'));
    await go('trips/');
    await p.getByRole('button',{name:/^(Beijing → Xi’an → Shanghai|北京 → 西安 → 上海)/}).click();
    await shot('02-trip',p.getByTestId('open-day-0'));
    await p.getByTestId('open-day-1').click();
    await shot('03-day',p.getByTestId('day-page-1'));
    // Beijing stays in the itinerary. Follow it with a Chengdu sight and the Shanghai skyline.
    await go('place/panda-base/');await shot('04-panda-base',p.getByRole('button',{name:lang==='zh'?chinese['Save favourite']:'Save favourite',exact:true}).first());
    await go('city/shanghai/');await shot('05-shanghai',p.getByRole('button',{name:lang==='zh'?chinese['Save favourite']:'Save favourite',exact:true}).first());
    await go('journey/yn/');await shot('06-yunnan',label('Edit stops'));
    await go('toolkit/');await shot('07-tools',label('Entry requirements'));
    assert.equal(covers.size,3);
    assert.deepEqual(errors,[]);
    await p.close();

    // Keep private billing fixtures out of the listing previews and their manifest.
    const check=await wall.page(browser,{viewport:{width:320,height:760},isMobile:true,hasTouch:true,
      timezoneId:'Australia/Sydney',reducedMotion:'reduce',serviceWorkers:'block',colorScheme:'dark'});
    check.on('pageerror',e=>errors.push(e.message));
    check.setDefaultTimeout(15000);
    await check.route(/^https?:\/\//,serve);
    await wall.set(passStart);
    await check.addInitScript(language=>localStorage.setItem('china-atlas:language',language),lang);
    await check.goto(root.href);await check.getByTestId('atlas-ready').waitFor();
    const seen=new Set();
    await exerciseHelper(check,{zh:lang==='zh',build,playOnly:true,shot:async(name,ready)=>{
      await ready.waitFor();
      assert.ok(await check.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
      seen.add(name);
    }});
    for(const name of passShots)assert.ok(seen.has('M1-'+name),'Missing Play check '+name);
    assert.deepEqual(errors,[]);
    await check.close();
  }
  assert.equal(shots.length,14);
  writeFileSync(resolve(out,'manifest.json'),JSON.stringify({replaceBeforePublication:true,source:'Web previews. Replace with Android device captures.',shots},null,2)+'\n');
  console.log('Saved 14 web previews, 1080 × 1920. Replace with Android captures before publication.');
}finally{await browser.close()}
