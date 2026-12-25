import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
import {chromium,webkit} from 'playwright';
import {createCityTrip} from './plan-fixture.mjs';
import {existsSync,mkdirSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import settings from '../src/publicConfig.json' with {type:'json'};

import seed from '../src/referenceRates.json' with {type:'json'};

const wall=browserClock();
const safari=process.argv.includes('--webkit');
const base=settings.web+'/',dir=resolve('dist/github-pages'),out=resolve('dist/daily'+(safari?'-webkit':''));
mkdirSync(out,{recursive:true});
const b=safari?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const width of [320,390,1366]){
    const p=await wall.page(b,{viewport:{width,height:width<350?680:width<=390?844:900},hasTouch:width<500,
      isMobile:safari&&width<500,serviceWorkers:'block',timezoneId:'America/Los_Angeles'});
    p.setDefaultTimeout(8000);
    const errors=[],external=[];
    let intercept;
    await p.addInitScript(()=>{window.outbound=[];window.open=url=>{window.outbound.push(String(url));return null}});
    const destination=async()=>new URL(await p.evaluate(()=>window.outbound.at(-1)));
    p.on('pageerror',e=>errors.push(e.message));
    await p.route(/^https?:\/\//,async route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.method()!=='GET'){external.push(url.pathname);return route.abort()}
      if(url.href===settings.cloud+'/api/support/agency'){
        assert.equal(req.headers().referer,undefined);
        assert.equal(req.headers().authorization,undefined);
        return route.fulfill({json:{agency:null},headers:{'Access-Control-Allow-Origin':'*'}});
      }
      if(url.href===settings.cloud+'/api/plan/status')return route.fulfill({json:planStatusFixture(req,{enabled:true,email:true}),
        headers:{'Access-Control-Allow-Origin':'*'}});
      if(intercept&&url.origin===new URL(settings.cloud).origin&&await intercept(route,req,url))return;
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
    const tab=name=>p.getByRole('tab',{name,exact:true}).first().click();
    const shot=async name=>{
      assert.ok(await p.evaluate(()=>document.body.scrollWidth<=window.innerWidth+1),name+' exceeds viewport');
      if(process.env.ATLAS_SHOTS||name.endsWith('fail'))await p.screenshot({path:name+'-'+width+'.png'});
    };
    const save=async n=>{
      await shot(out+'/'+n);
      const clipped=await p.evaluate(()=>[...document.querySelectorAll('input,textarea,div')].filter(d=>{
        const b=d.getBoundingClientRect(),s=getComputedStyle(d);
        if(!b.width||!b.height||d.closest('[inert],[aria-hidden="true"]'))return false;
        if(d.tagName!=='DIV')return b.left< -2||b.right>innerWidth+2;
        return /auto|scroll/.test(s.overflowY)&&!(/auto|scroll/.test(s.overflowX))&&(d.scrollWidth>d.clientWidth+2||Math.abs(d.scrollLeft)>2);
      }).map(d=>[d.tagName,d.getAttribute('aria-label'),d.scrollWidth,d.clientWidth,d.scrollLeft]));
      assert.deepEqual(clipped,[],n+' clipped controls');
    },input=(name,v)=>p.getByRole('textbox',{name,exact:true}).fill(v);
    let action='today';
    try{
      const fixed=async(date,time)=>{await wall.set(date+'T'+time+':00+08:00');await p.reload()};
      await go('plan');await createCityTrip(p);await has('Day by day');
      const trip=await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items[0].trip);
      const day=trip.days[1];
      assert.equal(day.city,'beijing');
      await fixed(day.date,'09:32');await click('Trip options');await click('Today');await has('09:32');await has('Mark visited');await save('out');
      await click('Choose day');await has('Choose day');await save('dates');await click('Close');
      await click('Next day');await has('Back to today');await save('preview');await click('Back to today');await has('09:32');
      await click('Mark visited');await has('Undo last visit');await save('recorded');await click('Undo last visit');await has('Mark visited');
      await click('Add hotel address');await input('Hotel name and address in Chinese','北京朝阳区 · 测试酒店');await click('Save hotel address');
      await click('Navigate');await tab('Hotel');await has(/shares your saved hotel/);await save('nav');await click('Close');
      await click('Add reservation');await has('Start time');await input('Reservation title','Train G121 to Xi’an');
      await click('Find a station or airport');await input('Find a station or airport','Beijingxi');await click(/北京西站/);
      await click('Use this place');assert.equal(await p.getByRole('textbox',{name:'Reservation title'}).inputValue(),'Train G121 to Xi’an');
      assert.equal(await p.getByRole('textbox',{name:'Place or meeting point'}).inputValue(),'北京西站');
      await input('Start time','1000');await input('Place or meeting point','北京西站 · 北广场');await click('Save reservation');await has('Train G121 to Xi’an');await click('Close');
      await has('See planned stop');await has(/In 28 min/);await p.getByText('09:32',{exact:true}).scrollIntoViewIfNeeded();await save('train');await click('See planned stop');await has('Mark visited');
      await click(/In 28 min/);await has('See planned stop');await click('Show to driver');await has(/请带我去/);await save('taxi');await click('Close');
      await fixed(day.date,'18:15');await click('Trip options');await click('Today');await has('18:15');await save('sunset');
      await fixed(day.date,'21:46');await click('Trip options');await click('Today');await has('21:46');await has('Back to the hotel');await save('night');
      await click(/Review earlier visits/);await has('Earlier in your plan');await has(/The planned time has passed/);
      await click('Next earlier visit');await has('Back to current plan');await click('Back to current plan');await has('Back to the hotel');
      action='region';
      await go('journey/yn');await click('Save to Trips');await has('View trips');
      const start=await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:region-plans-v1')).yn.plan.start);
      assert.equal(start,'2027-01-23'); // Stone Forest on Sunday, the indoor alternative is open.
      const date=new Date(Date.parse(start)+86400000).toISOString().slice(0,10);
      await go('trips');await fixed(date,'06:49');await click(/^Yunnan ·/);await click(/^Open today/);await has('06:49');await has('Mark visited');await save('yn');
      await click('Mark visited');await has('Undo last visit');await p.reload();await click(/^Open today/);await has('Undo last visit');await save('ynDone');
      await click('Undo last visit');await has('Mark visited');
      await click('Next day');await has(/Kunming → Dali/);await save('transfer');
      await click('Day details');await has('Pack and check out');await has('Luggage');await has('At the station');await save('detail');await click('Close');
      action='forecast';
      const requests=[];
      let stamp;
      intercept=async(route,req,url)=>{
        if(!url.pathname.includes('/api/weather'))return false;
        requests.push(url.search);
        const date=i=>new Date(stamp+86400000*i).toISOString().slice(0,10);
        await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},status:requests.length===2?503:200,json:{checked:stamp,stale:false,days:
          Array.from({length:9},(_,i)=>({date:date(i),from:8,to:20,mm:8.2,low:7,high:14,periods:[{from:8,to:14,mm:8},{from:14,to:20,mm:.2}]}))}});
        return true;
      };

      const common=/^Day [0-9]+.*Stone Forest/;
      const openVisit=async id=>{await p.getByTestId('day-item-visit:'+id).click();await p.getByTestId('day-item-details').waitFor()};
      await go('journey/yn');
      stamp=Date.parse(start+'T04:20:00Z');
      await wall.set(stamp);
      await p.reload();await click(common);await openVisit('yn2');await has('Check weather');await save('day');await click('Check weather');
      await has('Preview change');await has(/Precipitation 8.2 mm/);
      await button('Use Fahrenheit').scrollIntoViewIfNeeded();await save('forecast');await click('Use Fahrenheit');await has(/57°F/);
      await click('Preview change');await has('Apply to draft');await button('Apply to draft').scrollIntoViewIfNeeded();await save('change');await click('Keep original');
      await click('Close');await click(/^Day [0-9]+.*Erhai/);await openVisit('yn1');await click('Check weather');await has(/No daytime forecast/);await click('Indoor alternative');await has('Find place');
      assert.equal(await button('Preview change').count(),0);await button('Find place').scrollIntoViewIfNeeded();await save('different');await click('Find place');await has(/Amap/);
      await click('Close');await click('Close');await click(common);await openVisit('yn2');await click('Indoor alternative');await click('Preview change');await click('Apply to draft');await has('Update trip');await save('draft');
      await p.reload();await click(common);await click('Add reservation');await has('Start time');
      await p.getByRole('textbox',{name:'Reservation title'}).fill('Meet at park');await p.getByRole('textbox',{name:'Start time'}).fill('1400');await click('Save reservation');
      await has('Meet at park');await click('Close');await openVisit('yn2');await click('Check weather');await has(/A reservation or confirmed/);assert.equal(await button('Preview change').count(),0);
      await p.getByText(/A reservation or confirmed/).scrollIntoViewIfNeeded();await save('protected');
      assert.deepEqual(requests,['?city=stop-yn2','?city=stop-yn1','?city=stop-yn2']);

      action='Monday closure in Kunming';
      // The same journey URL restores its open day from history, independently
      // of localStorage. Leave the protected visit before starting a fresh trip.
      await p.goBack();
      await p.getByTestId('day-page-1').waitFor({state:'detached'});
      assert.equal(await p.evaluate(()=>history.state?.atlasDay),undefined);
      await p.evaluate(()=>localStorage.clear());
      await wall.set('2027-01-10T04:20:00Z');
      await go('journey/yn');
      assert.equal(await p.evaluate(()=>localStorage.getItem('china-atlas:region-plans-v1')),null);
      await click('Save to Trips');await has('View trips');
      const mondayPlan=await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:region-plans-v1')).yn.plan);
      assert.equal(mondayPlan.start,'2027-01-24');
      requests.length=0;
      stamp=Date.parse(mondayPlan.start+'T04:20:00Z');
      await wall.set(stamp);
      await p.reload();await click(common);await openVisit('yn2');await click('Check weather');
      await has(/Precipitation 8.2 mm/);await has(/Usually closed on Mondays/);
      await has('The change may clash with a closure or seasonal restriction. Verify before you go.');
      assert.equal(await button('Preview change').count(),0);
      assert.deepEqual(requests,['?city=stop-yn2']);
      await save('monday-closed');
      await wall.set(start+'T04:20:00Z');

      action='spending';
      const txt=()=>p.locator('body').innerText();
      const open=async()=>{await click('Trip options');await click('Trip budget');await tab('Spending')};
      await p.evaluate(()=>localStorage.clear());
      await go('plan');await createCityTrip(p);await click('Trip options');await click('Trip budget');await click('Show in my currency');
      await click('USD');await click('Use USD');await click('One more traveller');await click('Save budget');
      await open();await has('Add expense');await save('empty');
      await click('Set spending limit');await input('Spending limit','90');await save('limit');await click('Save limit');
      await has('Left ¥90');await click('Add expense');await save('form');
      await input('Expense amount','80,20');await input('Expense label','Noodles');await click('Save expense');
      await has('Left ¥9.80');await has('Noodles');await save('added');
      await click('Add expense');await click('Transport');await input('Expense amount','25.50');await click(/Paid by Traveller/);
      await button('Traveller 2').first().click();await save('party');await click('Payer only');await click('Done');await click('Save expense');
      await has('Over by ¥15.70');await click('By category');await save('distribution');await click('Split costs');
      await has('Traveller 2 pays Traveller 1');await has('40.10');await save('split');await click('Close');
      await click('Add expense');await click('Tickets');await click('USD');await input('Expense amount','15.50');await has(/About ¥/);
      await input('Equivalent in ¥','102.35');await input('Expense label','Opera');await save('dollars');await click('Save expense');await has('208.05');
      await click('Close');await p.reload();await open();await has('208.05');await save('reload');
      await click(/Opera/);await input('Expense label','Opera night');await click('Save expense');await has('208.05');
      await click(/Opera night/);await click('Delete expense');await has('Delete this expense?');await click('Delete expense');await has('105.70');
      await click('Close');await go('journey/mo');await click('Save to Trips');await has('View trips');await click('View trips');
      await click(/^Macao ·/);await click('Trip options');await click('Spending');await has('Total spent · MOP$');assert.ok(!(await txt()).includes('Noodles'));
      await click('Add expense');await input('Expense amount','65');await input('Expense label','Egg tarts');await click('Save expense');await has('Egg tarts');await save('macau');await click('Close');
      await go('journey/mo');await click('Trip options');await click('Spending');await has('Egg tarts');await click('Close');
      await go('trips');await click(/Beijing → Xi’an → Shanghai/);await open();await has('Noodles');
      assert.ok(!(await txt()).includes('Egg tarts'));
      await p.evaluate(()=>localStorage.clear());
      action='currency';
      requests.length=0;
      intercept=async(route,req,url)=>{
        if(!url.href.includes('/api/rates'))return false;
        requests.push([req.method(),url.search,req.postData()]);
        await route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},status:requests.length>1?503:200,json:{...seed,stale:false}});
        return true;
      };
      await go('plan');await createCityTrip(p);await click('Trip options');await click('Trip budget');await save('before');
      await click('Show in my currency');await has('Local prices only');await save('pick');await click('USD');
      await click('Update rates');await has(/Checked the latest published table/);await save('currency');
      await click('Use USD');await has(/≈ USD /);await save('budget');await click('Close');
      await go('assistant');await click('Browse routes');await click('Nature');await click('One more traveller');await click(/^Budget/);
      await input('Group maximum in USD','1500');await save('cap');await click('Find my route');
      await has('Your shortlist');await has(/≈ USD /);await save('shortlist');await click('Close');
      await go('toolkit');await click('Currency converter');await has('Everyday prices in China');await save('tool');
      await input('USD Amount','300.50');await save('reverse');
      const actual=await p.getByRole('textbox',{name:'¥ Amount'}).inputValue();
      assert.equal(actual,(300.50*seed.units.CNY/seed.units.USD).toFixed(2));
      await click('Convert to · USD');await input('Find a currency','JPY');await click('JPY');await input('¥ Amount','1.25');await save('jpy');
      await click('Update rates');await has(/Couldn’t update/);await save('offline');
      await click('Local currency · ¥');await click(/^MOP\$ ·/);await has('Set a rate');await click('Set a rate');
      await input('Custom rate','0');await click('Use JPY');await has(/Enter a positive/);
      await input('Custom rate','0,05');await click('Use JPY');await has(/Using a rate saved/);
      await input('MOP$ Amount','100');assert.equal(await p.getByRole('textbox',{name:'JPY Amount'}).inputValue(),'2000.00');
      await save('manual');await go('journey/mo');await has(/≈ JPY /);await save('macau');
      await go('trips');await click(/^Beijing → Xi’an → Shanghai/);await click('Trip options');await click('Trip budget');await has(/≈ JPY /);await save('after');
      assert.deepEqual(requests,[['GET','',null],['GET','',null]]);
      action='transport';
      await go('toolkit');await click('All tools');await click('Stations & airports');await input('Find a station or airport','PVG T2');
      await click(/^PVG · Shanghai Pudong/);await has('上海浦东机场 T2航站楼');await save('flight');
      await input('Terminal','23');assert.ok(await button('Navigate').isDisabled());
      await input('Terminal','T2');await click('Show to driver');await has('上海浦东机场 T2航站楼');await click('Close');
      await click('Change place');await input('Find a station or airport','Nanjing');await has(/Nanjing · Jiangsu/);await has(/Nanjing · Fujian/);
      await click(/南靖站/);await has(/share the spelling/);await click('Close');
      await go('journey/fj');await tab('Map');await click(/^Map stop 1/);await click('Directions');
      await click('Match your ticket');await save('piers');await click(/厦门第一码头/);
      await click('Show to driver');await has('厦门第一码头');await click('Close');
      await tab('Walk');await click(/^Amap/);assert.equal((await destination()).searchParams.get('keyword'),'厦门第一码头');
      await click('Apple Maps');assert.equal((await destination()).searchParams.get('mode'),'walking');
      assert.equal((await destination()).searchParams.get('destination'),'厦门第一码头');
      await click('Google Maps');assert.equal((await destination()).searchParams.get('destination'),'厦门第一码头');
      await click('Close');await click('Directions');await has('厦门东渡客运码头');
      assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
      await p.close();
      console.log('PASS',width,'China clock, planning windows, overnight wallet, weather, spending, currency, transport and map links');
    }catch(e){await save('fail');console.error(width,action,errors);throw e}
  }
}finally{await b.close()}
