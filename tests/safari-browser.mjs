// Operator only. node node_modules/tsx/dist/cli.mjs tests/safari-browser.mjs [--webkit]
// The three viewports exercise different real service configurations. No live calls.
import assert from 'node:assert/strict';
import {existsSync,readFileSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium,webkit} from 'playwright';
import {hostingFor} from '../src/hosting.js';
import {service} from './service-fixture.mjs';

const dir=resolve('dist/github-pages'),html=readFileSync(resolve(dir,'index.html'),'utf8');
const host=hostingFor(html.match(/name="atlas-host" content="(sites|staging|production)"/)[1]);
const home=new URL(host.web+'/');
function fileFor(url){
  if(!url.href.startsWith(home.href))return;
  const path=resolve(dir,decodeURIComponent(url.pathname.slice(home.pathname.length)));
  if(path!==dir&&!path.startsWith(dir+sep)||!existsSync(path))return;
  return statSync(path).isDirectory()?resolve(path,'index.html'):path;
}
const entry=fileFor(new URL(html.match(/id="atlas-shell" src="([^"]+)"/)[1],home));
const size=gzipSync(readFileSync(entry)).length;
assert.ok(size<505000,size+' bytes gzip');
const manifest=JSON.parse(readFileSync(resolve(dir,'manifest.webmanifest'),'utf8'));
assert.equal(manifest.name,'China Atlas');
assert.equal(manifest.short_name,manifest.name);
assert.equal(manifest.display,'standalone');
assert.equal(new URL(manifest.start_url,home).href,home.href);
assert.ok(manifest.icons.every(icon=>fileFor(new URL(icon.src,home))));
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Accept, Content-Type, Authorization',
  'Access-Control-Allow-Methods':'GET, POST, OPTIONS'};

async function audit(page,tabs=false){
  assert.deepEqual(await page.evaluate(tabs=>{
    const problems=[],view=document.documentElement;
    if(!document.querySelector('meta[name="viewport"]')?.content.includes('viewport-fit=cover'))problems.push('viewport');
    if(view.scrollWidth>innerWidth+1)problems.push('horizontal overflow');
    const safe=document.createElement('div');
    safe.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(safe);
    const s=getComputedStyle(safe),left=parseFloat(s.paddingLeft),right=innerWidth-parseFloat(s.paddingRight);
    const top=parseFloat(s.paddingTop),bottom=innerHeight-parseFloat(s.paddingBottom);
    safe.remove();
    for(const field of document.querySelectorAll('input,textarea,select')){
      if(!field.getClientRects().length)continue;
      const name=field.ariaLabel||field.getAttribute('aria-label')||field.labels?.[0]?.innerText||field.id;
      const target=field.type==='checkbox'?field.labels[0]:field;
      const b=target.getBoundingClientRect();
      if(parseFloat(getComputedStyle(field).fontSize)<16)problems.push('font '+name);
      if(b.width<44||b.height<44||b.left<left-1||b.right>right+1)problems.push('target '+name);
    }
    if(tabs){
      const bar=document.querySelector('[data-tabbar]');
      if(bar?.querySelectorAll('[role="tab"]').length!==4)problems.push('tab count');
      const bounds=bar?.getBoundingClientRect();
      if(!bounds||Math.abs(bounds.bottom-innerHeight)>1)problems.push('bar height');
      for(const el of bar?.querySelectorAll('[role="tab"]')??[]){
        const b=el.getBoundingClientRect();
        if(b.left<left-1||b.right>right+1||b.top<top-1||b.bottom>bottom+1||b.height<44||b.width<44)problems.push('tab '+el.textContent);
      }
    }
    return problems;
  },tabs),[],page.url());
}

try{
  for(const [width,height] of [[375,812],[390,844],[430,932]])for(const lang of ['en','zh']){
    const zh=lang==='zh',t=(en,cn)=>zh?cn:en;
    const google=width===430,mail=width===390,ai=width!==375;
    const errors=[],cleanup=[];
    const api=service({after:fn=>cleanup.push(fn)},'worker',{
      ATLAS_IDENTITY_SECRET:crypto.randomUUID(),ATLAS_EMAIL_SIGN_IN:'1',
      ATLAS_MAILER:mail?{send(){throw Error('Unexpected email')}}:undefined,
      ATLAS_GOOGLE_CLIENT_ID:google?'website-test':undefined,DEEPSEEK_API_KEY:ai?'website-test':undefined,
    });
    const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:3,
      locale:zh?'zh-CN':'en-GB',reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      page.setDefaultTimeout(12000);
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(lang=>localStorage.setItem('china-atlas:language',lang),lang);
      await page.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin===host.cloud&&['/api/sync','/api/plan/status','/api/support/agency'].includes(url.pathname)){
          if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
          const body=req.method()==='POST'?req.postDataJSON():undefined;
          if(body)assert.deepEqual(body,{action:'deletionMethods'});
          const response=await api.send(url.pathname,body,{headers:{accept:req.headers().accept}});
          assert.equal(response.status,200);
          return route.fulfill({json:await response.json(),headers:cors});
        }
        const path=fileFor(url);
        return path&&req.method()==='GET'?route.fulfill({path}):route.abort();
      });
      const go=async path=>{await page.goto(new URL(path,home).href);await page.getByTestId('atlas-ready').waitFor()};
      const button=name=>page.getByRole('button',{name,exact:true});
      const resize=async()=>{
        for(const h of [height,height-96,height]){
          await page.setViewportSize({width,height:h});
          await page.waitForFunction(h=>Math.abs(document.getElementById('root').getBoundingClientRect().height-h)<1,h);
          await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
          await audit(page,true);
        }
      };
      await go('');
      const tabs=page.locator('[data-tabbar]').getByRole('tab');
      await tabs.first().waitFor();
      await resize();
      assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'),manifest.name);
      assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'),manifest.icons[0].src);
      if(host.target==='production'){
        const robots=()=>page.locator('meta[name="robots"]').getAttribute('content');
        assert.equal(await robots(),'index,follow');
        await tabs.nth(1).click();
        await page.waitForFunction(()=>document.querySelector('meta[name="robots"]').content==='noindex,nofollow');
        await tabs.first().click();
        await page.waitForFunction(()=>document.querySelector('meta[name="robots"]').content==='index,follow');
      }
      await button(t('Account and settings','账号与设置')).click();
      const create=button(t('Create anonymous account','创建匿名账号'));
      const email=button(t('Send email code','发送邮箱验证码')),signIn=button(t('Continue with Google','使用 Google 登录'));
      await (mail?email:google?signIn:create).waitFor();
      assert.equal(await create.count(),Number(!google&&!mail));
      assert.equal(await email.count(),Number(mail));
      assert.equal(await signIn.count(),Number(google));
      await audit(page);
      await button(t('Sign in with key','用密钥登录')).click();
      await page.locator('input:visible,textarea:visible').first().waitFor();
      await audit(page);
      await go('assistant/');
      if(ai){
        await button(t('Sign in to ask','登录后提问')).waitFor();
        await page.getByText(t('5 free questions','免费提问 5 次'),{exact:true}).waitFor();
      }else{
        await page.getByRole('textbox',{name:t('Search travel tools','查找旅行工具')}).waitFor();
        assert.doesNotMatch(await page.locator('body').innerText(),/free questions|免费提问|Helper|小助手/);
      }
      assert.doesNotMatch(await page.locator('body').innerText(),/membership|会员/i);
      await resize();
      for(const path of ['guides/','support/','privacy/','delete-account/']){
        const deletion=path==='delete-account/';
        const reply=path==='guides/'?null:page.waitForResponse(r=>r.request().method()!=='OPTIONS'&&
          r.url()===host.cloud+(deletion?'/api/sync':'/api/plan/status'));
        await page.goto(new URL(path+(zh?'zh/':''),home).href);
        if(reply)await (await reply).finished();
        if(deletion){
          if(google||mail)await page.locator(google?'#google-start':'#email-check').waitFor();
          assert.equal(await page.locator('#google-start').isVisible(),google);
          assert.equal(await page.locator('#email-check').isVisible(),mail);
          await page.locator('#account-code').waitFor();
        }else if(path==='guides/'){
          assert.equal(await page.locator('#action').getAttribute('href'),home.pathname);
        }else{
          const selector=path==='support/'?'#helper-faq':'#ai-recipients';
          await page.locator(selector).waitFor({state:ai?'visible':'detached'});
          if(!ai)assert.doesNotMatch(await page.locator('body').innerText(),/Helper|小助手|DeepSeek|five free questions|免费提问五次/);
          assert.equal(await page.locator('[data-billing]:visible').count(),0);
        }
        await audit(page);
      }
      if(mail){
        // The model still translates when no sign-in method can verify questions.
        delete api.env.ATLAS_MAILER;
        await go('assistant/');
        await page.getByRole('tab',{name:t('Travel tools','旅行工具'),exact:true}).waitFor();
        await page.getByText(zh?/提问暂未开放/:/Questions aren’t open yet/).waitFor();
        assert.equal(await button(t('Sign in to ask','登录后提问')).count(),0);
        assert.doesNotMatch(await page.locator('body').innerText(),/free questions|免费提问|membership|会员/i);
        await button(t('Station finder','车站查询')).waitFor();
      }
      assert.deepEqual(errors,[]);
    }finally{await page.close();for(const close of cleanup)close()}
  }
  console.log('PASS · 375, 390, 430 · English and Chinese · gzip bytes',size);
}finally{await browser.close()}
