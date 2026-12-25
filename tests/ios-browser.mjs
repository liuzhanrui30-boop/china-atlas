// Web regression only. A mobile browser does not run the native iOS branch.
// node tests/ios-browser.mjs [--webkit]
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {chromium,webkit} from 'playwright';
import {pagesBuild,root} from './gesture-input.mjs';
import saves from './upgrade-saves.json' with {type:'json'};

const {fileFor,first}=pagesBuild('dist/github-pages');
assert.ok(gzipSync(first).length<505000);
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const zh of [false,true])for(const [width,height] of [[320,568],[390,844],[844,390]]){
    const pick=(en,cn)=>zh?cn:en;
    const data={...saves.find(s=>s.version==='0.9.0').data,language:pick('en','zh'),appearance:pick('light','dark')};
    const localStorage=Object.entries(data).map(([key,value])=>({name:'china-atlas:'+key,
      value:typeof value==='string'?value:JSON.stringify(value)}));
    const context=await browser.newContext({serviceWorkers:'block',locale:pick('en-US','zh-CN'),
      isMobile:true,hasTouch:true,viewport:{width,height},reducedMotion:'reduce',colorScheme:data.appearance,
      storageState:{cookies:[],origins:[{origin:root.origin,localStorage}]}});
    try{
      await context.route('**/*',route=>{
        const request=route.request(),path=fileFor(new URL(request.url()));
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
      await tap(button('Privacy and credits','隐私与素材来源'));
      await tap(button('Terms of use','使用条款'));
      // The accepted web disclosure and the iOS-only backup text must not swap.
      await page.getByText(zh?/请在续订前到 Google Play 取消订阅/:/Cancel subscriptions in Google Play before renewal/).first().waitFor();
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
