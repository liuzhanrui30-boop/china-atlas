import {waitForTabAnswer} from './helper-tab-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
// node node_modules/tsx/dist/cli.mjs tests/agency-browser.mjs [--webkit]
// Use the ordinary Pages export. The Worker, database and agency are test-only.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {chromium,webkit} from 'playwright';
import {pagesBuild,root} from './gesture-input.mjs';
import {migrate,workerDB} from './service-fixture.mjs';
import {agency,settings,fields,planningRanges,travelNotes,privateDetails} from './agency-fixture.mjs';
import {workerBytes} from '../deploy/cloudflare.mjs';
import {adminCookie} from '../server/api.mjs';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {saveTrip} from '../src/tripsStore.ts';
import {agencyTrip} from '../src/agencyTrip.ts';
import {displayDate} from '../src/dateText.ts';
import config from '../src/publicConfig.json' with {type:'json'};

const wall=browserClock();
const {fileFor,first}=pagesBuild('dist/github-pages');
const bytes=gzipSync(first).length;
assert.ok(bytes <= firstScriptLimit,'First script exceeds '+firstScriptLimit+' gzip bytes');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(await workerBytes('staging')).toString('base64'));
const api=config.cloud,support=api+'/api/support';
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const lang of ['en','zh']){
    const zh=lang==='zh',t=(en,cn)=>zh?cn:en;
    const context=await wall.context(browser,{serviceWorkers:'block',acceptDownloads:true,reducedMotion:'reduce',
      locale:t('en-US','zh-CN'),viewport:{width:zh?320:390,height:844},hasTouch:true,isMobile:true});
    const db=new DatabaseSync(':memory:');
    try{
      migrate(db);
      const env={DB:workerDB(db),ATLAS_ADMIN_KEY:randomBytes(32).toString('hex')};
      const count=()=>db.prepare('SELECT COUNT(*) AS n FROM atlas_feedback').get().n;
      const trip=buildTrip(defaultPreferences(undefined,undefined,'2032-04-10'));
      trip.stays={beijing:'PRIVATE address'};
      trip.days[0].custom=[{id:'one',title:'PRIVATE custom stop',note:'PRIVATE note'}];
      const store=saveTrip({items:[],activeId:''},trip,'private-test-id');
      Object.assign(store.items[0],{name:'PRIVATE name',customName:true});
      const days=agencyTrip({kind:'city',item:store.items[0]},lang);
      const errors=[],sends=[];
      let mode='normal',lost;
      // Let WebKit download the admin's local blob: CSV without routing it to the Worker.
      await context.route(/^https?:\/\//,async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin===api){
          const headers=await req.allHeaders();
          if(url.href.startsWith(support)){
            assert.equal(headers.referer,undefined);
            assert.equal(headers.authorization,undefined);
            assert.equal(headers.cookie,undefined);
            assert.equal(url.search,'');
          }
          const creating=url.href===support&&req.method()==='POST'&&req.postDataJSON().action==='create';
          if(creating){
            sends.push(req.postData());
            if(mode==='offline')return route.abort('failed');
            if(mode==='throttle')return route.fulfill({status:429,headers:{'Access-Control-Allow-Origin':'*'},json:{}});
          }
          const response=await worker.fetch(new Request(url,{headers,method:req.method(),body:req.postData()??undefined}),env);
          if(creating&&mode==='lost'){
            assert.equal(response.status,200);
            lost=await response.json();
            return route.abort('failed');
          }
          return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),
            body:Buffer.from(await response.arrayBuffer())});
        }
        const file=fileFor(url);
        if(file&&req.method()==='GET')return route.fulfill({path:file});
        return route.abort();
      });
      const p=await context.newPage();
      p.setDefaultTimeout(12000);
      p.on('pageerror',error=>errors.push(error.name));
      await p.addInitScript(({lang,store})=>{
        localStorage.setItem('china-atlas:language',lang);
        localStorage.setItem('china-atlas:trips-v2',JSON.stringify(store));
      },{lang,store});
      const title=t('Plan with a travel agency','请旅行社规划行程');
      const control=name=>p.getByRole('button',{name,exact:true});
      const check=async locator=>{
        await locator.waitFor();
        const box=await locator.boundingBox();
        assert.ok(box?.width>=44&&box.height>=44,'Small target '+locator);
      };
      const click=async name=>{await check(control(name));await control(name).click()};
      const has=text=>p.getByText(text,{exact:typeof text==='string'}).first().waitFor();
      const directory=async()=>{
        const discovery=p.waitForResponse(r=>r.request().method()==='GET'&&r.url()===api+'/api/plan/status');
        await p.goto(new URL('toolkit/',root).href);
        assert.equal((await discovery).status(),200);
        await waitForTabAnswer(p,false);
        await p.getByTestId('atlas-ready').waitFor();
        await p.getByRole('tab',{name:t('Translate','翻译'),exact:true}).waitFor();
        assert.equal(await p.getByRole('tab',{name:t('Helper','小助手'),exact:true}).count(),0);
        const [reply]=await Promise.all([p.waitForResponse(r=>r.url()===support+'/agency'),click(t('All tools','全部工具'))]);
        assert.equal(reply.status(),200);
        return reply.json();
      };
      await p.goto(root.href);
      await waitForTabAnswer(p,false);
      assert.deepEqual(await directory(),{agency:null});
      assert.equal(await control(title).count(),0);
      Object.assign(env,settings,{ATLAS_AGENCY_LICENCE:' '});
      assert.deepEqual(await directory(),{agency:null});
      assert.equal(await control(title).count(),0);
      Object.assign(env,settings);
      assert.deepEqual(await directory(),{agency});
      for(const name of [t('Translate','翻译'),t('Travel journals','旅行相册'),t('Offline access','离线使用')])
        await check(control(name).first());
      const attach=p.getByRole('checkbox',{name:t('Attach current trip','附上当前行程'),exact:true});
      const consent=p.getByRole('checkbox',{name:zh?/^我同意 China Atlas 客服/:/^I agree that China Atlas support/});
      const names=[t('Travel dates','出行日期'),t('Group size','出行人数'),t('What matters most','最看重什么'),
        t('Budget range and currency','预算范围和币种'),t('Contact email','联系邮箱')];
      const inputs=names.map(name=>p.getByRole('textbox',{name,exact:true}));
      const submit=t('Send request','发送请求'),retry=t('Try again','重试');
      async function fill(){
        await click(title);
        await has(agency.legalName);await has(new RegExp(agency.licence));
        await has(zh?/China Atlas 不收款、不签约/:/China Atlas takes no payment and signs no contract/);
        for(const [i,input] of inputs.entries()){
          await check(input);
          assert.equal(await input.inputValue(),'');
          await input.fill(Object.values(fields)[i]);
        }
        for(const option of [attach,consent]){
          await check(option);
          assert.equal(await option.getAttribute('aria-checked'),'false');
          assert.equal(await option.isChecked(),false);
        }
        assert.ok(await control(submit).isDisabled());
      }
      await fill();
      assert.deepEqual(sends,[]);
      await attach.click();
      assert.equal(await attach.isChecked(),true);
      for(const d of days){
        const names=d.stops.map(name=>name==='Palace Museum'?'Forbidden City (Palace Museum)':name==='故宫博物院'?'故宫（故宫博物院）':name);
        await has([displayDate(d.date,lang),d.destination,...names].join(' · '));
      }
      assert.doesNotMatch(await p.locator('body').innerText(),/PRIVATE/);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      await consent.click();
      assert.equal(await consent.isChecked(),true);
      assert.equal(await attach.isChecked(),true);
      for(const {dates,budget} of planningRanges){
        await inputs[0].fill(dates);
        await inputs[3].fill(budget);
        assert.ok(await control(submit).isEnabled(),dates+' / '+budget);
      }
      for(const text of travelNotes){
        await inputs[2].fill(text);
        assert.ok(await control(submit).isEnabled(),text);
      }
      for(const text of privateDetails){
        await inputs[2].fill(text);
        assert.ok(await control(submit).isDisabled(),text);
      }
      for(const i of [0,2,3])await inputs[i].fill(Object.values(fields)[i]);
      assert.deepEqual(sends,[]);
      for(const failure of ['offline','throttle','lost']){
        mode=failure;
        await click(failure==='offline'?submit:retry);
        await has(failure==='throttle'?(zh?/请求过多/:/Too many requests/):(zh?/未能确认是否送达/:/Couldn’t confirm delivery/));
        assert.equal(count(),failure==='lost'?1:0);
        assert.equal(await p.getByText(t('Request received','已收到请求'),{exact:true}).count(),0);
        for(const [i,input] of inputs.entries())assert.equal(await input.inputValue(),Object.values(fields)[i]);
        assert.equal(await attach.isChecked(),true);
        assert.equal(await consent.isChecked(),true);
        assert.equal(await p.evaluate(email=>JSON.stringify(localStorage).includes(email),fields.email),false);
      }
      mode='normal';
      await click(retry);await has(lost.receipt);
      assert.equal(count(),1);
      assert.equal(sends.length,4);assert.equal(new Set(sends).size,1);
      assert.deepEqual(JSON.parse(sends[0]).request,{agency,...fields,trip:days});
      assert.doesNotMatch(sends[0],/PRIVATE|private-test-id/);
      await click(t('Delete request','删除请求'));await click(t('Confirm deletion','确认删除'));
      await has(zh?/已删除请求和联系邮箱/:/Request and contact email deleted/);
      assert.equal(count(),0);
      await click(t('Done','完成'));
      await fill();
      await inputs[2].fill('=1+2');
      await consent.click();
      assert.equal(await consent.isChecked(),true);
      assert.equal(await attach.isChecked(),false);
      await click(submit);await has(t('Request received','已收到请求'));
      assert.equal(count(),1);
      assert.equal('trip' in JSON.parse(sends.at(-1)).request,false);
      await p.goto(root.href);
      await click(t('Account and settings','账号与设置'));
      await click(t('Privacy and credits','隐私与素材来源'));
      await has(new RegExp(agency.legalName));
      await has(new RegExp(agency.licence));
      await p.goto(new URL(zh?'privacy/zh/':'privacy/',root).href);
      await has(zh?/申请表会列出旅行社的法定名称和许可证号/:/the request form shows the agency’s legal name and licence number/);
      await has(zh?/请求和邮箱将在 90 天后/:/the email after 90 days/);
      assert.ok(!(await p.locator('main').innerText()).includes(agency.licence));
      const cookie=(await adminCookie(env.ATLAS_ADMIN_KEY,api)).split(';')[0];
      await context.addCookies([{url:api,name:'atlas_admin',value:cookie.slice(cookie.indexOf('=')+1),httpOnly:true,secure:true,sameSite:'Strict'}]);
      await p.goto(api+'/manage');
      await has(new RegExp(agency.licence));
      const [download]=await Promise.all([p.waitForEvent('download'),click(t('Export CSV','导出 CSV'))]);
      const chunks=[];
      for await(const part of await download.createReadStream())chunks.push(part);
      assert.ok(Buffer.concat(chunks).toString('utf8').includes('"\'=1+2"'));
      await click(t('Mark as answered','标为已回复'));
      await has(t('No matching requests.','当前没有符合条件的留言。'));
      await p.locator('#pending').uncheck();
      await has(zh?/旅行社行程规划.*已回复/:/Agency planning.*Answered/);
      p.once('dialog',dialog=>dialog.accept());
      await click(t('Delete planning request','删除规划请求'));
      await has(t('No matching requests.','当前没有符合条件的留言。'));
      assert.equal(count(),0);
      assert.deepEqual(errors,[]);
    }finally{await context.close();db.close()}
  }
  console.log('PASS · agency form, retry, deletion and admin · EN / 中文 · first script gzip bytes',bytes);
}finally{await browser.close()}
