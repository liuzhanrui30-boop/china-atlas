// Web regression only. A mobile browser does not run the native iOS branch.
// node tests/ios-browser.mjs [--webkit]
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {chromium,webkit} from 'playwright';
import {pagesBuild,root} from './gesture-input.mjs';
import saves from './upgrade-saves.json' with {type:'json'};
import {browserClock} from './browser-clock.mjs';
import {planStatusFixture} from './plan-status-fixture.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

const wall=browserClock();
const {fileFor,first}=pagesBuild('dist/github-pages');
assert.ok(gzipSync(first).length<505000);
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const zh of [false,true])for(const [width,height] of [[320,568],[390,844],[844,390]]){
    const pick=(en,cn)=>zh?cn:en;
    const data={...saves.find(s=>s.version==='0.9.0').data,language:pick('en','zh'),appearance:pick('light','dark')};
    const localStorage=Object.entries(data).map(([key,value])=>({name:'china-atlas:'+key,
      value:typeof value==='string'?value:JSON.stringify(value)}));
    const context=await wall.context(browser,{serviceWorkers:'block',locale:pick('en-US','zh-CN'),
      isMobile:true,hasTouch:true,viewport:{width,height},reducedMotion:'reduce',colorScheme:data.appearance,
      storageState:{cookies:[],origins:[{origin:root.origin,localStorage}]}});
    try{
      let play=false;
      await context.route('**/*',route=>{
        const request=route.request();
        if(request.url()===config.cloud+'/api/plan/status'&&request.method()==='GET'){
          assert.equal(request.headers().authorization,undefined);
          return route.fulfill({headers:{'Access-Control-Allow-Origin':'*'},
            json:planStatusFixture(request,{enabled:true,email:true,play})});
        }
        const path=fileFor(new URL(request.url()));
        return path&&request.method()==='GET'?route.fulfill({path}):route.abort();
      });
      const page=await context.newPage(),errors=[];
      page.on('pageerror',error=>errors.push(error.message));
      await page.goto(new URL('trips/',root).href);
      await page.getByTestId('atlas-ready').waitFor();
      const button=(en,cn)=>page.getByRole('button',{name:pick(en,cn),exact:true}).last();
      const tap=async locator=>{
        await locator.scrollIntoViewIfNeeded();
        const box=await locator.boundingBox();
        assert.ok(box&&box.width>=44&&box.height>=44,JSON.stringify(box));
        assert.ok(box.x>=-1&&box.x+box.width<=width+1,JSON.stringify(box));
        await locator.click();
      };
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),data.appearance);
      await tap(button('Account and settings','账号与设置'));
      const openTerms=async()=>{
        await tap(button('Privacy and credits','隐私与素材来源'));
        await tap(button('Terms of use','使用条款'));
        await page.getByText(zh?/你可以免费浏览地图/:/You can explore the map/).waitFor();
        // This paragraph appears only after WebCredits has read its own status.
        await page.getByText(zh?/小助手会把问题、近期消息/:/Helper sends your question, recent messages/).waitFor();
        assert.equal(await page.getByText(/iCloud|Cancel separately in your Apple Account|请在 Apple 账户中另行取消/).count(),0);
      };
      const playTerms=page.getByText(zh?/请在续订前到 Google Play 取消订阅/:/Cancel subscriptions in Google Play before renewal/);
      await openTerms();
      assert.equal(await playTerms.count(),0);
      assert.equal(await page.getByText(zh?/会员仅限一个账号使用|删除账号不会取消订阅/:
        /Membership is for one account|Deleting your account does not cancel a subscription/).count(),0);
      await tap(button('Close','关闭'));
      await button('Privacy and credits','隐私与素材来源').waitFor();
      play=true;
      await openTerms();
      // The accepted web disclosure and the iOS-only backup text must not swap.
      await playTerms.first().waitFor();
      assert.equal(await page.getByText(/iCloud/).count(),0);
      await tap(button('Open-source licences','开源许可'));
      await page.getByText(zh?/以下是应用所用开源软件的许可原文/:/Original licence notices for open-source software/).waitFor();
      assert.equal(await page.getByText(/Google Play Core SDK/).count(),0);
      await tap(button('Close','关闭'));
      await button('Privacy and credits','隐私与素材来源').waitFor();
      await tap(button('Close','关闭'));
      await button('Account and settings','账号与设置').waitFor();
      assert.deepEqual(errors,[]);
      console.log('PASS web',data.language,width,height,data.appearance);
    }finally{await context.close()}
  }
}finally{await browser.close()}
