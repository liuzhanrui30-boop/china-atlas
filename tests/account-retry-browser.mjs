import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {pagesBuild,root} from './gesture-input.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

const wall=browserClock();
const {fileFor}=pagesBuild('dist/github-pages');
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const zh of [false,true])for(const signedIn of [false,true]){
    const p=await wall.page(browser,{serviceWorkers:'block',reducedMotion:'reduce',viewport:{width:320,height:720},isMobile:true,hasTouch:true});
    try{
      let failed=!signedIn,attempts=0,readDown=signedIn,reads=0;
      const errors=[],headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'POST, GET, OPTIONS',
        'Access-Control-Allow-Headers':'Content-Type, Authorization, Accept-Language, X-Atlas-Device'};
      p.on('pageerror',error=>errors.push(error.message));
      await p.route('**/*',route=>{
        const req=route.request(),url=new URL(req.url()),path=fileFor(url);
        if(path&&req.method()==='GET')return route.fulfill({path});
        if(url.origin===config.cloud){
          if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
          if(url.pathname==='/api/sync'&&signedIn&&req.postDataJSON().action==='read'){
            assert.equal(req.postDataJSON().token,'a'.repeat(64));
            reads++;
            if(readDown)return route.abort();
            return route.fulfill({headers,json:{room:'fixture',revision:0,owner:true}});
          }
          if(url.pathname==='/api/plan/status'){
            assert.equal(req.headers().authorization,signedIn?'Bearer '+'a'.repeat(64):undefined);
            attempts++;
            return failed?route.abort():route.fulfill({headers,json:planStatusFixture(req,{email:true})});
          }
        }
        return route.abort();
      });
      await p.addInitScript(({zh,signedIn,api})=>{
        localStorage.setItem('china-atlas:language',zh?'zh':'en');
        if(signedIn)sessionStorage.setItem('china-atlas.signin.tab.v1',JSON.stringify({api,key:'a'.repeat(64)}));
      },{zh,signedIn,api:config.cloud+'/api/sync'});
      await p.goto(root.href);
      const button=(en,cn)=>p.getByRole('button',{name:zh?cn:en,exact:true});
      await button('Account and settings','账号与设置').click();
      if(signedIn){
        await p.getByText(zh?'暂无网络，登录信息仍在本机。':'No connection. Your sign-in is still on this device.',{exact:true}).waitFor();
        assert.ok(reads>0);
        assert.equal(attempts,0);
        // Home must retry the read and discover signed routes before Settings opens.
        readDown=false;failed=true;
        await Promise.all([
          p.waitForEvent('requestfailed',r=>r.method()==='GET'&&r.url()===config.cloud+'/api/plan/status'),
          p.evaluate(()=>window.dispatchEvent(new Event('online')))
        ]);
        assert.equal(attempts,1);
        assert.ok(await p.evaluate(()=>sessionStorage.getItem('china-atlas.signin.tab.v1')));
        await button('Settings','设置').click();
      }
      const message=p.getByText(zh?'无法连接账号服务。':'Couldn’t reach the account service.',{exact:true});
      const retry=button('Try again','重试');
      await message.waitFor();
      await retry.waitFor();
      const box=await retry.boundingBox();
      assert.ok(box.width>=44&&box.height>=44);
      const before=attempts;
      failed=false;
      await retry.click();
      await button('Send email code','发送邮箱验证码').waitFor();
      await message.waitFor({state:'hidden'});
      assert.equal(await retry.count(),0);
      assert.ok(before>0&&attempts>before);
      assert.deepEqual(errors,[]);
    }finally{await p.close()}
  }
  console.log('PASS · account and settings offline retry in both languages');
}finally{await browser.close()}
