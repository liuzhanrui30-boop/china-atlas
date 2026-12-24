// Operator only. Run with the installed tsx CLI against dist/github-pages.
// Load verified public proposals as trip fixtures, without an account or live provider.
import assert from 'node:assert/strict';
import {existsSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {chromium,webkit} from 'playwright';
import config from '../src/publicConfig.json' with {type:'json'};
import {cities} from '../src/catalog.ts';
import {saveTrip} from '../src/tripsStore.ts';
import {savedTool} from '../server/trip-tools.mjs';
import {sourceFor} from '../server/trip-view.mjs';
import {city} from './helper-fixture.mjs';
import {openDayTrip} from './day-fixture.mjs';

const dir=resolve('dist/github-pages'),base=new URL(config.web+'/');
assert.ok(existsSync(resolve(dir,'index.html')),'Missing dist/github-pages export');
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const lang of ['en','zh']){
    for(const [id,args,indices] of [
      ['beijing',{lessWalking:true},[1,4]],['xian',{interests:['Modern city']},[0,3]],
      ['nanjing',{interests:['Nature']},[2,3]],['suzhou',{interests:['Food']},[1,2,3]]
    ]){
      const {trip:next}=await savedTool(city(id),'replan_trip',args,lang);
      const {trip}=sourceFor(next);
      assert.ok(indices.every(i=>trip.days[i].stops.length));
      const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,
        timezoneId:'Asia/Shanghai',serviceWorkers:'block',reducedMotion:'reduce'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(10000);
      try{
        await page.addInitScript(value=>localStorage.setItem('china-atlas:language',value),lang);
        await page.route(/^https?:\/\//,route=>{
          const request=route.request(),url=new URL(request.url());
          if(request.method()!=='GET'){errors.push(request.method()+' '+url.pathname);return route.abort()}
          if(!url.href.startsWith(base.href))return route.abort();
          let file=resolve(dir,decodeURIComponent(url.pathname.slice(base.pathname.length)));
          if((file!==dir&&!file.startsWith(dir+sep))||!existsSync(file))return route.fulfill({status:404});
          if(statSync(file).isDirectory())file=resolve(file,'index.html');
          return route.fulfill({path:file});
        });
        await page.goto(base.href);
        await page.getByTestId('atlas-ready').waitFor();
        // Use the generated route title so the card can localize it in Chinese.
        const store=saveTrip({activeId:'',items:[]},trip);
        const title=lang==='zh'?cities[id].chinese:cities[id].name;
        await openDayTrip(page,base.href,store,title+' · ');
        for(const i of indices){
          await page.getByTestId('open-day-'+i).click();
          const sheet=page.getByTestId('day-page-'+i);
          await sheet.waitFor();
          for(const key of trip.days[i].stops)await page.getByTestId('day-item-visit:'+key).waitFor();
          assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
          await page.getByRole('button',{name:lang==='zh'?'关闭':'Close',exact:true}).click();
          await sheet.waitFor({state:'detached'});
        }
        assert.deepEqual(errors,[]);
      }finally{await page.close()}
    }
  }
}finally{await browser.close()}
