// Invoked by the hosting suite against the operator's existing Pages export.
// All traffic stays in the intercepted browser and the in-memory Worker.
import assert from 'node:assert/strict';
import {fixtureNow} from './browser-clock.mjs';
import {existsSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {migrate,workerDB} from './service-fixture.mjs';
import {workerBytes} from '../deploy/cloudflare.mjs';
import {schema} from '../deploy/atlas-data.mjs';
import {withSnapshot} from '../deploy/nightly-snapshot.mjs';
import {adminCookie} from '../server/api.mjs';
import {config} from '../src/hosting.js';

export async function checkOperations(browser,wall){
  const {default:app}=await import('data:text/javascript;base64,'+Buffer.from(await workerBytes('staging')).toString('base64'));
  const web=config.web+'/',api=config.cloud,dist=resolve('dist/github-pages');
  for(const zh of [false,true]){
    const t=(en,cn)=>zh?cn:en;
    const context=await wall.context(browser,{locale:t('en-US','zh-CN'),viewport:{width:390,height:844},
      isMobile:true,hasTouch:true,reducedMotion:'reduce',serviceWorkers:'block'});
    const db=new DatabaseSync(':memory:');
    try{
      wall.snapshotClock(db);
      migrate(db);
      const env={DB:workerDB(db),ATLAS_ADMIN_KEY:randomBytes(32).toString('hex')};
      const captured=[],privateText='Private booking 9ABC · No. 42 River Lane · traveler@example.org';
      const errors=[];
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin===api){
          const headers=await req.allHeaders();
          if(url.pathname==='/api/diagnostics'&&req.method()==='POST'){
            assert.equal(headers.authorization,undefined);assert.equal(headers.cookie,undefined);
            assert.equal(headers.referer,undefined);
            captured.push(req.postDataJSON());
          }
          const response=await app.fetch(new Request(url,{method:req.method(),headers,body:req.postData()}),env);
          return route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:Buffer.from(await response.arrayBuffer())});
        }
        if(!url.href.startsWith(web)||req.method()!=='GET')return route.abort();
        let file=resolve(dist,decodeURIComponent(url.pathname.slice(new URL(web).pathname.length)));
        if((file!==dist&&!file.startsWith(dist+sep))||!existsSync(file))return route.fulfill({status:404});
        if(statSync(file).isDirectory())file=resolve(file,'index.html');
        return route.fulfill({path:file});
      });
      const page=await context.newPage();
      page.on('pageerror',error=>{if(!error.message.includes(privateText))errors.push(error.name)});
      await page.addInitScript(lang=>localStorage.setItem('china-atlas:language',lang),t('en','zh'));
      const click=name=>page.getByRole('button',{name,exact:true}).click();
      const fire=()=>page.evaluate(value=>queueMicrotask(()=>{throw new TypeError(value)}),privateText);
      await page.goto(web);
      await page.getByTestId('atlas-ready').waitFor();
      const sharing=page.getByRole('switch',{name:t('Share diagnostics','允许发送诊断'),exact:true});
      assert.equal(await sharing.count(),0);
      assert.equal(await page.getByText(t('To share diagnostics, open Settings.','可在设置中开启“诊断”。')).count(),0);
      await fire();
      await click(t('Account and settings','账号与设置'));
      const privacy=page.getByRole('button',{name:t('Read privacy policy','阅读隐私政策'),exact:true});
      const off=page.getByRole('button',{name:t('Diagnostics · Off','诊断 · 已关闭'),exact:true});
      await off.waitFor();
      assert.equal(await off.getAttribute('aria-expanded'),'false');
      assert.equal(await privacy.count(),0);
      assert.equal(await sharing.count(),0);
      const target=await off.boundingBox();
      assert.ok(target&&target.width>=44&&target.height>=44);
      await off.click();
      assert.equal(await off.getAttribute('aria-expanded'),'true');
      await privacy.waitFor();
      assert.deepEqual(captured,[]);
      const reported=event=>page.waitForResponse(r=>r.url()===api+'/api/diagnostics'&&r.request().method()==='POST'&&
        r.request().postDataJSON().event===event&&r.status()===200);
      assert.equal(await sharing.isChecked(),false);
      const box=await sharing.boundingBox();
      assert.ok(box&&box.width>=44&&box.height>=44);
      await Promise.all([reported('active'),sharing.click()]);
      assert.equal(await sharing.isChecked(),true);
      const on=page.getByRole('button',{name:t('Diagnostics · On','诊断 · 已开启'),exact:true});
      await on.click();
      assert.equal(await on.getAttribute('aria-expanded'),'false');
      assert.equal(await sharing.count(),0);
      await on.click();
      assert.equal(await sharing.isChecked(),true);
      await Promise.all([reported('error'),fire()]);
      assert.ok(captured.some(item=>item.kind==='TypeError'));
      assert.ok(!JSON.stringify(captured).includes(privateText));
      const reportRows=db.prepare('SELECT * FROM atlas_faults').all();
      assert.ok(reportRows.length>0&&!JSON.stringify(reportRows).includes(privateText));
      await sharing.click();
      assert.equal(await sharing.isChecked(),false);
      const sent=captured.length;
      await fire();await page.reload();await page.getByTestId('atlas-ready').waitFor();
      assert.equal(captured.length,sent);
      await page.goto(config.support+t('','zh/'));
      const message=t('How can I save a trip?','怎样保存行程？');
      await page.locator('#message').fill(message);
      await page.locator('#agree').check();
      await withSnapshot(env.DB,await schema(),fixtureNow(),async()=>{
        const [response]=await Promise.all([
          page.waitForResponse(r=>r.url()===api+'/api/support'&&r.request().method()==='POST'),
          click(t('Send privately','提交留言'))
        ]);
        assert.equal(response.status(),200);
        await page.locator('#ticket').waitFor();
        assert.match(await page.locator('#receipt').inputValue(),/^[a-f0-9]{64}$/);
        assert.equal(await page.locator('#question').textContent(),message);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_feedback').get().n,1);
      },()=>{});
      const cookie=(await adminCookie(env.ATLAS_ADMIN_KEY,api)).split(';')[0];
      await context.addCookies([{name:'atlas_admin',value:cookie.slice(cookie.indexOf('=')+1),url:api,httpOnly:true,secure:true,sameSite:'Strict'}]);
      await page.goto(api+'/manage');
      await page.getByText(t('Last 30 days','最近 30 天'),{exact:true}).waitFor();
      assert.match(await page.locator('#launch').innerText(),zh?/暂勿上线/:/Do not launch/);
      assert.equal(await page.locator('#dailyDate option').count(),30);
      assert.match(await page.locator('#totals').innerText(),zh?/活跃安装/:/Active installations/);
      assert.match(await page.locator('#coverage').innerText(),zh?/仅统计已同意发送诊断的设备/:/consenting installations only/);
      await page.locator('#reportsTitle').click();
      assert.match(await page.locator('#reports').innerText(),/TypeError/);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      for(const id of ['dailyDate','reportsTitle','statRefresh']){
        const box=await page.locator('#'+id).boundingBox();
        assert.ok(box&&box.width>=44&&box.height>=44,id);
      }
      await page.locator('#dailyDate').selectOption({index:29});
      assert.match(await page.locator('#latency').innerText(),zh?/暂无记录/:/No records/);
      assert.deepEqual(errors,[]);
    }finally{db.close();await context.close()}
  }
  console.log('PASS · optional sanitized crash reporting, support during snapshots and 30-day admin overview · 390 px · EN / 中文');
}
