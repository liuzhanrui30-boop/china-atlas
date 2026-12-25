import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
import {chromium,webkit} from 'playwright';
import {createCityTrip} from './plan-fixture.mjs';
import {existsSync,mkdirSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import settings from '../src/publicConfig.json' with {type:'json'};

const wall=browserClock();
const safari=process.argv.includes('--webkit');
const base=settings.web+'/',dir=resolve('dist/github-pages'),out=resolve('dist/reservations'+(safari?'-webkit':''));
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
      if(req.method()!=='GET'){external.push(url.pathname);return route.abort()}
      if(url.href===settings.cloud+'/api/plan/status')return route.fulfill({json:planStatusFixture(req,{enabled:true,email:true}),
        headers:{'Access-Control-Allow-Origin':'*'}});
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
    const txt=()=>p.locator('body').innerText();
    const shot=async name=>{
      assert.ok(await p.evaluate(()=>document.body.scrollWidth<=window.innerWidth+1),name+' exceeds viewport');
      if(process.env.ATLAS_SHOTS||name.endsWith('fail'))await p.screenshot({path:name+'-'+width+'.png'});
    };
    const save=name=>shot(out+'/'+name),input=(name,v)=>p.getByRole('textbox',{name,exact:true}).fill(v);
    let action='start';
    try{
      await go('plan');await createCityTrip(p);await has('Day by day');await save('start');
      await click('Trip options');await click('Reservations');await has('No reservations yet');await save('empty');action='add';
      await click('Add reservation');await has('Start time');await save('new');
      await input('Reservation title','G121 · Beijing to Xi’an');await input('Start time','930');await input('End (optional)','1:40 pm');
      await input('Place or meeting point','北京西站 · 北广场');
      await click('Save reservation');await has('Up next');await save('next');
      const entry=/G121/;
      await click(entry);await has('Reservation details');await save('detail');
      await click('Show place');await has('Copy place');await save('place');
      await click('Close');await has('Reservation details');await click('All reservations');action='overlap';
      await click('Add reservation');await click('Entry');await input('Reservation title','Palace Museum');await input('Start time','1100');
      await has(/Overlaps with/);await click('Save reservation');await has(/Some times overlap/);await save('conflict');
      assert.equal(await button(/Palace Museum/).count(),1);await click(/Palace Museum/);await click('Edit reservation');await click('Next day');await click('Save reservation');await has('Up next');
      assert.ok(!(await txt()).includes('Some times overlap'));
      await click('Close');await save('updated');action='reload';
      await p.reload();await has('Day by day');await click('Trip options');await click('Reservations');await has('Up next');
      await click(entry);await click('Mark as done');await has(/Past & done/);await save('done');
      await click(entry);await click('Remove reservation');await click('Remove from device');await has('Up next');await click('Close');
      action='region';await go('journey/yn');await click('Save to Trips');await has('View trips');await click('Trip options');await click('Reservations');await has('No reservations yet');
      await click('Add reservation');await click('Flight');await input('Reservation title','Kunming · Flight');await input('Start time','2310');await input('End (optional)','140');
      await click('Save reservation');await has(/Confirm the next day/);await p.getByRole('checkbox',{name:/Ends the next day/}).click();await click('Save reservation');
      await has('Up next');await save('region');await click('Close');await click('View trips');await has('New trip');await save('hub');await click(/^Yunnan ·/);
      await click('Trip options');await click('Reservations');await has('Up next');assert.ok(!(await txt()).includes('Palace Museum'));
      await click('Close');await click('View trips');await click(/Beijing → Xi’an → Shanghai/);await has('Day by day');await click('Trip options');await click('Reservations');
      await has('Palace Museum');assert.ok(!(await txt()).includes('Kunming · Flight'));
      assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
      await p.close();
      console.log('PASS',width,'reservations, accessibility, offline storage, overlap, midnight and trip switch')
    }catch(e){await save('fail');console.error(width,action,errors);throw e}
  }
}finally{await b.close()}
