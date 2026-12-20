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
    let resumeStatus,failPhoto=true;
    const photoId='11111111-1111-4111-8111-111111111111';
    const gallery=settings.cloud+'/public/media';
    const cors={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'};
    const statusGate=new Promise(resolve=>{resumeStatus=resolve});
    p.on('pageerror',e=>failures.push(e.message));
    await p.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(request.method()!=='GET'){writes.push(url.pathname);return route.abort()}
      if(url.href===settings.cloud+'/api/plan/status'){await statusGate;return route.fulfill({
        json:{enabled:true,accountRequired:true},headers:{'Access-Control-Allow-Origin':'*'}
      })}
      if(url.href===gallery)return route.fulfill({headers:cors,json:[
        {id:photoId,kind:'photo',city:'Beijing',author:'Test author',title:'Remote test image'}
      ]});
      if(url.origin+url.pathname===gallery+'/'+photoId)return failPhoto?route.fulfill({status:503,headers:cors}):
        route.fulfill({path:resolve('assets/beijing.jpg'),headers:cors});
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
    await click('Trip budget');
    await click('One more traveler');await click('Travelers & discounts');await click('+ Children');
    await click('Cost breakdown');await has('Shared');await has('Personal costs · group');await shot('budget');
    await click('Cost breakdown');await p.getByLabel('Admission tickets').fill('310');await click('Save budget');
    await tab('Prepare');await click('Trip options');await click('Trip budget');
    await has('Children');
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
    await p.getByText(/Up to 20 free model calls/).first().waitFor();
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
    await click(/^Entry requirements/);await has('Macao Tourism Office');await has('Bureau of Consular Affairs');
    await click('Transit stop');await has('Macao Public Security Police');await click('Close');
    await p.getByText('中文',{exact:true}).first().click();
    await has('行前准备');await shot('toolkit-zh');
    await has('支付与手机上网');
    await p.getByText('支付与手机上网',{exact:true}).first().click();
    await has('在店内付款');await tab('手机上网');await has('抵达后联网');
    await click('关闭');await p.getByText('旅行相册',{exact:true}).first().click();
    const waitImages=async count=>p.waitForFunction(expected=>{
      const boxes=[...document.querySelectorAll('[data-testid="journal-image"]')];
      return boxes.length===expected&&boxes.every(box=>{
        const image=box.querySelector('img');
        return image&&image.complete&&image.naturalWidth>0&&image.naturalHeight>0;
      });
    },count);
    const retry=p.getByText(/^(Retry photo|重试这张照片)$/).first();
    await retry.waitFor();failPhoto=false;await retry.click();
    // 18 city images, a film poster and one remote fixture.
    await waitImages(20);await shot('journals');
    await p.getByText('Remote test image',{exact:true}).click();await waitImages(21);
    await p.getByRole('button',{name:/^(Close|关闭)$/}).first().click();
    const refresh=p.getByText(/^(Refresh gallery|刷新相册)$/).first();
    failPhoto=true;await refresh.click();await retry.waitFor();
    failPhoto=false;await refresh.click();await waitImages(20);
    await go('city/beijing/');await tab('美食');await has('大众点评');
    await click('给司机看');await has('请带我去北京市东城区前门大街附近，谢谢！');await click('关闭');
    await tab('住宿');await tab('舒适');await has('Novotel Beijing Peace');
    await tab('高端');await has('The Peninsula Beijing');
    await click('不限星级搜全城');await has('恢复推荐区域');await shot('stay');
    assert.deepEqual(failures,[]);assert.deepEqual(writes,[]);
    await p.close();
    console.log('PASS '+width+'px • map, comparison, saved trip, checklist, calendar, assistant consent, two-way offline translation, Chinese tools, SIM, gallery and retry, dining, hotel tiers');
  }
} finally {await browser.close()}
