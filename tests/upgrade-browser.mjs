import {browserClock} from './browser-clock.mjs';
// Run with Node on the operator's Pages export. Seed once, then reopen
// the same origin from the browser's own persisted storage, without reseeding.
import assert from 'node:assert/strict';
import {chromium,webkit} from 'playwright';
import {pagesBuild,root} from './gesture-input.mjs';
import saves from './upgrade-saves.json' with {type:'json'};

const wall=browserClock();
const {fileFor}=pagesBuild('dist/github-pages');
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const {version,data,city,region} of saves){
    const storage=Object.entries(data).map(([k,v])=>({name:'china-atlas:'+k,value:typeof v==='string'?v:JSON.stringify(v)}));
    let storageState={cookies:[],origins:[{origin:root.origin,localStorage:storage}]};
    for(let pass=0;pass<2;pass++){
      const context=await wall.context(browser,{storageState,serviceWorkers:'block',reducedMotion:'reduce',colorScheme:'light',
        locale:'en-US',viewport:{width:390,height:844},isMobile:true,hasTouch:true});
      try{
        await context.route('**/*',route=>{
          const request=route.request(),path=fileFor(new URL(request.url()));
          return path&&request.method()==='GET'?route.fulfill({path}):route.abort();
        });
        const page=await context.newPage(),errors=[];
        page.on('pageerror',e=>errors.push(e.message));
        page.setDefaultTimeout(14000);
        const go=async path=>{
          await page.goto(new URL(path,root).href);
          await page.getByTestId('atlas-ready').waitFor();
        };
        await go('trips/');
        const open=page.getByRole('button',{name:/^北京 · .* · 3 天$/});
        await open.waitFor();
        assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme??'system'),data.appearance??'system');
        await open.click();
        await page.getByTestId('open-day-1').waitFor();
        await page.goto('about:blank');
        await go('trips/'+city);
        await page.getByRole('button',{name:'另存为新行程',exact:true}).waitFor();
        await go('journey/bj/'+region);
        await page.getByText('你正在预览共享行程，保存后才会写入这台设备。',{exact:true}).waitFor();
        storageState=await context.storageState();
        const local=storageState.origins.find(origin=>origin.origin===root.origin).localStorage;
        for(const {name,value} of storage){
          const raw=local.find(item=>item.name===name)?.value;
          // Opening a regional guide can add to browsing history.
          if(name==='china-atlas:travel-library-v1'){
            const library=JSON.parse(raw);
            assert.deepEqual(library.saved,data['travel-library-v1'].saved);
            assert.ok(library.recent.includes('/place/palace'));
          }else assert.equal(raw,value,name);
        }
        assert.deepEqual(errors,[],version);
      }finally{await context.close()}
    }
    console.log('PASS',version,'trips, settings and both shared links after a browser restart');
  }
}finally{await browser.close()}
