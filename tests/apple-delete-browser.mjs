// Operator's Pages export. All user data and service responses are synthetic.
// node tests/apple-delete-browser.mjs [--webkit]
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {pagesBuild,root} from './gesture-input.mjs';
import {browserClock} from './browser-clock.mjs';

const wall=browserClock();
const {fileFor}=pagesBuild('dist/github-pages');
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const zh of [false,true])for(const manual of [false,true]){
    const context=await wall.context(browser,{serviceWorkers:'block',locale:zh?'zh-CN':'en-US',hasTouch:true,isMobile:true,
      viewport:{width:320,height:568},reducedMotion:'reduce',colorScheme:zh?'dark':'light'});
    const errors=[],steps=[],token='a'.repeat(64);
    try{
      await context.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url()),path=fileFor(url);
        if(path&&req.method()==='GET')return route.fulfill({path});
        if(url.pathname==='/api/sync'){
          const headers={'Access-Control-Allow-Origin':root.origin,'Access-Control-Allow-Headers':'Content-Type',
            'Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
          if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
          const data=req.postDataJSON();
          steps.push(data.action);
          if(data.action==='deletionMethods')return route.fulfill({headers,json:{email:true,googleClientId:null}});
          assert.equal(data.token,token);
          if(data.action==='prepareDelete')return route.fulfill({headers,json:{playMember:false,applePass:true,appleSubscription:true}});
          assert.equal(data.action,'delete');
          return route.fulfill({headers,json:manual?{deleted:true,removeAppleAccess:true}:{deleted:true}});
        }
        errors.push(url.origin);
        return route.abort();
      });
      const page=await context.newPage();
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(new URL('delete-account/'+(zh?'zh/':''),root).href);
      await page.locator('#email-check').waitFor();
      await page.locator('#account-code').fill(token);
      await page.locator('#key-check button[type=submit]').click();
      await page.locator('#apple-pass').filter({hasText:zh?'剩余天数':'remaining days'}).waitFor();
      await page.locator('#apple-subscription').filter({hasText:zh?'有效订阅':'restore an active subscription'}).waitFor();
      const manage=page.getByRole('link',{name:zh?'打开 Apple 订阅管理':'Open Apple subscriptions',exact:true});
      assert.equal(await manage.getAttribute('href'),'https://apps.apple.com/account/subscriptions');
      const box=await manage.boundingBox();
      assert.ok(box&&box.width>=44&&box.height>=44);
      await page.locator('#delete-account input[type=checkbox]').check();
      await page.locator('#delete-account button[type=submit]').click();
      const status=page.locator('#status');
      await status.filter({hasText:zh?'已删除账号':'Account and shared trip deleted'}).waitFor();
      assert.ok(await page.locator('#delete-account').isHidden());
      assert.equal(await page.locator('#account-code').inputValue(),'');
      assert.ok(!(await page.locator('body').innerText()).includes(token));
      const guide=status.getByRole('link',{name:zh?'如何移除 Apple 授权':'How to remove Apple access'});
      assert.equal(await guide.count(),manual?1:0);
      if(manual){
        assert.equal(await guide.getAttribute('href'),'https://support.apple.com/en-us/102571');
        const box=await guide.boundingBox();
        assert.ok(box&&box.width>=44&&box.height>=44&&box.x>=0&&box.x+box.width<=321);
        assert.match(await status.innerText(),zh?/通过 Apple 登录/:/Sign in with Apple/);
      }
      assert.deepEqual(steps,['deletionMethods','prepareDelete','delete']);
      assert.deepEqual(errors,[]);
      console.log('PASS',zh?'zh':'en',manual?'Apple instructions':'revoked');
    }finally{await context.close()}
  }
}finally{await browser.close()}
