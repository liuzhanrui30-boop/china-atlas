import {browserClock} from './browser-clock.mjs';
// Operator only. Use the existing Pages export and two distinct, intercepted
// HTTPS origins. Never send real user data or connect to either host.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import {chromium} from 'playwright';
import {checkOperations} from './operations-browser.mjs';
import {DatabaseSync} from 'node:sqlite';
import {migrate,workerDB} from './service-fixture.mjs';
import {workerBytes} from '../deploy/cloudflare.mjs';
import {checkExport,assetRules} from '../deploy/cloudflare-assets.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {gzipSync} from 'node:zlib';
import {moveHTML} from '../deploy/carry.mjs';
import {config} from '../src/hosting.js';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {saveTrip} from '../src/tripsStore.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';

const wall=browserClock();
const oldWeb=config.oldWeb,base=new URL(oldWeb).pathname,web='https://new-atlas.example'+base;
const dist=resolve('dist/github-pages'),read=name=>readFileSync(resolve(dist,name));
const first=read('index.html').toString().match(/id="atlas-shell" src="([^"]+)"/)?.[1];
assert.ok(first?.startsWith(base+'/_expo/'));
const bytes=gzipSync(read(first.slice(base.length+1))).length;
assert.ok(bytes <= firstScriptLimit);
console.log('First script gzip bytes',bytes);
const inventory=checkExport(dist);
assert.ok(inventory.count>0&&inventory.largest>0);
assert.ok(assetRules(base).some(rule=>rule.startsWith('!')&&rule.endsWith('*')&&first.startsWith(rule.slice(1,-1))));
console.log('Static files',inventory.count,'largest bytes',inventory.largest);
const trips='china-atlas:trips-v2',regions='china-atlas:region-plans-v1',session='china-atlas.signin.session.v1';
const item=id=>{
  const saved=saveTrip({activeId:'',items:[]},buildTrip(defaultPreferences()),id).items[0];
  // Match localStorage JSON, which omits undefined fields such as day.rail.
  return JSON.parse(JSON.stringify(saved));
};
const record=id=>({done:[],updated:1,plan:defaultRegionPlan(id,'2031-06-16')});
const readStore=page=>page.evaluate(({trips,regions,session})=>({
  cities:JSON.parse(localStorage.getItem(trips)),regions:JSON.parse(localStorage.getItem(regions)),
  signedIn:!!localStorage.getItem(session)||!!sessionStorage.getItem('china-atlas.signin.tab.v1'),
}),{trips,regions,session});
const seed=(page,data)=>page.evaluate(entries=>{
  for(const [name,value] of Object.entries(entries))localStorage.setItem(name,JSON.stringify(value));
},data);

async function checkAdminForm(browser){
  const origin='https://service.atlas.example',key=crypto.randomUUID();
  const db=new DatabaseSync(':memory:');
  const context=await wall.context(browser,{serviceWorkers:'block'});
  try{
    migrate(db);
    const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(await workerBytes('staging')).toString('base64'));
    const env={DB:workerDB(db),ATLAS_ADMIN_KEY:key,ASSETS:{fetch:()=>new Response(null,{status:404})}};
    // The maintenance build must also block direct visits to public files.
    env.ATLAS_MAINTENANCE='1';
    for(const path of [first,base+'/pwa-192.png',base+'/move/','/manage','/api/plan/status','/public/media']){
      assert.equal((await worker.fetch(new Request(origin+path),env)).status,503);
    }
    env.ATLAS_MAINTENANCE='0';
    let submitted,redirect;
    await context.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==origin||!['/manage','/manage/login','/manage/places'].includes(url.pathname))return route.abort();
      const headers=await request.allHeaders();
      const response=await worker.fetch(new Request(url,{method:request.method(),headers,body:request.postData()}),env);
      if(url.pathname==='/manage/login'){
        submitted=headers.origin;
        redirect=response.status;
        // Keep this context offline even if the browser follows a redirect
        // without calling the Playwright route a second time.
        const cookie=response.headers.get('Set-Cookie');
        return route.fulfill({status:200,headers:cookie?{'Set-Cookie':cookie}:{},contentType:'text/html',body:'<p id="submitted"></p>'});
      }
      return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
    });
    const page=await context.newPage();
    await page.goto(origin+'/manage');
    await page.locator('input[name=key]').fill(key);
    await page.getByRole('button',{name:/Sign in/}).click();
    await page.locator('#submitted').waitFor({state:'attached'});
    assert.equal(submitted,origin);
    assert.equal(redirect,303);
    const cookie=(await context.cookies(origin)).find(item=>item.name==='atlas_admin');
    assert.ok(cookie?.secure&&cookie.httpOnly&&cookie.sameSite==='Strict'&&!cookie.value.includes(key));
    assert.equal((await page.goto(origin+'/manage/places')).status(),200);
  }finally{await context.close();db.close()}
}

const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||'chrome'});
try{
  await checkAdminForm(browser);
  await checkOperations(browser,wall);
  for(const zh of [false,true]){
    const t=(en,cn)=>zh?cn:en;
    const context=await wall.context(browser,{locale:t('en-US','zh-CN'),viewport:{width:320,height:720},isMobile:true,
      hasTouch:true,reducedMotion:'reduce',colorScheme:zh?'dark':'light',serviceWorkers:'block'});
    const guide='guides/city/beijing'+(zh?'/zh':'');
    const seen=[],errors=[];
    context.on('page',p=>p.on('pageerror',err=>errors.push(err.name)));
    await context.route('**/*',route=>{
      const request=route.request(),url=request.url();
      seen.push([url,request.method()]);
      if(url===oldWeb+'/'+guide+'/')return route.fulfill({contentType:'text/html; charset=utf-8',
        body:moveHTML({oldWeb,web},true,guide)});
      if(url===oldWeb+'/'||url===web+'/move/')return route.fulfill({contentType:'text/html; charset=utf-8',
        body:moveHTML({oldWeb,web},url===oldWeb+'/')});
      for(const file of ['atlas-move.js','trips.js'])if([oldWeb,web].some(site=>url===site+'/move/'+file))
        return route.fulfill({contentType:'text/javascript; charset=utf-8',body:read('move/'+file)});
      return route.abort();
    });
    try{
      const old=await context.newPage(),dest=await context.newPage();
      await old.goto(oldWeb+'/'+guide+'/');
      await old.getByRole('button',{name:t('Copy my trips','复制我的行程')}).waitFor();
      assert.equal(await old.locator('link[rel=canonical]').getAttribute('href'),web+'/'+guide+'/');
      assert.equal(await old.getByRole('link').getAttribute('href'),web+'/'+guide+'/');
      await old.goto(oldWeb+'/');
      const original={activeId:'copy',items:[{...item('copy'),name:'My private itinerary'},item('collision')]};
      const localNote=t('Passport: ABC123','护照号 ABC123');
      original.items[0].trip.days[0].custom=[{id:'note',title:t('Reminder','提醒'),note:localNote}];
      await seed(old,{[trips]:original,[regions]:{yn:record('yn'),bj:record('bj')},
        [session]:{key:'private-session'},'china-atlas:backup-state-v1':{owner:'not-a-trip'}});
      await old.evaluate(()=>sessionStorage.setItem('china-atlas.signin.tab.v1','private-key'));
      await dest.goto(web+'/move/');
      assert.equal((await readStore(dest)).cities,null,'localStorage does not cross origins');
      const existing={activeId:'collision',items:[{...item('collision'),name:'Do not replace'}]};
      await seed(dest,{[trips]:existing,[regions]:{yn:{...record('yn'),name:'Keep'}}});
      for(let attempt=0;attempt<3;attempt++){
        const fromGuide=attempt===2;
        if(fromGuide)await old.goto(oldWeb+'/'+guide+'/');
        else if(attempt)await old.reload();
        const previous=await readStore(dest);
        await old.bringToFront();
        const copy=old.getByRole('button',{name:t('Copy my trips','复制我的行程')});
        const [page]=await Promise.all([old.waitForEvent('popup'),copy.click()]);
        await page.bringToFront();
        await page.waitForURL(web+'/move/',{waitUntil:'domcontentloaded'});
        assert.ok(await page.evaluate(()=>window.opener!==null),'The move page needs its opener to exchange trips');
        const save=page.getByRole('button',{name:t('Save trips here','在这里保存行程')});
        await save.waitFor();
        assert.equal(page.url(),web+'/move/');
        assert.deepEqual(await readStore(page),previous);
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
        for(const control of [copy,save,page.getByRole('link')]){
          const box=await control.boundingBox();
          assert.ok(box&&box.width>=44&&box.height>=44);
        }
        // A wrong source on the right origin must not activate either window.
        await old.evaluate(targetOrigin=>window.dispatchEvent(new MessageEvent('message',{source:window,
          origin:targetOrigin,data:{type:'atlas:ready',nonce:'fake'}})),new URL(web).origin);
        await page.evaluate(()=>window.dispatchEvent(new MessageEvent('message',{source:opener,
          origin:'https://wrong.example',data:{type:'atlas:trips',rows:[]}})));
        assert.deepEqual(await readStore(page),previous);
        await save.click();
        await page.getByRole('link',{name:t('Open trips','查看行程')}).waitFor();
        const onward=old.getByRole('link',{name:fromGuide?t('Open guide','打开攻略'):t('Open trips','查看行程'),exact:true});
        await onward.waitFor();
        assert.equal(await onward.getAttribute('href'),web+'/'+(fromGuide?guide:'trips')+'/');
        const result=await readStore(page);
        assert.equal(result.cities.activeId,'collision');
        assert.deepEqual(result.cities.items.map(row=>row.name),['Do not replace','My private itinerary']);
        assert.equal(result.cities.items[1].trip.days[0].custom[0].note,localNote);
        assert.deepEqual(Object.keys(result.regions).sort(),['bj','yn']);
        assert.equal(result.regions.yn.name,'Keep');
        assert.equal(result.signedIn,false);
        assert.equal(await page.evaluate(()=>localStorage.getItem('china-atlas:backup-state-v1')),null);
        assert.deepEqual((await readStore(old)).cities,original);
        assert.equal(await page.getByRole('link').getAttribute('href'),web+'/trips/');
        assert.ok([old,page].every(p=>!new URL(p.url()).hash&&!new URL(p.url()).search));
        await page.close();
      }
      for(const [url,method] of seen){
        assert.equal(method,'GET');
        assert.ok(!new URL(url).search&&!new URL(url).hash&&!/private|itinerary|collision|ABC123/i.test(url));
      }
      assert.deepEqual(errors,[]);
    }finally{await context.close()}
  }
}finally{await browser.close()}
console.log('PASS · two origins, consent, existing trips, repeat copy, no credentials · EN / 中文');
