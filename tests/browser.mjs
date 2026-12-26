import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
import {openSignInPage,stubGoogleButton} from './google-button-fixture.mjs';
import {signedHelper} from './helper-browser-fixture.mjs';
import {watchRequestIds} from './request-id-browser-fixture.mjs';
// Acceptance checks run against a local Pages export, with every external write blocked.
import { chromium, webkit } from 'playwright';
import { photoInput } from '../server/sign.mjs';
import { existsSync, statSync, mkdirSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { strict as assert } from 'node:assert';
import settings from '../src/publicConfig.json' with {type:'json'};
import cityPoints from '../src/dayPoints.json' with {type:'json'};
import notices from '../src/notices.json' with {type:'json'};
import xian from '../src/sightGuides/xian.json' with {type:'json'};
import shenzhen from '../src/cityGuides/shenzhen.json' with {type:'json'};
import urumqi from '../src/cityGuides/urumqi.json' with {type:'json'};
import urumqiWalks from '../src/sightGuides/urumqi.json' with {type:'json'};
import beijing from '../src/cityGuides/beijing.json' with {type:'json'};
import chengdu from '../src/sightGuides/chengdu.json' with {type:'json'};
import {checkBars, checkQuietPages, runChecks} from './quiet-browser.mjs';
import {checkGallery, cityCover, guidePhoto} from './guide-gallery-browser.mjs';

const wall=browserClock();
const root=settings.web+'/',dir=resolve('dist/github-pages');
const safariEngine=process.argv.includes('--webkit');
const output=resolve(safariEngine?'dist/checks-webkit':'dist/checks');
assert.ok(existsSync(resolve(dir,'index.html')),'Run the Pages export for /china-atlas first.');
mkdirSync(output,{recursive:true});
const browser=safariEngine?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
async function checkWidth(width,height){
  const p=await wall.page(browser,{viewport:{width,height},isMobile:safariEngine&&width<800,hasTouch:width<800,timezoneId:'America/New_York',serviceWorkers:'block'});
  try {
    p.setDefaultTimeout(8000);
    const failures=[],writes=[];
    const checkNewId=await watchRequestIds(p);
    let signRequests=0,signLimit,firstPhoto,firstId;
    const reports=[],deletions=[];
    let webSignIn=false;
    let resumeStatus,holdStatus=false,failPhoto=true;
    let recordedPlanner=false;
    const questions=[];
    const photoId='11111111-1111-4111-8111-111111111111';
    const gallery=settings.cloud+'/public/media';
    const cors={'Access-Control-Allow-Origin':'*','Cache-Control':'no-store'};
    const statusGate=new Promise(resolve=>{resumeStatus=resolve});
    p.on('pageerror',e=>failures.push(e.message));
    // WebKit can intercept blob: URLs. Local file previews must stay inside the browser.
    await p.route(/^https?:\/\//,async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==new URL(root).origin)assert.equal(request.headers().referer,undefined,url.origin);
      if(url.href===settings.cloud+'/api/support'||url.href===settings.cloud+'/api/sync'){
        const headers={...cors,'Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Methods':'POST'};
        if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
        if(request.method()==='POST'&&url.pathname==='/api/support'&&request.postDataJSON()?.media===photoId){
          reports.push(request.postDataJSON());return route.fulfill({headers,json:{receipt:'f'.repeat(64)}});
        }
        if(request.method()==='POST'&&url.pathname==='/api/sync'&&new URL(p.url()).pathname.includes('/delete-account/')){
          const body=request.postDataJSON();
          if(body.action==='deletionMethods')return route.fulfill({headers,json:{
            email:webSignIn,googleClientId:webSignIn?'web.apps.googleusercontent.com':null}});
          if(body.action==='challenge')return route.fulfill({headers,json:{nonce:'a'.repeat(64)}});
          if(body.action==='prepareDelete'){
            if(body.provider==='email')assert.equal(body.code,'012345');
            if(body.provider==='google')assert.equal(body.idToken,'web.apps.googleusercontent.com|'+'a'.repeat(64));
            return route.fulfill({headers,json:body.provider?{playMember:false,deletionToken:'d'.repeat(64)}:{playMember:true}});
          }
          assert.equal(body.action,'delete');
          deletions.push(body);return route.fulfill({headers,json:{deleted:deletions.length>1}});
        }
      }
      if(url.href===settings.cloud+'/api/sign'){
        const headers={...cors,'Access-Control-Allow-Headers':'Content-Type, Authorization, X-Atlas-Device, Accept-Language, X-Atlas-Providers','Access-Control-Allow-Methods':'POST'};
        if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
        const body=request.postDataJSON();
        assert.equal(request.headers().authorization,'Bearer '+questions[0].token);
        assert.equal(request.headers()['x-atlas-device'],undefined);
        assert.deepEqual(Object.keys(body).sort(),['jpeg','language','requestId']);
        const {requestId,...photo}=body;
        assert.ok(photoInput.safeParse(photo).success,'The production gateway must accept the preview JPEG');
        assert.equal(photo.language,'en');
        signRequests++;
        if(signRequests===2){
          assert.equal(requestId,firstId);
          assert.ok(request.postData()===firstPhoto,'A lost reply must retry the identical photo and request ID');
        }else{
          await checkNewId(requestId);
          if(signRequests===1){
            firstId=requestId;
            firstPhoto=request.postData();
            return route.abort('failed'); // Lose the reply after observing the entire request.
          }
          if(signRequests===3)assert.ok(photo.jpeg!==JSON.parse(firstPhoto).jpeg,'Choose a different photo');
        }
        if(signLimit==='expired')return route.fulfill({headers,status:401,json:{}});
        if(signLimit)return route.fulfill({headers,status:429,json:{code:signLimit}});
        return route.fulfill({headers,json:{items:[{original:'地铁入口',translated:'Metro entrance'}]}});
      }
      if(recordedPlanner&&url.href===settings.cloud+'/api/plan'){
        const headers={...cors,'Access-Control-Allow-Headers':'Content-Type, X-Atlas-Providers','Access-Control-Allow-Methods':'POST'};
        if(request.method()==='OPTIONS')return route.fulfill({status:204,headers});
        const question=request.postDataJSON();
        await checkNewId(question.requestId);
        questions.push(question);
        return route.fulfill({headers,json:{content:'Six days in Yunnan.',regional:{
          id:'yn',start:'2032-04-10',order:[2,1,0],extra:[],edges:'smart',people:2,budget:'Comfort',relaxed:false}}});
      }
      if(request.method()!=='GET'){writes.push(url.pathname);return route.abort()}
      if(url.href===settings.cloud+'/api/plan/status'){if(holdStatus)await statusGate;return route.fulfill({
        json:planStatusFixture(request,{enabled:true,email:true,play:true,playPasses:true}),headers:{'Access-Control-Allow-Origin':'*'}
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
    const gis=await stubGoogleButton(p);
    const go=async route=>{
      await p.goto(root+route);
      await p.getByTestId('atlas-ready').waitFor();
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
    async function checkReading(zh) {
      const i=zh?1:0;
      await go('city/beijing/');
      const preview=zh?'在景山顶上往南看，故宫的屋顶排得整整齐齐，仿佛几步就能走完。真到了宫里，光穿过一座院子就得走好几分钟。':
        'Stand on Jingshan and look south. The roofs of the Forbidden City line up so neatly that the walk across it looks short.';
      const more=control(zh?'展开阅读':'Read more'), less=control(zh?'收起':'Show less');
      await has(preview);
      assert.equal(await more.getAttribute('aria-expanded'),'false');
      const target=await more.boundingBox();
      assert.ok(target&&target.width>=44&&target.height>=44);
      assert.equal(await p.getByText(beijing.intro[i],{exact:true}).count(),0);
      const checkIntroSize=async text=>{
        if(width!==320)return;
        await more.or(less).first().waitFor();
        const overflow=await p.getByText(text,{exact:true}).first().evaluate(node=>{
          const group=node.parentElement;
          const nodes=[...group.querySelectorAll('*')].filter(n=>[...n.childNodes].some(c=>c.nodeType===3));
          const original=nodes.map(el=>el.style.cssText);
          const sizes=nodes.map(el=>[parseFloat(getComputedStyle(el).fontSize),parseFloat(getComputedStyle(el).lineHeight)]);
          nodes.forEach((el,i)=>{
            el.style.fontSize=sizes[i][0]*2+'px';
            if(Number.isFinite(sizes[i][1]))el.style.lineHeight=sizes[i][1]*2+'px';
          });
          const bad=nodes.filter(el=>el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1).map(el=>el.textContent);
          nodes.forEach((el,i)=>{el.style.cssText=original[i]});
          return bad;
        });
        assert.deepEqual(overflow,[],'Introduction at 200%');
      };
      await checkIntroSize(preview);
      await more.press('Enter');
      await has(beijing.intro[i]);
      assert.equal(await less.getAttribute('aria-expanded'),'true');
      await checkIntroSize(beijing.intro[i]);
      await less.press('Enter');await has(preview);
      assert.equal(await more.getAttribute('aria-expanded'),'false');
      const sheets=[
        ['Neighbourhoods','街区',beijing.areas[0].note],
        ['When to go','什么时候去',beijing.months[0].note],
        ['What to eat','吃什么',beijing.meals[3]],
        ['Getting around','交通指南',beijing.transport],
        ['Day trips','周边一日游',beijing.trips[1].note],
        ['Good to know','实用信息',beijing.mistakes[2]],
      ];
      for(const [n,[en,cn,body]] of sheets.entries()){
        const name=zh?cn:en, trigger=control(name);
        const box=await trigger.boundingBox();
        assert.ok(box&&box.width>=44&&box.height>=44,name);
        await trigger.press('Enter');
        const modal=p.locator('[aria-modal="true"]').last();
        await modal.getByText(body[i],{exact:true}).waitFor();
        assert.equal(await modal.getAttribute('aria-label'),name);
        if(n===1){
          for(const month of beijing.months)await modal.getByText(month.note[i],{exact:true}).waitFor();
        }
        if(width===320){
          // Double measured text, including line heights, without scaling the viewport.
          const overflow=await modal.evaluate(root=>{
            const nodes=[...root.querySelectorAll('*')].filter(el=>[...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()));
            const metrics=nodes.map(el=>[el,parseFloat(getComputedStyle(el).fontSize),parseFloat(getComputedStyle(el).lineHeight)]);
            for(const [el,font,line] of metrics){
              el.style.fontSize=font*2+'px';
              if(Number.isFinite(line))el.style.lineHeight=line*2+'px';
            }
            return nodes.filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+1).map(el=>el.textContent);
          });
          assert.deepEqual(overflow,[],name+' at 200%');
        }
        if(n%3===0)await p.goBack();
        else if(n%3===1)await p.keyboard.press('Escape');
        else await modal.getByRole('button',{name:zh?'关闭':'Close',exact:true}).click();
        await modal.waitFor({state:'detached'});
        await trigger.waitFor();
      }
      await go('place/panda-base/');
      await click(zh?'看什么':'What to see');
      const panda=chengdu.find(r=>r.id==='panda-base');
      for(const key of ['why','entry','photo','avoid','children','access'])await has(panda[key][i]);
      async function checkSteps(steps){
        for(const [n,{name,minutes}] of steps.entries()){
          const hours=Math.floor(minutes/60),rest=minutes%60;
          const duration=[];
          if(hours)duration.push(hours+(zh?' 小时':' hr'));
          if(rest||!hours)duration.push(rest+(zh?' 分钟':' min'));
          await has((n+1)+' · '+name[i]+' · '+duration.join(' '));
        }
      }
      await checkSteps(panda.steps);
      await click(zh?'返回':'Back');
      await control(zh?'看什么':'What to see').waitFor();
      await go('place/army/');
      const summary=p.getByTestId('sight-price');
      await summary.getByText(zh?'建议游览时间 · 3 小时 30 分钟':'Suggested time · 3 hr 30 min',{exact:true}).waitFor();
      const fields=await summary.locator(':scope > *').allInnerTexts();
      assert.equal(fields.length,2);
      assert.match(fields[1],/^¥\d+$/);
      await click(zh?'看什么':'What to see');
      const army=xian.find(g=>g.id==='army');
      assert.equal(army.steps.reduce((sum,s)=>sum+s.minutes,0),210);
      await checkSteps(army.steps);
      await go('city/shenzhen/');
      await click(zh?'展开阅读':'Read more');
      await has(shenzhen.intro[i]);
      await click(zh?'周边一日游':'Day trips');await has(shenzhen.trips[0].note[i]);
      await go('city/urumqi/');
      await more.press('Enter');
      await has(urumqi.intro[i]);
      await control(zh?'什么时候去':'When to go').press('Enter');
      const seasons=p.locator('[aria-modal="true"]').last();
      for(const month of urumqi.months)await seasons.getByText(month.note[i],{exact:true}).waitFor();
      await p.goBack();
      await seasons.waitFor({state:'detached'});
      await control(zh?'什么时候去':'When to go').waitFor();
      await go('place/xinjiang-museum/');
      await click(zh?'看什么':'What to see');
      const museum=urumqiWalks.find(g=>g.id==='xinjiang-museum');
      for(const field of ['why','entry','photo','avoid','children','access'])await has(museum[field][i]);
      // A regional stop outside the catalogue still has the original sections.
      await go('city/Dalian/');
      await control(zh?'美食':'Food').waitFor();
      assert.equal(await p.getByRole('button',{name:zh?'什么时候去':'When to go',exact:true}).count(),0);
    }
    async function checkCityFacts(){
      const ids=Object.keys(cityPoints),errors=[];
      assert.equal(ids.length,41);
      let checked=0;
      try{
        for(const lang of ['en','zh']){
          await p.evaluate(l=>localStorage.setItem('china-atlas:language',l),lang);
          for(const id of ids){
            await go('city/'+id+'/');
            if(cityCover(id))await guidePhoto(p,cityCover(id),lang==='zh');
            const card=p.getByTestId('city-facts');
            await card.getByText(lang==='en'?'Best season':'最佳旅行季节',{exact:true}).waitFor();
            for(const w of [360,390]){
              await p.setViewportSize({width:w,height});
              const results=await card.evaluate(async group=>{
                await document.fonts.ready;
                await new Promise(requestAnimationFrame);
                const rows=[...group.querySelectorAll('[data-testid^="city-fact-"]')];
                const text=rows.flatMap(row=>Array.from(row.children).slice(-2));
                const sizes=text.map(el=>{
                  const style=getComputedStyle(el);
                  return {font:parseFloat(style.fontSize),line:parseFloat(style.lineHeight),
                    fontSize:el.style.fontSize,lineHeight:el.style.lineHeight};
                });
                const issues=[];
                for(const scale of [1,1.3]){
                  text.forEach((el,i)=>{
                    el.style.fontSize=sizes[i].font*scale+'px';
                    el.style.lineHeight=sizes[i].line*scale+'px';
                    if(Math.abs(parseFloat(getComputedStyle(el).fontSize)-sizes[i].font*scale)>.1)
                      issues.push(scale+'× text size not applied');
                  });
                  const check=(ok,what)=>{if(!ok)issues.push(scale+'× '+what)};
                  check(rows.length===3,'row count');
                  const padding=parseFloat(getComputedStyle(rows[0]).paddingTop);
                  check(padding>=8,'missing vertical padding');
                  const box=group.getBoundingClientRect();
                  for(const [i,row] of rows.entries()){
                    const rect=row.getBoundingClientRect(),css=getComputedStyle(row);
                    const [label,value]=Array.from(row.children).slice(-2);
                    const a=label.getBoundingClientRect(),b=value.getBoundingClientRect();
                    const top=Math.min(a.top,b.top)-rect.top-parseFloat(css.borderTopWidth);
                    const bottom=rect.bottom-Math.max(a.bottom,b.bottom)-parseFloat(css.borderBottomWidth);
                    check(Math.abs(top-padding)<=1&&Math.abs(bottom-padding)<=1,'row '+i+' padding '+top+'/'+bottom);
                    check(a.right<=b.left&&b.right<=rect.right+1&&rect.bottom<=box.bottom+1,'row '+i+' outside card');
                    for(const el of [label,value])check(el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1,'row '+i+' clipped');
                  }
                }
                text.forEach((el,i)=>{
                  el.style.fontSize=sizes[i].fontSize;
                  el.style.lineHeight=sizes[i].lineHeight;
                });
                return issues;
              });
              checked+=2;
              errors.push(...results.map(msg=>[id,lang,w,msg].join(' ')));
            }
          }
        }
        assert.equal(checked,328);
        assert.deepEqual(errors,[]);
        console.log('PASS city facts · 41 cities × 2 languages × 2 widths × 2 text sizes');
      }finally{await p.setViewportSize({width,height})}
    }
    async function checkNotices(){
      // Run last, with no saved travel date, to exercise the China date across midnight.
      await p.addInitScript(()=>{
        localStorage.removeItem('china-atlas:trips-v2');
        localStorage.removeItem('china-atlas:region-plans-v1');
        localStorage.setItem('china-atlas:language','en');
        // Observe activation before the browser tries to leave the local export.
        document.addEventListener('click',event=>{
          const link=event.target.closest?.('a[href]');
          if(link){event.preventDefault();window.noticeUrl=link.href}
        },true);
      });
      const record=id=>notices.find(n=>n.id===id);
      for(const [time,day,shown] of [
        ['2026-07-08T15:59:00Z','2026-07-08',false],['2026-07-08T16:00:00Z','2026-07-09',true],
        ['2027-11-14T15:59:00Z','2027-11-14',true],['2027-11-14T16:00:00Z','2027-11-15',false],
      ]){
        await wall.set(time);
        await go('place/sh-museum/');
        await control('What to see').waitFor();
        const notice=p.getByTestId('notice-sh-museum-'+day);
        assert.equal(await p.locator('[data-testid^="notice-sh-museum-"]').count(),shown?1:0);
        if(!shown)continue;
        await notice.getByText(record('sh-museum').text[0],{exact:true}).waitFor();
        const period='Jul 9, 2026 – Nov 14, 2027';
        await has('Temporary change');await has(period);
        assert.equal(await notice.getByRole('link').count(),0);
        await notice.getByRole('button',{name:'Details · '+period}).click();
        await has('Checked Dec 25, 2026');
        await notice.getByText(record('sh-museum').detail[0],{exact:true}).waitFor();
        await has(/Paid entry unless exempt/);
        const link=notice.getByRole('link',{name:'View source · '+period});
        assert.equal(await link.getAttribute('href'),record('sh-museum').source);
        const bounds=await link.boundingBox();
        assert.ok(bounds&&bounds.width>=44&&bounds.height>=44);
        await link.click();
        assert.equal(await p.evaluate(()=>window.noticeUrl),record('sh-museum').source);
        assert.doesNotMatch(await p.locator('body').innerText(),/Free general admission/);
      }
      await go('place/tianmen/');
      await has(record('tianmen').text[0]);await has('Since Oct 13, 2026, no end date announced');
      const mountain=p.getByTestId('notice-tianmen-2027-11-15');
      await mountain.getByRole('button').click();
      await has(record('tianmen').detail[0]);await has(record('tianmen').caution[0]);await has('Checked Dec 25, 2026');
      await mountain.getByRole('button').click();
      assert.equal(await mountain.getByRole('link').count(),0);
      await click('What to see');
      await has('3 · Summit paths and a cliff walk if open · 1 hr 35 min');
      await go('region/sn/');await click(/^Mount Hua\b/);
      const hua=p.getByTestId('notice-sn2-2027-11-15');
      await hua.getByText(record('sn2').text[0],{exact:true}).waitFor();
      await hua.getByRole('button').press('Enter');
      await hua.getByRole('link').press('Enter');
      assert.equal(await p.evaluate(()=>window.noticeUrl),record('sn2').source);
      await wall.set('2026-12-24T04:00:00Z');
      await go('place/qd-zhanqiao/');
      const pier=p.getByTestId('notice-qd-zhanqiao-2026-12-24');
      await pier.getByRole('button').click();
      const n=record('qd-zhanqiao');
      assert.deepEqual(await pier.getByRole('link').evaluateAll(links=>links.map(a=>a.href)),[n.source,...n.additionalSources]);
      await go('place/tp-beitou/');
      const changes=p.locator('[data-testid^="notice-tp-beitou-"]');
      await changes.nth(1).waitFor();
      assert.equal(await changes.count(),2);
      await changes.first().getByRole('button').click();
      assert.equal(await changes.nth(1).getByRole('link').count(),0);
      await changes.first().getByText('Checked Dec 24, 2026',{exact:true}).waitFor();
      await changes.nth(1).getByRole('button').click();
      await changes.nth(1).getByText('Checked Dec 25, 2026',{exact:true}).waitFor();
      await go('place/ly-museum/');
      await has('Closed for now');await control('What to see').waitFor();
      assert.equal(await control('Add to trip').count(),0);
      await click(/Yingtian Gate/);
      await p.waitForURL(/\/place\/ly-yingtian(?:\/|$|\?)/);
      await control('What to see').waitFor();
      await control('Add to trip').waitFor();
      for(const id of ['qd-zhanqiao','tp-101']){
        await wall.set('2027-01-31T15:59:00Z');
        await go('place/'+id+'/');
        const notice=p.getByTestId('notice-'+id+'-2027-01-31');
        await notice.getByText(record(id).text[0],{exact:true}).waitFor();
        await notice.getByRole('button').click();
        await notice.getByText(record(id).detail[0],{exact:true}).waitFor();
        await wall.set('2027-01-31T16:00:00Z');
        await go('place/'+id+'/');
        await control('What to see').waitFor();
        assert.equal(await p.locator('[data-testid^="notice-'+id+'-"]').count(),0);
      }
    }
    await go('');await has('Classic China');await shot('map');
    await checkBars(p, width >= 945);
    await control('Search cities, sights or food').waitFor();
    assert.equal(await p.locator('path[role=button]').count(),34);
    await p.locator('button[data-marker]:not([hidden])').first().waitFor();
    const problems=await p.evaluate(()=>{
      const errors=[];
      const visibleText=el=>el.innerText.replace(/\s+/g,' ').trim();
      const markers=[...document.querySelectorAll('button[data-marker]:not([hidden])')];
      const routes=[...document.querySelectorAll('[data-snap] [data-photo-card] [role=button]')];
      if(!markers.length||!routes.length)errors.push('Missing home controls');
      for(const el of [...markers,...routes]){
        const text=visibleText(el),name=el.getAttribute('aria-label');
        if(!name||!name.includes(text))errors.push({text,name});
        if(!el.hasAttribute('data-marker'))continue;
        const rect=el.getBoundingClientRect();
        if(rect.width<44||rect.height<44)errors.push({name,width:rect.width,height:rect.height});
        // Hit-test through neighbouring transparent 44px margins, not just the centre.
        for(const dx of [-11.5,0,11.5])for(const dy of [-11.5,0,11.5]){
          const x=rect.left+rect.width/2+dx,y=rect.top+rect.height/2+dy;
          const owner=document.elementFromPoint(x,y)?.closest('button[data-marker]');
          if(owner!==el)errors.push({name,x,y,owner:owner?.getAttribute('aria-label')});
        }
      }
      return errors;
    });
    assert.deepEqual(problems,[]);
    if(width<500){
      const photo=control('View guide · Classic China 8 days · 3 cities');
      const box=await photo.boundingBox();
      assert.ok(box);
      if(width===320)await p.emulateMedia({reducedMotion:'reduce'});
      // Chromium exposes a touch injector. On WebKit scroll the next card into view
      // without depending on a Chromium-only protocol.
      if(safariEngine)await control('View guide · Gardens of Jiangnan 6 days · 3 cities').scrollIntoViewIfNeeded();
      else{
        const session=await p.context().newCDPSession(p);
        for(let i=0;i<=9;i++){
          await session.send('Input.dispatchTouchEvent',{type:i===0?'touchStart':i===9?'touchEnd':'touchMove',
            touchPoints:i===9?[]:[{x:Math.round(box.x+box.width*(.85-i*.07)),y:Math.round(box.y+box.height*.57)}]});
        }
        await session.detach();
      }
      await has('Gardens of Jiangnan');assert.equal(p.url(),root);
      await p.waitForTimeout(380);await photo.scrollIntoViewIfNeeded();await p.waitForTimeout(300);
      await photo.click();await has('Plan this route');await click('Back');await has('Classic China');
    }
    await checkReading(false);
    await checkGallery(p,go,false,width);
    await go('');await has('Classic China');
    await click('See all');await click('Add to comparison');
    await has('Pick a second route to compare');await click('Compare with A');
    await has('Plan B');await shot('compare');
    await click('Plan A');await has('1 of 2');
    await click("I don’t know yet");await click('Next');await has('2 of 2');
    await control(/sights? .*trips? between cities.*¥/).waitFor();
    await click('Create my trip');await has('Day by day');
    // A route copy keeps its own stops. Personalise it from the saved trip summary.
    await click('Trip options');await click('Edit trip preferences');await has('Review your trip');
    await click('Edit must-see places');await click(/^Forbidden City/);await click('Done');
    await click('Rebuild itinerary');await click('Replace existing trip');await has('Day by day');
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items[0].trip.mustSee),['palace']);
    await shot('itinerary');
    await click('Trip options');for(const row of ['Favourites','Recently viewed','Browse routes','Delete trip'])await control(row).waitFor();await click('Close');
    await click('Trip options');await click('Trip budget');
    await click('One more traveller');await click('Travellers & discounts');await click('+ Children');
    await click('Cost breakdown');await has('Shared');await has('Personal costs · group');await shot('budget');
    await click('Cost breakdown');await p.getByLabel('Admission tickets').fill('310');await click('Save budget');
    await click('Trip options');await click('Prepare');await click('Trip options');await click('Trip budget');
    await has('Children');
    assert.equal(await p.getByLabel('Admission tickets').inputValue(),'310');
    await click('Close');const first=p.getByRole('checkbox').first();
    await first.click();await shot('checklist');
    await tab('Itinerary');await click('Trip options');await click('Take your trip offline');
    const [calendar]=await Promise.all([p.waitForEvent('download'),click('Export to calendar')]);
    assert.match(calendar.suggestedFilename(),/\.ics$/i);
    await go('trips/');await has('New trip');await click(/^Beijing → Xi’an → Shanghai/);await has('Day by day');
    // A previous discovery has opened this tab. Hold its fresh balance until after typing.
    await p.getByRole('tab',{name:'Helper',exact:true}).waitFor();
    holdStatus=true;
    await tab('Helper');await has('About this trip');
    assert.equal(await p.getByText('Try asking',{exact:true}).count(),0);
    await p.getByRole('textbox',{name:'Your trip or question'}).fill('How can I pay in China?');
    assert.ok(await control('Send').isDisabled());
    assert.equal(await control('Agree').count(),0);
    assert.deepEqual(questions,[]);
    resumeStatus();await has('Sign in to ask');await has('5 free questions, then membership');
    await has('Try asking');
    assert.equal(await p.getByRole('textbox',{name:'Your trip or question'}).inputValue(),'How can I pay in China?');
    await click('How can I pay in China?');
    await click('Sign in to ask');await has('Send email code');
    await click('Close');await shot('assistant');
    assert.equal(await p.getByRole('textbox',{name:'Your trip or question'}).inputValue(),'How can I pay in China?');
    await control('Remove trip').waitFor();
    await click('Browse routes');
    await click('Nature');await click('One more traveller');
    await control('Stay in one hotel','checkbox').click();await shot('finder');
    await click('Find my route');await has('Your shortlist');await shot('shortlist');
    const picks=await p.getByRole('button',{name:/^See plan/}).count();
    assert.ok(picks>=1&&picks<=3);
    await click('Edit');await click(/^Budget/);
    const cap=p.getByLabel('Group maximum in ¥');
    await cap.fill('1');await click('Find my route');await has('No exact match');
    await click('Adjust preferences');await cap.fill('0');assert.ok(await control('Find my route').isDisabled());
    await click('Close');
    assert.deepEqual(questions,[]);
    recordedPlanner=true;const releaseHelper=await signedHelper(p);
    await go('assistant/');
    // A saved trip has its own prompts. Starting a second trip still works in the composer.
    await has('What’s on my first day?');await has('AI-generated answers can be wrong. Check tickets and opening hours.');
    await click('Remove trip');
    await p.getByRole('textbox',{name:'Your trip or question'}).fill('6 days in Yunnan for two adults');
    await click('Send');
    await has('Agree');assert.deepEqual(questions,[]);await click('Agree');
    await control('Preview regional itinerary').waitFor();
    assert.deepEqual(questions.map(q=>q.messages),[[{role:'user',content:'6 days in Yunnan for two adults'}]]);
    assert.equal(questions[0].trip,undefined);
    await has('View plan');await control('Report this answer').waitFor();await shot('recorded-draft');
    await click('Preview regional itinerary');
    await p.getByText(/2 travellers/).first().waitFor();
    await tab('Stays');
    const booking=p.getByRole('checkbox',{name:/^Confirm stay/}).first();
    await booking.click();assert.equal(await booking.getAttribute('aria-checked'),'true');
    await tab('Prepare');
    assert.equal(await p.getByRole('checkbox',{checked:true}).count(),1);
    await click('Save to Trips');await has('View trips');
    await p.reload();await click('Trip options');await click('Prepare');
    assert.equal(await p.getByRole('checkbox',{checked:true}).count(),1);
    await go('toolkit/');await has('All tools');await shot('toolkit');
    await click('All tools');await has('Get around');await click('Quick phrases');
    const phrases=p.locator('[data-sheet],[data-dialog]').filter({hasText:'Quick phrases'});
    const card=p.locator('[data-sheet],[data-dialog]').filter({hasText:'Copy Chinese'});
    await phrases.waitFor();
    for(const [label,en,cn] of [
      ['Restroom','Where is the restroom?','请问洗手间在哪里？'],
      ['Cash','Can I pay in cash?','请问可以付现金吗？'],
      ['Taxi','Please take me to this address.','请带我去这个地址。'],
      ['Metro','Where is the metro entrance?','地铁入口在哪里？']
    ]){
      await click(label);await click(en);await has('Copy Chinese');await has(cn);
      // The top modal keeps pointer and keyboard focus throughout its exit.
      await card.getByRole('button',{name:'Close',exact:true}).click();
      await card.waitFor({state:'detached'});
    }
    await phrases.getByRole('button',{name:'Close',exact:true}).click();
    await phrases.waitFor({state:'detached'});
    if(width>=945)await p.locator('[data-topbar]').getByRole('button',{name:'Translate',exact:true}).waitFor();
    await click(/^Translate/);await click('Menus & signs');
    const choosePhoto=async(name='army')=>{
      const file=p.waitForEvent('filechooser');
      await click('Choose photo');
      await (await file).setFiles(resolve('assets/sights/'+name+'.jpg'));
      await has('Translate photo');
    };
    await choosePhoto();await click('Remove photo');await choosePhoto();assert.equal(signRequests,0);
    await click('Translate photo');await has('Metro entrance');await control('Report this answer').waitFor();assert.equal(signRequests,2);
    await click(/地铁入口/);await has('Show in Chinese');
    await p.getByRole('button',{name:'Close',exact:true}).last().click();
    await p.getByRole('button',{name:'Close',exact:true}).last().click();
    await click('Menus & signs');await choosePhoto('bell');
    for(const [code,message] of [
      ['photo_limit','You’ve reached today’s photo translation limit. Try again after midnight UTC.'],
      ['busy','The service is busy. Try again later.'],
      ['monthly_limit','The monthly spending limit has been reached. Try again next month.']
    ]){
      signLimit=code;
      await click('Translate photo');await has(message);
    }
    assert.equal(signRequests,5);
    signLimit='expired';
    await click('Translate photo');
    await has('Your sign-in ended. Sign in again or retry using this device’s translation allowance.');
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('china-atlas.signin.tab.v1')),null);
    await click('Translate photo');await has('Not now');await click('Not now');
    await control('Not now').waitFor({state:'detached'});
    assert.equal(signRequests,6);
    await control('Remove photo').waitFor();
    await releaseHelper();
    signLimit=undefined;
    await p.getByRole('button',{name:'Close',exact:true}).last().click();
    await click('Transport');await click(/Please take me to this address/);
    await has('请带我去这个地址。');await shot('driver');
    await click(/Reply in Chinese/);
    const input=p.getByLabel('Text to translate');
    await input.waitFor();
    await p.waitForFunction(()=>document.activeElement?.tagName==='TEXTAREA');
    assert.equal(await input.getAttribute('placeholder'),'请在这里输入中文');
    await input.fill('请带我去这个地址。');
    await has('Offline phrase');await shot('reply');
    await click('Close');await has('Entry requirements');await shot('prepare');
    await click(/^Entry requirements/);
    // The answer follows the passport and the way out, and each separate border keeps its own rules.
    await has('Which passport will you use?');
    await has('China Atlas is not a government app');await has('Foreign Ministry · Visa exemptions');await has('Immigration · Transit rules');
    await p.getByLabel('Search countries').fill('united st');await click('United States');
    await has('Apply for a visa before you travel');await tab('On to another place');await has('240-hour visa-free transit');await shot('entry');
    await click('Macao');await has('Macao Public Security Police');await has('China Atlas is not a government app');
    await click('Mainland China');await has('United States passport');await click('Close');
    await click(/^Practical guides/);await p.getByLabel('Search practical guides').fill('toilet');await click('Find and use a toilet');
    await has('Show this in Chinese');await shot('guide');await click('Close');
    if(width<945){await click('Account and settings');await tab('中文');await click('关闭');}
    else await click('切换为中文');
    await has('全部工具');await shot('toolkit-zh');
    await click('返回');await has('行前准备');await click('全部工具');
    await has('支付与手机上网');
    await p.getByText('支付与手机上网',{exact:true}).first().click();
    await has('开通支付宝和微信支付');await tab('手机上网');await has('上网、Google 与 WhatsApp');
    await click('关闭');await p.getByText('旅行相册',{exact:true}).first().click();
    const waitImages=async count=>p.waitForFunction(expected=>{
      const boxes=[...document.querySelectorAll('[data-testid="journal-image"]')];
      return boxes.length===expected&&boxes.every(box=>{
        const image=box.querySelector('img');
        return image&&image.complete&&image.naturalWidth>0&&image.naturalHeight>0;
      });
    },count);
    const retry=p.getByText(/^(Retry photo|重新加载照片)$/).first();
    await retry.waitFor();failPhoto=false;await retry.click();
    // 41 city images, a film poster and one remote fixture.
    await waitImages(43);await shot('journals');
    await p.getByText('Remote test image',{exact:true}).click();await waitImages(44);
    await p.getByRole('button',{name:/^(Close|关闭)$/}).first().click();
    const refresh=p.getByText(/^(Refresh gallery|刷新相册)$/).first();
    failPhoto=true;await refresh.click();await retry.waitFor();
    failPhoto=false;await refresh.click();await waitImages(43);
    await p.getByText('Remote test image',{exact:true}).click();
    await click('举报此内容');await click('侵犯隐私');await click('提交举报');await has('举报已提交给客服。');
    assert.deepEqual(reports,[{media:photoId,reason:'privacy'}]);
    await p.getByRole('button',{name:'关闭',exact:true}).last().click();
    await p.getByText('举报已提交给客服。',{exact:true}).waitFor({state:'detached'});
    await waitImages(44);await click('屏蔽这位发布者');await waitImages(42);
    await p.reload();await has('取消屏蔽所有发布者');await waitImages(42);
    await click('取消屏蔽所有发布者');await waitImages(43);
    await checkReading(true);
    await checkGallery(p,go,true,width);
    await go('city/beijing/');await click('吃什么');await click('看菜名和点餐卡');await has('大众点评');
    await click('给司机看');await has('请带我去北京市东城区前门大街附近，谢谢！');await click('关闭');
    await click('返回');await control('看菜名和点餐卡').waitFor();await click('关闭');await click('住宿推荐');await tab('舒适');await has('Novotel Beijing Peace');
    await tab('高端');await has('The Peninsula Beijing');
    await click('不限星级搜全城');await has('恢复推荐区域');await shot('stay');
    for(const lang of ['','zh/']){
      await p.goto(root+'privacy/'+lang);
      await has(lang?'安卓应用':'Android');await has(lang?'举报和屏蔽':'Reports and blocked contributors');
      await has(lang?/带密钥的单向哈希值和已用的免费提问次数/:/one-way keyed hash of each linked sign-in/);
      await has(lang?/购买凭证的哈希值/:/a hash of the purchase token/);
      await p.locator('footer a[href*="delete-account"]').click();
      await has(lang?'删除 China Atlas 账号':'Delete your China Atlas account');
      await has(lang?/带密钥的单向哈希值和已用的免费提问次数/:/number of free questions used/);
      assert.equal(await p.locator('#subscription').isVisible(),false);
      assert.equal(await p.locator('#google-start').isVisible(),false);
      assert.equal(await p.locator('#delete-account').isVisible(),false);
      await p.locator('#account-code').fill('c'.repeat(64));
      await p.locator('#key-check button').click();
      await has(lang?/Google Play 可能会继续扣费/:/Google Play may keep charging you/);
      const manage=p.getByRole('link',{name:lang?'管理 Google Play 订阅':'Manage Google Play subscriptions'});
      await manage.waitFor();
      assert.equal(await manage.getAttribute('href'),'https://play.google.com/store/account/subscriptions');
      await p.getByRole('checkbox').check();await p.locator('#delete-account button[type=submit]').click();
      await has(lang?'已删除账号和你创建的共享行程。本机行程仍保留。':'Deletion could not be confirmed. Check your connection and try again.');
      assert.equal(await p.locator('#account-code').inputValue(),'');
      assert.equal(p.url(),root+'delete-account/'+lang);
    }
    assert.deepEqual(deletions,Array(2).fill({action:'delete',token:'c'.repeat(64)}));
    gis.expect();
    webSignIn=true;
    for(const provider of ['email','google']){
      await openSignInPage(p,'/delete-account/');
      await p.locator('#google-start').waitFor();
      gis.expect();
      if(provider==='email'){
        await p.locator('#email').fill('visitor@example.org');
        await click('Send email code');
        await p.locator('#code').fill('012345');
        await click('Verify code');
      }else{
        await click('Use Google');
        await gis.click();
        gis.expect('script','document');
      }
      await p.locator('#delete-account').waitFor();
      assert.equal(await p.locator('#subscription').isVisible(),false);
      await p.getByRole('checkbox').check();
      await click('Delete account');
      await has('Account and shared trip deleted. Local trips remain.');
      assert.deepEqual(deletions.at(-1),{action:'delete',deletionToken:'d'.repeat(64)});
    }
    assert.equal(deletions.length,4);
    await runChecks([
      ...(width===390 ? [['Quiet pages',()=>checkQuietPages(p,go)]] : []),
      ...(width===390 ? [['All city fact rows',checkCityFacts]] : []),
      ['Dated notices',checkNotices],
      ['Page errors',()=>assert.deepEqual(failures,[])],
      ['Unexpected writes',()=>assert.deepEqual(writes,[])],
    ]);
    console.log('PASS '+width+'px • map, '+(safariEngine?'WebKit route paging':'swipe')+', finder, photo consent, comparison, saved trip, checklist, calendar, assistant consent and recorded draft, split stays, bilingual cards, two-way offline translation, Chinese tools, SIM, gallery and retry, dining, hotel tiers');
  } finally {await p.close()}
}
try {
  const sizes=[[320,680],[390,844],[768,1024],[1366,900]];
  await runChecks(sizes.map(([width,height])=>[width+'px',()=>checkWidth(width,height)]));
} finally {await browser.close()}
