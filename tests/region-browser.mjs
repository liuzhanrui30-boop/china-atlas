import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
// Browser coverage for actual Pages deep links. No network mutations or live bookings.
import {chromium} from 'playwright';
import {existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import config from '../src/publicConfig.json' with {type:'json'};
import routes from '../src/regionRoutes.json' with {type:'json'};
import visits from '../src/visitRoutes.json' with {type:'json'};
import zh from '../src/zh.json' with {type:'json'};

const wall=browserClock();
const dir=resolve('dist/github-pages'),out=resolve('dist/checks/regions'),root=config.web+'/';
mkdirSync(out,{recursive:true});
assert.ok(existsSync(resolve(dir,'journey/bj/index.html')),'Make a Pages export first.');
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
const groups=Object.keys(routes);
const full=process.argv.includes('--full');
const ids=full?groups:['ah','bj','gx','hl','js','yn','xz','hk','mo','tw'];
async function testRegion(width,lang,targets){
  const height=width===320?680:width>=900?900:844;
  const p=await wall.page(browser,{viewport:{width,height},hasTouch:width<820,serviceWorkers:'block',
    timezoneId:lang==='en'?'America/Los_Angeles':'Asia/Shanghai',locale:lang==='en'?'en-US':'zh-CN'});
  p.setDefaultTimeout(6500);
  const tr=x=>lang==='zh'?zh[x]??x:x;
  const problems=[];
  const writes=[];
  p.on('pageerror',e=>problems.push(e.message));
  await p.addInitScript(l=>{
    localStorage.setItem('china-atlas:language',l);
    window.outbound=[];
    window.open=url=>{window.outbound.push(String(url));return null};
  },lang);
  await p.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(req.method()!=='GET'){writes.push(url.pathname);return route.abort();}
    if(url.href===config.cloud+'/api/plan/status')return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},json:planStatusFixture(req,{enabled:true,email:true})});
    if(!url.href.startsWith(root))return route.abort();
    let f=resolve(dir,decodeURIComponent(url.pathname.slice(new URL(root).pathname.length)));
    if(f!==dir&&!f.startsWith(dir+sep)||!existsSync(f))return route.fulfill({status:404});
    if(statSync(f).isDirectory())f=resolve(f,'index.html');
    return route.fulfill({path:f});
  });
  const role=(r,name)=>p.getByRole(r,{name:typeof name==='string'?tr(name):name,exact:typeof name==='string'}).first();
  const click=name=>role('button',name).click();
  const tab=async name=>{
    const target=role('tab',name);
    await target.click();
    // A hidden tab header can still satisfy click() if Playwright auto-scrolls.
    await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))));
    const box=await target.boundingBox();
    assert.ok(box&&box.y>=50&&box.y+box.height<=height-55,
      'tab clipped: '+name+' at '+JSON.stringify(box)+' '+p.url()+' '+width);
  };
  const close=()=>p.getByRole('button',{name:tr('Close'),exact:true}).last().click();
  const stored=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:region-plans-v1')??'{}'));
  const check=async(id,label)=>{
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    const info=await p.evaluate(()=>({
      overflow:document.body.scrollWidth>innerWidth+1||document.documentElement.scrollWidth>innerWidth+1,
      text:document.body.innerText,
      outside:Array.from(document.querySelectorAll('[role=tab],[role=checkbox],[role=button]')).filter(n=>{
        const r=n.getBoundingClientRect();
        return r.height>0&&(r.right>window.innerWidth+1||r.left<-1)&&r.bottom>0&&r.top<window.innerHeight;
      }).map(n=>n.getAttribute('aria-label')||n.innerText).filter(Boolean).slice(0,3),
    }));
    assert.ok(!info.overflow&&info.outside.length===0,id+' '+label+' exceeds '+width+'px '+JSON.stringify(info.outside));
    assert.doesNotMatch(info.text,/\b(undefined|NaN|Invalid Date|Infinity)\b/);
    if(['bj','gx','js','yn','mo'].includes(id)&&['map','checklist','days','stays'].includes(label)){
      await p.screenshot({path:resolve(out,[id,label,width,lang].join('-')+'.png')});
    }
  };
  let placeCount=0;
  try{
    for(const id of targets){
      if(id==='ha'){
        // Prove the closed stop cannot be added, then exercise every pin and
        // direction in the same region on a date before the renovation.
        await wall.set('2027-01-01T02:00:00Z');
        await p.goto(root+'region/ha/');
        await click(new RegExp(lang==='zh'?'查看每日行程':'See the day-by-day plan'));
        await click('Edit stops');
        await role('button','Apply changes').waitFor();
        assert.equal(await p.getByRole('button',{name:/Luoyang Museum|洛阳博物馆/}).count(),0);
        await wall.set('2026-09-01T02:00:00Z');
      }
      const r=routes[id];
      await p.goto(root+'region/'+id+'/');
      await click(new RegExp(lang==='zh'?'查看每日行程':'See the day-by-day plan'));
      await role('button','Edit stops').waitFor();
      assert.equal(new URL(p.url()).pathname.split('/').filter(Boolean).at(-1),id);
      await check(id,'days');
      await click('Edit stops');
      const add=new RegExp('^'+tr('Add stop')+' · ');
      for(let n=0;n<4&&await role('button',add).isVisible();n++)await click(add);
      await check(id,'edit');
      await click('Apply changes');
      await tab('Map');
      await role('button',new RegExp('^'+tr('Map stop')+' 4')).waitFor();
      const pins=p.getByRole('button',{name:new RegExp('^'+tr('Map stop')+' [1-4]')});
      assert.equal(await pins.count(),4,id);
      const active=p.getByRole('button',{name:new RegExp('^'+tr('Map stop')+' '),pressed:true});
      const fullOrder=[...r.order,...[0,1,2,3].filter(i=>!r.order.includes(i))];
      for(let n=0;n<4;n++){
        await pins.nth(n).click();
        await active.waitFor();
        assert.match(await active.getAttribute('aria-label'),new RegExp(' '+(n+1)+' '));
        const address=visits[id][fullOrder[n]].pin;
        await click('Directions');
        await click(/^(Amap|高德地图)/);
        const destination=new URL(await p.evaluate(()=>window.outbound.at(-1)));
        assert.equal(destination.hostname,'uri.amap.com');
        const pin=destination.searchParams.get('keyword');
        if(id!=='hl')assert.equal(pin,address);
        else assert.ok(visits[id].some(stop=>stop.pin===pin));
        await close();
        placeCount++;
      }
      await check(id,'map');
      await click('Fit stops');await check(id,'zoom');
      await click('Directions');
      await click(/^(Amap|高德地图)/);
      const url=await p.evaluate(()=>window.outbound.at(-1));
      assert.ok(url&&new URL(url).hostname==='uri.amap.com',id+' map handoff');
      const keyword=new URL(url).searchParams.get('keyword');
      assert.ok(visits[id].some(spot=>spot.pin===keyword),id+' '+keyword);
      await close();
      if(id==='gx'||id==='xz')await tab('Days');
      await tab('Stays');
      await check(id,'stays');
      const hotel=role('button','Search on Booking.com');
      if(id==='xz')assert.equal(await hotel.count(),0,'Operator confirmation first');
      if(await hotel.isVisible()){
        await hotel.click();
        const link=new URL(await p.evaluate(()=>window.outbound.at(-1)));
        assert.equal(link.hostname,'www.booking.com');
        assert.ok(link.searchParams.get('checkin')<link.searchParams.get('checkout'));
      }else assert.equal(id,'xz');
      await tab('Prepare');
      await p.getByRole('checkbox').first().waitFor();
      await check(id,'checklist');
      await p.getByRole('checkbox').first().click();
      await click('Save to Trips');
      await role('button','View trips').waitFor();
      const record=(await stored())[id];
      assert.equal(record.done.length,1);
      assert.equal(record.plan.order.length,4);
      await p.reload();
      await click('Trip options');await click('Prepare');
      await tab('Prepare');
      assert.equal(await p.getByRole('checkbox',{checked:true}).count(),1);
      assert.deepEqual(problems,[]);
      assert.deepEqual(writes,[]);
      if(id==='ha')await wall.set('2026-12-24T02:00:00Z');
    }
    console.log('PASS '+width+'px '+lang+' · '+targets.length+' regional journeys, '+placeCount+' stop buttons, navigation, hotel dates and checklist persistence');
  }catch(e){
    console.error('At '+p.url()+' '+width+'px '+lang,problems);
    await p.screenshot({path:resolve(out,'failed-'+width+'-'+lang+'.png')});
    throw e;
  }finally{await p.close();}
}
try{
  // Each width reaches the Luoyang closure and pre-renovation stay at its own pace.
  const cases=[[390,'en',ids],[320,'zh',ids],[1366,'en',full?ids:['gx','yn','bj']]];
  const results=await Promise.allSettled(cases.map(args=>wall.isolated(()=>testRegion(...args))));
  for(const r of results)if(r.status==='rejected')console.error(String(r.reason).slice(0,385));
  if(results.some(r=>r.status==='rejected'))process.exitCode=1;
}finally{await browser.close()}
