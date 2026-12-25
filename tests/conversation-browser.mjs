import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
import {chromium,webkit} from 'playwright';
import {watchRequestIds} from './request-id-browser-fixture.mjs';
import {existsSync,mkdirSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import settings from '../src/publicConfig.json' with {type:'json'};


const wall=browserClock();
const safari=process.argv.includes('--webkit');
const base=settings.web+'/',dir=resolve('dist/github-pages'),out=resolve('dist/conversation'+(safari?'-webkit':''));
mkdirSync(out,{recursive:true});
const b=safari?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const width of [320,390,1366]){
    const p=await wall.page(b,{viewport:{width,height:width<350?680:width<=390?844:900},hasTouch:width<500,
      isMobile:safari&&width<500,serviceWorkers:'block',timezoneId:'America/Los_Angeles'});
    p.setDefaultTimeout(8000);
    const errors=[],external=[];
    const checkNewId=await watchRequestIds(p);
    const messages=[],devices=[];
    let limitCode;
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type, authorization, x-atlas-device, accept-language, X-Atlas-Providers'};
    p.on('pageerror',e=>errors.push(e.message));
    await p.route(/^https?:\/\//,async route=>{
      const req=route.request(),url=new URL(req.url());
      // No requests leave this browser context. Simulate the consent boundary,
      // then inspect the would-be model payload for personal itinerary data.
      if(url.origin===new URL(settings.cloud).origin){
        if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
        if(url.pathname==='/api/plan/status'&&req.method()==='GET')
          return route.fulfill({headers,json:planStatusFixture(req,{enabled:true})});
        if(url.pathname==='/api/language'&&req.method()==='POST'){
          assert.equal(req.headers().authorization,undefined);
          devices.push(req.headers()['x-atlas-device']);
          const body=req.postDataJSON();
          assert.deepEqual(Object.keys(body).sort(),['language','requestId','reverse','text']);
          const {requestId,...message}=body;
          assert.notEqual(requestId,devices.at(-1),'The operation ID must be independent of the installation');
          await checkNewId(requestId);
          messages.push(message);
          if(limitCode)return route.fulfill({headers,status:429,json:{code:limitCode}});
          return route.fulfill({headers,json:{translation:'测试译文'}});
        }
      }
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
      await shot(out+'/'+n);
      const clipped=await p.evaluate(()=>[...document.querySelectorAll('input,textarea,div')].filter(d=>{
        const b=d.getBoundingClientRect(),s=getComputedStyle(d);
        if(!b.width||!b.height||d.closest('[inert],[aria-hidden="true"]'))return false;
        if(d.tagName!=='DIV')return b.left< -2||b.right>innerWidth+2;
        return /auto|scroll/.test(s.overflowY)&&!(/auto|scroll/.test(s.overflowX))&&(d.scrollWidth>d.clientWidth+2||Math.abs(d.scrollLeft)>2);
      }).map(d=>[d.tagName,d.getAttribute('aria-label'),d.scrollWidth,d.clientWidth,d.scrollLeft]));
      assert.deepEqual(clipped,[],n+' clipped controls');
    },input=(name,v)=>p.getByRole('textbox',{name,exact:true}).fill(v);
   const close=()=>button('Close').last().click();
   const language=async name=>{await click('Choose language');await click(name)};
   let action='start';
   try{
    await go('toolkit');await click(/^Translate/);await has('Quick phrases · offline');await save('home');
    action='platform';await click('Transport');await click(/Which platform/);await has('填写站台');await save('platform');
    await click('Save phrase');await has('请点选回复');
    await click('填写站台');await input('站台','８a');await save('number');
    await click('确认回复');await has('8A');await has('Their reply');await save('reply');
    await click(/Change reply/);await click('Reply in Chinese · 请打字回复');await has('Your question');
    await input('Text to translate','请去服务台');await has('Offline phrase');await save('answer');
    await click('Show large');await has('Please go to the service desk.');await save('reply2');
    await close();await close();await go('toolkit');await click(/^Translate/);await click('Saved phrases');
    await language('Español');await has('¿Qué andén?');await save('spanish');
    action='payment';await click('Pagos');await p.getByText('请问收到付款了吗？',{exact:true}).last().click();
    await click('还没收到付款。');await has('Aún no hemos recibido el pago.');await save('pay');
    await close();await click('Borrar');await language('العربية');await click('الأساسيات');await p.getByText('请问多少钱？',{exact:true}).last().click();
    await click('填写金额');await click('HK$');await input('金额','١٢٫٥٠');await click('确认回复');await has('HK$12.50');await save('ar');
    action='clear';await close();await click('مسح');await language('English');
    await input('Text to translate','dianti');await has('Where is the elevator?');await save('query');
    await click(/Where is the elevator/);await has('请点选回复');await save('where');await click('请左转。');await has('Turn left.');await save('left');
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:starred-phrases-v1'))),[2]);
    assert.deepEqual(messages,[]);
    await close();await click('Clear');
    action='privacy';
    await input('Text to translate','Please use my code P98765432');
    await click('Translate');await has(/Remove private codes/);assert.deepEqual(messages,[]);
    await input('Text to translate','Please put the bag by the door');
    await click('Translate');await has('Agree');assert.deepEqual(messages,[]);
    await click('Not now');assert.deepEqual(messages,[]);
    await click('Translate');await click('Agree');await has('测试译文');
    assert.deepEqual(messages,[{language:'en',text:'Please put the bag by the door',reverse:false}]);
    await click('Show large');await click(/Reply in Chinese/);await has('Your question');
    await input('Text to translate','我会把行李放在门口');await click('Translate');
    await has('测试译文');assert.equal(await p.getByText('Agree',{exact:true}).count(),0);
    assert.deepEqual(messages.at(-1),{text:'我会把行李放在门口',language:'en',reverse:true});
    assert.equal(messages.length,2);
    const installation=await p.evaluate(()=>localStorage.getItem('china-atlas:signup-device'));
    assert.match(installation,/^[-a-zA-Z0-9_]{16,128}$/);
    assert.deepEqual(devices,[installation,installation]);
    action='translation allowance';
    await go('toolkit');await click(/^Translate/);
    await input('Text to translate','Please leave the bag beside the door');
    for(const [code,message] of [
      ['text_limit','You’ve reached today’s text translation limit. Try again after midnight UTC.'],
      ['service_limit','The service is busy. The daily service limit resets at midnight UTC.'],
      ['monthly_limit','The monthly spending limit has been reached. Try again next month.']
    ]){
      limitCode=code;
      await click('Translate');await has(message);
      assert.equal(devices.at(-1),installation);
      assert.equal(await p.getByRole('textbox',{name:'Text to translate'}).inputValue(),'Please leave the bag beside the door');
      await save(code);
    }
    assert.equal(messages.length,5);
    const stored=await p.evaluate(()=>JSON.stringify(localStorage));
    assert.doesNotMatch(stored,/P98765432|请去服务台|12\.50|put the bag|测试译文|行李放在门口/);
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    await p.close();console.log(width,'typed replies, offline packs, language changes, consent and no conversation storage passed');
   }catch(e){console.log(width,action,external);await save('fail');throw e}
 }
 // The protected overview is served separately from the public Pages export.
 // Keep it on an isolated fixture origin and intercept every request.
 for(const locale of ['en-US','zh-CN']){
   const page=await wall.page(b,{locale,serviceWorkers:'block',viewport:{width:390,height:844}});
   page.setDefaultTimeout(8000);
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const monthly={month:'2032-05',warnings:[],ceilingNano:null,costNano:null};
   const text={feature:'text',calls:2,limit:500,prompt:224,cached:128,completion:46,costNano:null};
   await page.route('**/*',route=>{
     const {pathname}=new URL(route.request().url());
     if(pathname==='/manage')return route.fulfill({path:resolve('server/admin.html')});
     if(pathname==='/manage/overview')return route.fulfill({json:{accounts:0,routes:0,companions:0,pending:0,monthly,daily:[text]}});
     if(pathname==='/manage/support')return route.fulfill({json:{rows:[],counts:[]}});
     return route.fulfill({json:[]});
   });
   await page.goto('https://admin.example/manage');
   const zh=locale==='zh-CN',budget=page.locator('#budget'),daily=page.locator('#usage');
   await budget.filter({hasText:zh?'费用未知':'Cost unknown'}).waitFor();
   assert.doesNotMatch(await budget.innerText(),/\$/);
   Object.assign(monthly,{ceilingNano:1000000,costNano:233250,estimatedNano:116625});
   Object.assign(text,{costNano:233250,estimatedNano:116625});
   await page.locator('#statRefresh').click();
   for(const panel of [budget,daily]){
     await panel.filter({hasText:zh?'按当前单价估算':'Estimated at current rates'}).waitFor();
     assert.match(await panel.innerText(),/\$0\.00023325.*\$0\.000116625/);
   }
   Object.assign(monthly,{costNano:null,pending:1,unreported:1,reservedNano:224000,estimatedReserveNano:112000});
   await page.locator('#statRefresh').click();
   await budget.filter({hasText:zh?'预留中按单次上限估算':'estimated maximum'}).waitFor();
   assert.match(await budget.innerText(),/\$0\.000224.*\$0\.000112/);
   assert.deepEqual(errors,[]);
   await page.close();
 }
}finally{await b.close()}
