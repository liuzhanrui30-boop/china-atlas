import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock,reviewStart} from './browser-clock.mjs';
import {chromium,webkit} from 'playwright';
import {readFileSync,existsSync,mkdirSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import settings from '../src/publicConfig.json' with {type:'json'};


const wall=browserClock(reviewStart);
const safari=process.argv.includes('--webkit');
const base=settings.web+'/',dir=resolve('dist/github-pages'),out=resolve('dist/visits'+(safari?'-webkit':''));
mkdirSync(out,{recursive:true});
const b=safari?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const width of [320,390,1366]){
    const p=await wall.page(b,{viewport:{width,height:width<350?680:width<=390?844:900},hasTouch:width<500,
      isMobile:safari&&width<500,serviceWorkers:'block',timezoneId:'America/Los_Angeles'});
    p.setDefaultTimeout(8000);
    const errors=[],external=[];
    p.on('pageerror',e=>errors.push(e.message));
    await p.route(/^https?:\/\//,async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin===new URL(settings.cloud).origin&&url.pathname==='/api/plan/status')
        return route.fulfill({json:planStatusFixture(req,{enabled:true,email:true}),headers:{'Access-Control-Allow-Origin':'*'}});
      if(req.method()!=='GET'){external.push(url.pathname);return route.abort()}
      if(!url.href.startsWith(base)){external.push(url.pathname);return route.abort()}
      let file=resolve(dir,decodeURIComponent(url.pathname.slice(new URL(base).pathname.length)));
      if((file!==dir&&!file.startsWith(dir+sep))||!existsSync(file))return route.fulfill({status:404});
      if(statSync(file).isDirectory())file=resolve(file,'index.html');
      return route.fulfill({path:file});
    });
    const go=async name=>{await p.goto(base+(name?name+'/':''));await p.getByTestId('atlas-ready').waitFor()};
    const button=name=>p.getByRole('button',{name,exact:typeof name==='string'});
    const click=name=>button(name).first().click();
    const has=name=>p.getByText(name,{exact:typeof name==='string'}).first().waitFor();
    const tab=name=>p.getByRole('tab',{name,exact:typeof name==='string'}).first().click();
    const shot=async name=>{
      assert.ok(await p.evaluate(()=>document.body.scrollWidth<=window.innerWidth+1),name+' exceeds viewport');
      if(process.env.ATLAS_SHOTS||name.endsWith('fail'))await p.screenshot({path:name+'-'+width+'.png'});
    };
    const save=async n=>{
      if(process.env.ATLAS_SHOTS)await p.waitForTimeout(360);
      await shot(out+'/'+n);
      const clipped=await p.evaluate(()=>[...document.querySelectorAll('input,textarea,div')].filter(d=>{
        const b=d.getBoundingClientRect(),s=getComputedStyle(d);
        if(!b.width||!b.height||d.closest('[inert],[aria-hidden="true"]'))return false;
        if(d.tagName!=='DIV')return b.left< -2||b.right>innerWidth+2;
        return /auto|scroll/.test(s.overflowY)&&!(/auto|scroll/.test(s.overflowX))&&(d.scrollWidth>d.clientWidth+2||Math.abs(d.scrollLeft)>2);
      }).map(d=>[d.tagName,d.getAttribute('aria-label'),d.scrollWidth,d.clientWidth,d.scrollLeft]));
      assert.deepEqual(clipped,[],n+' clipped controls');
    };
    const trip={"preferences":{"start":"2030-05-05","days":6,"cities":["beijing"],"arrival":"beijing","departure":"beijing","budget":"Comfort","pace":"Balanced","interests":["History","Food"]},"days":[{"date":"2030-05-05","city":"beijing","stops":[],"kind":"arrival"},{"date":"2030-05-06","city":"beijing","stops":[],"kind":"explore"},{"date":"2030-05-07","city":"beijing","stops":["palace"],"kind":"explore"},{"date":"2030-05-08","city":"beijing","stops":["great-wall"],"kind":"explore"},{"date":"2030-05-09","city":"beijing","stops":[],"kind":"explore"},{"date":"2030-05-10","city":"beijing","stops":[],"kind":"departure"}],"checked":[]};
    const read=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items[0].trip);
    try {
      await go('place/palace');await save('palace');await has(/Usually closed/);await click(/^Tickets and booking/);await has('Check for a closure');await save('closed');
      await click('Check Tuesday, May 7');await has('08:30 – 17:00');await save('time');
      await click('Show at the ticket desk');await has(/2030年5月7日开放吗/);await click('Close');
      await click('Back');await click('Good to know');await has('Jingshan Park');await save('near');
      await click('Back');await click('Add to trip');await has('You have no saved trip for this city.');await click('Close');
      await p.evaluate(trip=>localStorage.setItem('china-atlas:trips-v2',JSON.stringify({activeId:'trip-001',items:[{name:'Beijing',trip,updatedAt:'2029-01-02T11:00:00.000Z',id:'trip-001'}]})),trip);
      await go('place/jingshan');await click('Add to trip');await has('Best fit');await save('best');
      await click('Add to day 3');await has('Undo change');assert.deepEqual((await read()).days[2].stops,['palace','jingshan']);await save('done');
      await click('Undo change');await has('Best fit');assert.deepEqual(await read(),trip);await click('Close');
      await click(/^Tickets and booking/);await click('Visit date');await click('May 9, 2030');await click('Add to trip');
      await has('Your date');await button('Add to day 5').waitFor();await save('your-date');
      await click(/All \d+ options/);await click(/Replace .*Wall/i);await save('swap');
      await click('Replace stop on day 4');await click('View day 4');await has(/Preview · Day 4/);await save('day');
      await go('place/jingshan');await button('Navigate').first().waitFor();assert.equal(await button('Add to trip').count(),0);
      await click('Navigate');await has(/Amap/);await click('Close');
      await click('Good to know');await click('View or change trip');await has('Already in this trip');await save('again');await click('Close');
      // The URL is generated entirely on this device. Only explicitly
      // selected first-stop times may leave with the public itinerary.
      const reset=async value=>p.evaluate(value=>{
        const key='china-atlas:trips-v2',store=JSON.parse(localStorage.getItem(key));
        store.items[0].trip=value;localStorage.setItem(key,JSON.stringify(store));
      },value);
      const dated=structuredClone(trip);
      dated.days[2].agent={hour:9,startTime:'10:30',original:['palace'],note:'PRIVATE-EXAMPLE'};
      await reset(dated);await go('trips');await click(/^Beijing ·/);
      await click('Trip options');await click('Share this itinerary');await has('Include planned start times');
      await save('share');await click('Show link');
      const getLink=()=>p.getByText(/^https:.*#trip=/).first().innerText();
      const untimed=decodeURIComponent(await getLink());
      assert.doesNotMatch(untimed,/PRIVATE-EXAMPLE|10:30|times/);
      await p.getByRole('checkbox',{name:'Include planned start times'}).click();
      await has(/%2210%3A30%22/);
      const timed=await getLink();
      assert.doesNotMatch(decodeURIComponent(timed),/PRIVATE-EXAMPLE/);
      await click('Close');await reset(trip);await p.goto('about:blank');
      await p.goto(timed);
      await p.getByRole('heading',{name:'Beijing',exact:true}).waitFor();
      assert.doesNotMatch(await p.locator('html').innerHTML(),/PRIVATE-EXAMPLE|10:30|2030-05-05|%2210%3A30/);
      await p.getByRole('link',{name:'Open shared trip'}).click();
      await has('1 day differs');await click('Compare plans');
      await has(/^10:30 · /);await has(/^This device · /);await save('compare-time');
      await tab('Full trip');await has('Day 6');await click('Close preview');await click('Close');
      assert.deepEqual(await read(),trip);
      const image=async title=>{
        const [job]=await Promise.all([p.waitForEvent('download'),click('Download image')]);
        assert.match(job.suggestedFilename(),/^China-Atlas-2030-.*\.png$/);
        const bytes=readFileSync(await job.path());
        assert.equal(bytes.subarray(1,4).toString(),'PNG');
        assert.equal(bytes.readUInt32BE(16),1170);
        assert.ok(bytes.readUInt32BE(20)>900&&bytes.length>26000);
        if(process.env.ATLAS_SHOTS)await job.saveAs(out+'/'+title+'-file-'+width+'.png');
      };
      await go('trips');await click(/^Beijing ·/);await click('Trip options');await click('Take your trip offline');await save('file-menu');await click(/^Day card/);
      await click('Choose a day');await click(/^Day 3 ·/);
      await has('Palace Museum');await save('beijing-card');await image('beijing');
      await click('Next card');await has(/Great Wall/);await click('Previous card');await has('Palace Museum');
      await click('More offline options');await click('Close');
      await go('journey/xj');await click('Trip options');await click('Take your trip offline');
      await button('Export preparation reminders').waitFor();await click(/^Day card/);
      await button('Download image').waitFor();await save('regional-card');await image('regional');await click('Close');
      await go('journey/fj');await click('Trip options');await click('Take your trip offline');
      const [ics]=await Promise.all([p.waitForEvent('download'),click('Export preparation reminders')]);
      assert.match(ics.suggestedFilename(),/Prep-fj-2030.*\.ics$/);
      assert.match(readFileSync(await ics.path(),'utf8'),/BEGIN:VALARM/);
      await click('Trip options');await click('Take your trip offline');await click(/^Day card/);
      await has('请核对船票上的码头');await click(/^Match your ticket/);await click(/First Pier/);
      await has('厦门第一码头');await save('ferry-card');await image('ferry');await click('Close');
      await click('Trip options');await click('Take your trip offline');await click(/^Day card/);
      await has('请核对船票上的码头');await click('Close');
      await go('place/gulangyu');await click('How to get there');await click('Match your ticket');await click(/First Pier/);await has('厦门第一码头');
      await click('Show to driver');await has(/请带我去 厦门第一码头/);await click('Close');await click('Navigate');await has('厦门第一码头');await click('Close');
      await p.evaluate(()=>localStorage.setItem('china-atlas:language','zh'));
      await p.goto(base+'place/palace/');await click(/^门票与预约/);await has('2030年5月7日');await click('参观日期');await click('2030年5月6日');await has('可能闭馆或不在开放季');await save('zh-date');
      assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
      console.log(width,'passes · dates, local visit hours, alternative day, add, undo, swap, entrance, duplicate, day preview, private and timed links, day comparison, PNG day cards');
    }catch(error){await shot(out+'/fail');console.log((await p.locator('body').innerText()).slice(-420));throw error}
    finally{await p.close()}
  }
}finally{await b.close()}
