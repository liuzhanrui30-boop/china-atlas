// Capture the real, locally exported React Native Web UI. No device frame,
// simulated status bar, layout overrides or screenshots from another platform.
// Compare these with the iPhone build before submitting store materials.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {pagesBuild,root} from './gesture-input.mjs';
import {createCityTrip} from './plan-fixture.mjs';
import {waitForPhotos} from './photo-readiness.mjs';
import chinese from '../src/zh.json' with {type:'json'};
import {checkFrame,duo,output,phones,scenes,screenProblems,screenSets} from '../tools/apple-screens.mjs';
import {browserClock,reviewStart} from './browser-clock.mjs';

const wall=browserClock(reviewStart);
const {first,fileFor} = pagesBuild('dist/github-pages');
assert.ok(gzipSync(first).length < 505000);
const sizes = process.argv.includes('--duo') ? duo : phones;
const images = new Map();
const browser = await chromium.launch({channel:process.env.ATLAS_BROWSER || 'chrome'});
try {
  for (const {viewport,lang,files} of screenSets(sizes)) {
    const context = await wall.context(browser,{viewport,deviceScaleFactor:3,isMobile:true,hasTouch:true,
      serviceWorkers:'block',reducedMotion:'reduce',colorScheme:'light',
      locale:lang==='zh'?'zh-CN':'en-US',storageState:{cookies:[],origins:[{origin:root.origin,
        localStorage:[{name:'china-atlas:language',value:'en'}]}]}});
    try {
      await context.route('**/*',route=>{
        const request=route.request(),path=fileFor(new URL(request.url()));
        return path && request.method()==='GET' ? route.fulfill({path}) : route.abort();
      });
      const page=await context.newPage(), errors=[], covers=new Set();
      page.setDefaultTimeout(15000);
      page.on('pageerror',error=>errors.push(error.message));
      const go=async path=>{
        await page.goto(new URL(path,root).href);
        await page.getByTestId('atlas-ready').waitFor();
      };
      const t=name=>lang==='zh'?chinese[name]:name;
      const label=name=>page.getByText(t(name),{exact:true}).first();
      const favourite=()=>page.getByRole('button',{name:t('Save favourite'),exact:true}).first();
      async function shot(index,ready) {
        const file=files[index];
        await ready.waitFor();
        await page.evaluate(()=>document.fonts.ready);
        await waitForPhotos(page,scenes[index]);
        const layout=await page.evaluate(()=>{
          const root=document.querySelector('[data-testid="day-page-1"]') ?? document.querySelector('[data-page]');
          if (!root) throw Error('Missing app page');
          const box=root.getBoundingClientRect();
          const visible=[...root.querySelectorAll('img')].find(img=>{
            const b=img.getBoundingClientRect();
            return img.naturalWidth>=200 && b.width>0 && b.height>0 && b.bottom>0 &&
              b.top<innerHeight && b.left<innerWidth && b.right>0;
          });
          const marker=document.createElement('span');
          marker.style.color='var(--warning)';
          document.body.appendChild(marker);
          const colour=getComputedStyle(document.documentElement).getPropertyValue('--warning')&&getComputedStyle(marker).color;
          marker.remove();
          const lines=[];
          const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
          for(let node=walker.nextNode();node;node=walker.nextNode()){
            const el=node.parentElement;
            if(!el||!node.data.trim()||el.closest('style,script'))continue;
            const style=getComputedStyle(el);
            if(style.visibility!=='visible'||!el.checkVisibility({opacityProperty:true}))continue;
            const range=new Range();
            range.selectNodeContents(node);
            if(![...range.getClientRects()].some(b=>b.width&&b.height&&b.right>0&&b.left<innerWidth&&b.bottom>0&&b.top<innerHeight))continue;
            const warning=style.color===colour||!!el.closest('[data-testid="sight-warnings"],[data-testid="outing-fix"],[role="alert"]');
            lines.push({text:node.data,warning});
          }
          return {lines,width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth,
            left:box.left,right:box.right,cover:visible?.currentSrc,text:document.body.innerText};
        });
        checkFrame(file,layout.lines);
        assert.equal(layout.width,viewport.width,file);
        assert.equal(layout.height,viewport.height,file);
        assert.ok(layout.scroll<=viewport.width+1 && layout.left>=-1 && layout.right<=viewport.width+1,
          file+' has horizontal overflow');
        assert.doesNotMatch(layout.text,/Google Play|Android|安卓/i,file);
        if (index>=2 && index<=4) {
          assert.ok(layout.cover && !covers.has(layout.cover),file+' needs a distinct visible photograph');
          covers.add(layout.cover);
        }
        images.set(file,await page.screenshot({type:'png',scale:'device',omitBackground:false,
          animations:'disabled',caret:'hide',fullPage:false}));
      }
      // Build and persist the trip with the planner's own controls in the fixture language.
      await go('plan/');
      await createCityTrip(page,8);
      await page.getByTestId('open-day-7').waitFor({state:'attached'});
      assert.equal(await page.getByTestId('sight-warnings').count(),0,'Store trip must be warning-free');
      await page.evaluate(language=>localStorage.setItem('china-atlas:language',language),lang);
      await go(''); await shot(0,label('Classic China'));
      await go('trips/');
      const trip=lang==='zh'?/^北京 → 西安 → 上海/:/^Beijing → Xi’an → Shanghai/;
      await page.getByRole('button',{name:trip}).click();
      await shot(1,page.getByTestId('open-day-0'));
      await page.getByTestId('open-day-1').click();
      await shot(2,page.getByTestId('day-page-1'));
      await go('place/panda-base/'); await shot(3,favourite());
      await go('city/shanghai/'); await shot(4,favourite());
      await go('journey/yn/'); await shot(5,label('Edit stops'));
      assert.deepEqual(errors,[]);
    } finally { await context.close(); }
  }
} finally { await browser.close(); }

// Never write a partial or wrongly sized set when a capture or layout check fails.
assert.deepEqual(screenProblems(file=>images.get(file),sizes),[]);
for (const [file,bytes] of images) {
  const path=join(output,file);
  mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,bytes);
}
console.log(images.size+' opaque web screenshots in '+output+'. Compare with the iPhone build.');
