import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock,passStart} from './browser-clock.mjs';
import {signedHelper,signedHelperVisit,exerciseHelper,exerciseSignIn,checkHelperCopy,passShots} from './helper-browser-fixture.mjs';
import {chromium,webkit} from 'playwright';
import {createCityTrip} from './plan-fixture.mjs';
import {existsSync,mkdirSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import settings from '../src/publicConfig.json' with {type:'json'};


const wall=browserClock();
const safari=process.argv.includes('--webkit');
const base=settings.web+'/',dir=resolve('dist/github-pages'),out=resolve('dist/assistant'+(safari?'-webkit':''));
checkHelperCopy(dir);
mkdirSync(out,{recursive:true});
const b=safari?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const width of [320,390,430,1366]){
    const p=await wall.page(b,{viewport:{width,height:width<350?680:width<=390?844:900},hasTouch:width<500,
      isMobile:safari&&width<500,serviceWorkers:'block',timezoneId:'America/Los_Angeles'});
    p.setDefaultTimeout(8000);
    const errors=[],external=[];
    const messages=[],weather=[],reports=[];
    let limitCode,enabled=true;
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type, X-Atlas-Providers'};
    p.on('pageerror',e=>errors.push(e.message));
    await p.route(/^https?:\/\//,async route=>{
      const req=route.request(),url=new URL(req.url());
      // No requests leave this browser context. Simulate the consent boundary,
      // then inspect the would-be model payload for personal itinerary data.
      if(url.origin===new URL(settings.cloud).origin){
        if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
        if(url.pathname==='/api/plan/status'&&req.method()==='GET')
          return route.fulfill({headers,json:planStatusFixture(req)});
        if(url.pathname==='/api/support'&&req.method()==='POST'){
          reports.push(req.postDataJSON());
          assert.equal(req.headers().referer,undefined);
          return route.fulfill({headers,json:reports.length===1?{}:{receipt:'e'.repeat(64)}});
        }
        if(url.pathname==='/api/plan'&&req.method()==='POST'){
          messages.push(req.postDataJSON());
          if(limitCode)return route.fulfill({headers,status:limitCode==='sign_in_required'?403:429,json:{code:limitCode}});
          const {trip,messages:history}=messages.at(-1);
          if(history.at(-1).content==='Slow down my saved trip'){
            assert.equal(trip.kind,'city');
            assert.ok(trip.lockedDates.length);
            assert.ok(!/G8881|测试酒店|北京西站|Mock lunch|booking|note|address/i.test(JSON.stringify(trip)));
            return route.fulfill({headers,json:{content:'A slower pace is proposed.',proposal:{
              trip:{...trip,plan:{...trip.plan,pace:'Relaxed'}},changes:['Pace · Balanced → Relaxed']}}});
          }
          return route.fulfill({headers,json:{content:'Assistant fixture received.'}});
        }
        if(url.pathname==='/api/weather'&&req.method()==='GET'){
          weather.push(url.search);
          const checked=await p.evaluate(()=>Date.now());
          const date=i=>new Date(checked+86400000*i+8*3600000).toISOString().slice(0,10);
          return route.fulfill({headers,json:{checked,days:Array.from({length:4},(_,i)=>({
            date:date(i),from:8,to:20,mm:8.2,low:7+i,high:14+i,periods:[{from:8,to:14,mm:8},{from:14,to:20,mm:.2}]
          })),stale:false}});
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
    const gone=name=>p.getByText(name,{exact:true}).first().waitFor({state:'detached'}); // Sheets take a moment to slide away.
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
   const ask=async s=>{await input('Your trip or question',s);await click('Send')};
   const txt=()=>p.locator('body').innerText();
   let action='fresh';
   try{
     await go('');const release=await signedHelperVisit(p,()=>enabled,false);
     await go('assistant');await has('Try asking');await save('fresh');
     await ask('Where is my hotel?');await has('No saved trip yet');await save('empty');await click('Close');
     await ask('How do I get to Beijing South Station?');await click(/北京南站/);await has('北京南站');await save('search');await click('Show to driver');await has('北京南站');await click('Close');await click('Navigate');await has('北京南站');await click('Close');await click('Close');
     action='weather';
     await ask('Will it rain in Shanghai tomorrow?');await has('Check weather');assert.deepEqual(weather,[]);
     await click('Check weather');await has(/15°C/);await tab('Today');await has('Check weather');
     assert.ok(!(await txt()).includes('15°C'));await click('Check weather');await has(/14°C/);
     await click('Close');assert.deepEqual(weather,['?city=shanghai']); // Reuse the same forecast table for both dates.
     action='before flight';await go('plan');await createCityTrip(p);await has('Day by day');
     const trip=await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items[0].trip);
     await go('assistant');await has('Try asking');await save('planned');
     await ask('weather');await has('Trip weather');await save('weather');await click('Close');
     const fixed=async(date,time)=>{await wall.set(date+'T'+time+':00+08:00');await p.reload();await has('Try asking')};
     await fixed(trip.days[1].date,'09:32');await click('Travel tools');await has('My hotel');await save('tools');await click('Close');
     await ask("What's my next stop?");await has('Open today');await save('brief');await click('Open today');await has('Add reservation');
     await click('Add hotel address');await input('Hotel name and address in Chinese','测试酒店九号');await click('Save hotel address');
     await click('Add reservation');await has('Start time');await input('Reservation title','G8881 private');
     await input('Start time','1000');await input('Place or meeting point','北京西站');await click('Save reservation');await has('G8881 private');await click('Close');
     action='current';await go('assistant');await has('Try asking');await save('current');
     await ask("What's next?");await has('G8881 private');await save('priority');await click('Navigate');await has('北京西站');await click('Close');await click('Close');
     await ask('Where is my hotel?');await has('测试酒店九号');await save('hotel');await click('Close');
     await ask('How much have I spent?');await click('Add expense');await input('Expense amount','80,20');await input('Expense label','Mock lunch');await click('Save expense');
     await has('Mock lunch');await save('spent');await click('Close');await gone('Mock lunch');
     assert.ok(!/G8881|测试酒店|Mock lunch/.test(await txt()));
     await ask('When is my next train?');await has('G8881 private');await has('Edit reservation');await click('Close');
     await ask('What time is my flight?');await has(/No upcoming flight saved for this trip/);await click('Close');
     action='model consent boundary';
     await ask('What is a typical local breakfast?');await has('Agree');assert.equal(messages.length,0);
     await click('Agree');await has('Assistant fixture received.');
     assert.deepEqual(messages[0].messages,[{role:'user',content:'What is a typical local breakfast?'}]);
     await ask('My reservations');await has('G8881 private');await click('Close');
     await ask('Is the tea sweet?');await p.getByText('Assistant fixture received.',{exact:true}).nth(1).waitFor();
     assert.equal(messages.length,2);
     assert.equal(await button('Report this answer').count(),2);
     await button('Report this answer').last().click();
     assert.equal(await button('Send report').isDisabled(),true);
     await click('Inaccurate');await click('Send report');
     await has(/Couldn’t confirm delivery/);
     assert.equal(await p.getByText('Report sent to support.').count(),0);
     await click('Send report');await has('Report sent to support.');await click('Close');
     assert.deepEqual(reports,Array(2).fill({answer:'Assistant fixture received.',reason:'inaccurate'}));
     assert.equal(messages.length,2);
     assert.ok(!/G8881|测试酒店|北京西站|Mock lunch|my reservations|what time is my flight|spending|hotel address|beijing south/i.test(JSON.stringify(messages)));
     action='account and service limits';
     for(const [code,message] of [
       ['busy','The service is busy. Try again later.'],
       ['fair_use','You’ve reached today’s question limit. Try again after midnight UTC.'],
       ['service_limit','The service is busy. The daily service limit resets at midnight UTC.'],
       ['monthly_limit','The monthly spending limit has been reached. Try again next month.']
     ]){
       limitCode=code;
       await ask('Which tea is mild?');
       await has(message);
       assert.equal(await p.getByRole('textbox',{name:'Your trip or question'}).inputValue(),'Which tea is mild?');
       assert.equal(await button('Report this answer').count(),2);
     }
     limitCode=undefined;
     assert.equal(messages.length,6);
     limitCode='sign_in_required';
     await ask('Which tea is mild?');await has('Sign in to ask');
     assert.equal(await p.getByRole('textbox',{name:'Your trip or question'}).inputValue(),'Which tea is mild?');
     assert.equal(messages.length,7);
     limitCode=undefined;
     const savedTrip=()=>p.evaluate(()=>localStorage.getItem('china-atlas:trips-v2'));
     const original=await savedTrip();
     await ask('Slow down my saved trip');await has('A slower pace is proposed.');
     await ask('Tell me about day 2');await p.getByText('Assistant fixture received.',{exact:true}).nth(2).waitFor();
     assert.equal(messages.at(-1).trip.plan.pace,'Relaxed');
     assert.equal(await savedTrip(),original);
     await go('trips');await click(/^Beijing → Xi’an → Shanghai/);await click('Trip options');await click('Trip budget');await tab('Spending');await has('Mock lunch');await click('Close');
     action='region';await go('journey/mo');await click('Save to Trips');await has('View trips');await click('View trips');
     await go('assistant');await has('Try asking');await click('Travel tools');await click('Spending');
     await has('Total spent · MOP$');assert.ok(!(await txt()).includes('Mock lunch'));await click('Close');
     await ask('My bookings');await has('Add reservation');assert.ok(!(await txt()).includes('G8881'));await click('Close');
     await click('Travel tools');await click('Switch trip');await save('picker');await click('Close');
     const tabSession='china-atlas.signin.tab.v1';
     const savedSession=await p.evaluate(k=>sessionStorage.getItem(k),tabSession);
     assert.ok(savedSession);
     await click('Account and settings');await click('Settings');await click('Withdraw consent');await click('Close');
     await ask('Read day 2');await click('Not now');
     assert.equal(messages.length,9);await click('Send');await click('Agree');
     await has('Assistant fixture received.');assert.equal(messages.at(-1).trip.kind,'region');
     assert.equal(messages.at(-1).trip.plan.id,'mo');
     // Withdrawal clears the stored key. Restore the fixture's tab session for the offline reload.
     assert.equal(await p.evaluate(k=>sessionStorage.getItem(k),tabSession),null);
     await p.evaluate(([k,value])=>sessionStorage.setItem(k,value),[tabSession,savedSession]);
     enabled=false;
     await Promise.all([
       p.waitForEvent('requestfailed',r=>r.method()==='POST'&&r.url()===settings.cloud+'/api/sync'&&r.postDataJSON().action==='read'),
       go('assistant')
     ]);
     await has('No connection. Your trip and guides are available offline.');
     await has('About this trip');await button('Travel tools').waitFor();
     for(const question of ['Where is my hotel?','When is my next train?','How much have I spent?'])await button(question).waitFor();
     assert.equal(await p.getByText('Try asking',{exact:true}).count(),0);await input('Your trip or question','Plan four days in Chengdu');assert.ok(await button('Send').isDisabled());
     assert.equal(await p.getByRole('textbox',{name:'Your trip or question'}).inputValue(),'Plan four days in Chengdu');assert.equal(messages.length,10);
     assert.equal(await button('Report this answer').count(),0);
     await ask('My bookings');await has('Add reservation');await click('Close');
     enabled=true;
     await p.evaluate(()=>window.dispatchEvent(new Event('online')));
     await has('AI-generated answers can be wrong. Check tickets and opening hours.');
     await release();
     // Status intentionally keeps reporting five left. Admission has newer information.
     for(const zh of [false,true]){
       const t=(en,cn)=>zh?cn:en;
       await p.evaluate(lang=>localStorage.setItem('china-atlas:language',lang),zh?'zh':'en');
       const field=p.getByRole('textbox',{name:t('Your trip or question','行程或问题'),exact:true});
       const title=t('Trip passes are sold in the Android app.','旅行通行证在安卓应用中出售。');
       const used=t('Free questions used','免费提问次数已用完');
       const membership=t('Membership','会员'),close=()=>button(t('Close','关闭')).last().click();
       const question=t('  Which tea is mild?  ','  哪种茶比较清淡？  ');
       const send=()=>click(t('Send','发送'));
       const report=button(t('Report this answer','举报此回答'));
       for(const member of [false,true]){
         action='server-only free limit · '+(member?'member':'free')+' · '+(zh?'zh':'en');
         const releaseSession=await signedHelper(p,()=>true,member);
         await go('assistant');await has(t('Try asking','可以这样问'));
         await has(t('AI-generated answers can be wrong. Check tickets and opening hours.','回答由 AI 生成，可能有误。请核对门票和开放时间。'));
         assert.equal(await button(membership).count(),0);
         limitCode=undefined;
         for(let i=0;i<2;i++){
           await field.fill(t('What is a local breakfast?','当地早餐吃什么？'));
           await send();await report.nth(i).waitFor();
         }
         if(zh&&!member)for(const [code,message] of [
           ['fair_use','今天的提问已达上限。请在 UTC 零点后重试。'],
           ['service_limit','服务繁忙。每日服务额度将在 UTC 零点重置。'],
           ['monthly_limit','本月服务预算已达上限。请下月再试。'],
           ['busy','服务繁忙，请稍后重试。']
         ]){
           limitCode=code;
           await field.fill(question);await send();await has(message);
           assert.equal(await field.inputValue(),question);
           assert.equal(await report.count(),2);
         }
         limitCode='free_limit';
         const before=messages.length;
         await field.fill(question);await send();
         if(member){
           await has(t('The service is busy. Try again later.','服务繁忙，请稍后重试。'));
           assert.equal(await button(membership).count(),0);
           assert.ok(!(await txt()).includes(used));
         }else{
           await has(title);await close();await gone(title);
           await has(used);await button(membership).waitFor();
           assert.equal(await p.getByText(used,{exact:true}).count(),1);
           assert.doesNotMatch(await txt(),/free questions? left|还可免费提问/);
           assert.equal(await field.inputValue(),question);
           await click(membership);await has(title);await close();await gone(title);
           await send();await has(title);await close();await gone(title);
           await has(used);
         }
         assert.equal(messages.length,before+1);
         assert.equal(await field.inputValue(),question);
         assert.equal(await report.count(),2);
         assert.doesNotMatch(await txt(),/used all five free questions|五次免费提问已用完|Membership is available|请在安卓应用中开通会员|Trip passes are sold|旅行通行证在安卓应用中出售/);
         await releaseSession();
       }
     }
     limitCode=undefined;
     await p.evaluate(()=>localStorage.setItem('china-atlas:language','en'));
     action='sign-in, consent, five questions, apply and undo, membership, settings';
     const captures=new Set();
     await wall.set(passStart);
     await exerciseHelper(p,{shot:async(name,ready)=>{await ready.waitFor();await save(name);captures.add(name)}});
     for(const name of passShots)assert.ok(captures.has('M1-'+name),'Missing pass check '+name);
     if(width===390){
       action='Chinese membership limits and fallback at normal and large text';
       await p.evaluate(()=>localStorage.setItem('china-atlas:language','zh'));
       await exerciseHelper(p,{zh:true,playOnly:true});
     }
     action='S2 email, slow Google, expiry, reauthentication and private-key linking';
     for(const zh of [false,true])await exerciseSignIn(p,{zh,shot:async(name,ready)=>{
       await ready.waitFor();await save(name+(zh?'-zh':'-en'));
     }});
     assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
     await p.close();console.log(width,'personal assistant, local data separation, weather and privacy passed');
   }catch(e){console.log(width,action,external);await save('fail');throw e}
 }
}finally{await b.close()}
