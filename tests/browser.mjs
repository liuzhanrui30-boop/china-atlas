// Acceptance checks run against a local Pages export, with every external write blocked.
import { chromium } from 'playwright';
import { existsSync, statSync, mkdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { strict as assert } from 'node:assert';
import settings from '../src/publicConfig.json' with {type:'json'};

const root=settings.web+'/',dir=resolve('dist/github-pages');
const output=resolve('dist/checks');
assert.ok(existsSync(resolve(dir,'index.html')),'Run the Pages export for /china-atlas first.');
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try {
  for(const [width,height] of [[320,680],[390,844],[768,1024],[1366,900]]){
    const p=await browser.newPage({viewport:{width,height},hasTouch:width<800,timezoneId:'America/New_York',serviceWorkers:'block'});
    p.setDefaultTimeout(8000);
    const failures=[],writes=[];
    let resumeStatus;
    const statusGate=new Promise(resolve=>{resumeStatus=resolve});
    p.on('pageerror',e=>failures.push(e.message));
    await p.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(request.method()!=='GET'){writes.push(url.pathname);return route.abort()}
      if(url.href===settings.cloud+'/api/plan/status'){await statusGate;return route.fulfill({
        json:{enabled:true,accountRequired:true},headers:{'Access-Control-Allow-Origin':'*'}
      })}
      if(!url.href.startsWith(root))return route.abort();
      let file=resolve(dir,decodeURIComponent(url.pathname.slice(new URL(root).pathname.length)));
      if((file!==dir&&!file.startsWith(dir+sep))||!existsSync(file))return route.fulfill({status:404});
      if(statSync(file).isDirectory())file=resolve(file,'index.html');
      return route.fulfill({path:file});
    });
    const go=async route=>{
      await p.goto(root+route);
      await p.getByLabel('China Atlas home').waitFor();
    };
    const control=(name,role='button')=>p.getByRole(role,{name,exact:typeof name==='string'}).first();
    const click=name=>control(name).click();
    const tab=name=>control(name,'tab').click();
    const has=text=>p.getByText(text,{exact:true}).first().waitFor();
    const shot=async name=>{
      await p.waitForTimeout(180);
      const over=await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1);
      assert.ok(!over,name+' extends outside '+width+'px');
      await p.screenshot({path:resolve(output,name+'-'+width+'.png')});
    };
    await go('');await has('Classic China');await shot('map');
    assert.equal(await p.locator('path[role=button]').count(),34);
    await click('Compare routes');
    await has('Pick a second route to compare');await click('Compare with A');
    await has('Plan B');await shot('compare');
    await click('Plan A');await has('Build my itinerary');
    await click('Must-see');await click(/Palace Museum|Forbidden City/);await click('Done');
    await click('Build my itinerary');await has('Itinerary');await shot('itinerary');
    await click('Trip budget');await p.getByLabel('Admission tickets').fill('310');await click('Save budget');
    await tab('Prepare');await click('Trip options');await click('Trip budget');
    assert.equal(await p.getByLabel('Admission tickets').inputValue(),'310');
    await click('Close');const first=p.getByRole('checkbox').first();
    await first.click();await shot('checklist');
    await tab('Itinerary');await click('Take your trip offline');
    const [calendar]=await Promise.all([p.waitForEvent('download'),click('Export to calendar')]);
    assert.match(calendar.suggestedFilename(),/\.ics$/i);
    await go('trips/');await has('Itinerary');await has('Day by day');
    await tab('Assistant');await has('Try asking');await has('Connecting…');
    await click('How can I pay in China?');await has('Stay offline');
    assert.equal(await control('Allow for this chat').count(),0);
    resumeStatus();await has('Create account or sign in');
    await click('Close');await shot('assistant');
    await tab('Toolkit');await has('On the go');await shot('toolkit');
    await click(/^Translation/);await click('Transport');await click(/Please take me to this address/);
    await has('请带我去这个地址。');await shot('driver');
    await click(/Reply in Chinese/);
    const input=p.getByLabel('Text to translate');
    await input.waitFor();
    await p.waitForFunction(()=>document.activeElement?.tagName==='TEXTAREA');
    assert.equal(await input.getAttribute('placeholder'),'请在这里输入中文');
    await input.fill('请带我去这个地址。');
    await has('Offline phrase');await shot('reply');
    await click('Close');await tab('Prepare');await has('Entry requirements');await shot('prepare');
    await p.getByText('中文',{exact:true}).first().click();
    await has('行前准备');await shot('toolkit-zh');
    assert.deepEqual(failures,[]);assert.deepEqual(writes,[]);
    await p.close();
    console.log('PASS '+width+'px • map, comparison, saved trip, checklist, calendar, assistant consent, two-way offline translation, Chinese tools');
  }
} finally {await browser.close()}
