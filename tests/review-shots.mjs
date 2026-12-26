import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock,reviewStart,passStart} from './browser-clock.mjs';
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import {storeOffers} from './store-fixture.mjs';
import {exerciseHelper,exerciseSignIn,checkHelperCopy,passShots} from './helper-browser-fixture.mjs';
// node tests/review-shots.mjs --build dist/github-pages --output dist/review/R5b/after --check
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {cityDays,openDayTrip} from './day-fixture.mjs';
import {auditLayout, measureLayout} from './review-layout.mjs';
import {waitForPhotos} from './photo-readiness.mjs';
import {guidePhoto, openCredit} from './guide-gallery-browser.mjs';
import config from '../src/publicConfig.json' with {type: 'json'};
import notices from '../src/notices.json' with {type:'json'};
import beijing from '../src/cityGuides/beijing.json' with {type:'json'};
import chinese from '../src/zh.json' with {type: 'json'};
import ids from '../src/routeIds.json' with {type: 'json'};
import geography from '../assets/map.json' with {type:'json'};

// The backup suite exercises the in-memory Worker and the same TypeScript
// planner as the app. Keep this script runnable with plain Node.
const wall=browserClock(reviewStart);
await import('tsx');
const {exerciseBackup,backupShots}=await import('./backup-browser-fixture.mjs');

const {values} = parseArgs({options: {
  build: {type: 'string', default: 'dist/github-pages'}, output: {type: 'string'}, out: {type: 'string'}, check: {type: 'boolean'},
}});
const build = resolve(values.build), output = resolve(values.output ?? values.out ?? 'dist/review/R5b/after');
const root = new URL(config.web + '/');
function localFile(url) {
  if (!url.href.startsWith(root.href)) return;
  let path = resolve(build, decodeURIComponent(url.pathname.slice(root.pathname.length)));
  if (path !== build && !path.startsWith(build + sep)) return;
  if (existsSync(path) && statSync(path).isDirectory()) path = resolve(path, 'index.html');
  return existsSync(path) ? path : undefined;
}
const html = readFileSync(resolve(build, 'index.html'), 'utf8');
const entry = html.match(/id="atlas-shell" src="([^"]+)"/)?.[1] ?? html.match(/<script[^>]+src="([^"]*\/index-[^"]+\.js)"/)?.[1];
const script = entry && localFile(new URL(entry, root));
if (!script) throw Error('Missing first script in ' + build);
const gzipBytes = gzipSync(readFileSync(script)).length;
checkHelperCopy(build);
const shots = [], failures = [], widths = [320, 375, 390, 430];
const planShots = [
  'cities-empty', 'cities-answered', 'theme', 'search', 'quiz-1-empty', 'quiz-1-answered',
  'quiz-2-empty', 'quiz-2-answered', 'quiz-3-empty', 'quiz-3-answered', 'suggestions',
  'dates-empty', 'dates-answered', 'flexible-empty', 'flexible-answered', 'travellers-empty',
  'travellers-answered', 'resume', 'preferences-empty', 'preferences-answered', 'stay-empty',
  'stay-answered', 'sights-empty', 'sights-answered', 'summary', 'summary-defaults', 'edit',
  'route-dates-empty', 'route-dates-answered', 'route-travellers-empty', 'route-travellers-answered',
  'route-summary',
];
if (gzipBytes > firstScriptLimit) failures.push('First script exceeds '+firstScriptLimit+' gzip bytes');
mkdirSync(output, {recursive: true});
const browser = await chromium.launch({channel: process.env.ATLAS_BROWSER || 'chrome'});
try {
  for (const width of widths) for (const language of ['en', 'zh']) for (const theme of ['light', 'dark']) {
    const prefix = [width, language, theme].join('-');
    const page = await wall.page(browser,{viewport: {width, height: 844}, deviceScaleFactor: 1, isMobile: true,
      hasTouch: true, timezoneId: 'Asia/Shanghai', serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: theme});
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => failures.push(prefix + ' ' + error.message));
    try {
      await page.addInitScript(({theme, language}) => {
        localStorage.setItem('china-atlas:appearance', theme);
        localStorage.setItem('china-atlas:language', language);
      }, {theme, language});
      await page.route(/^https?:\/\//, route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() !== 'GET') return route.abort();
        const headers = {'Access-Control-Allow-Origin': '*'};
        if (url.href === config.cloud + '/api/plan/status') return route.fulfill({headers, json: planStatusFixture(request)});
        const gallery=config.cloud+'/public/media', id='11111111-1111-4111-8111-111111111111';
        if (url.href === gallery) return route.fulfill({headers, json: [{id,kind:'photo',city:'Shanghai',author:'CC0',title:'Shanghai · 外滩'}]});
        if (url.href === gallery+'/'+id) return route.fulfill({headers,path:resolve('assets/shanghai.jpg')});
        const path = localFile(url);
        return path ? route.fulfill({path}) : route.abort();
      });
      const zh = language === 'zh';
      const t = (key, cn) => zh ? cn ?? chinese[key] ?? key : key;
      const label = (name, cn) => page.getByText(t(name, cn), {exact: true}).first();
      const click = (name, cn) => label(name, cn).click();
      const button = name => page.getByRole('button', {name: t(name), exact: true}).first();
      const go = async path => {
        await page.goto(new URL(path, root).href);
        await page.getByTestId('atlas-ready').waitFor();
      };
      const shot = async (name, ready, list = false) => {
        await ready.waitFor();
        const file = name + '-' + prefix + '.png';
        const layout = auditLayout(await page.evaluate(measureLayout));
        if (!list && width === 390 && layout.height > 844 * 2.5) layout.issues.push('Long page at rest');
        for (const issue of layout.issues) failures.push(file + ' ' + issue);
        try {
          await waitForPhotos(page, name);
        } catch (error) {
          failures.push(file + ' ' + error.message);
          return;
        }
        await page.screenshot({path: resolve(output, file), animations: 'disabled', caret: 'hide'});
        shots.push({file, width, language, theme, list, ...layout});
      };
      await go('');
      await shot('01-discover', label('Classic China'));
      await button('Search cities, sights or food').click();
      await shot('02-search', page.getByLabel(t('Destination search')));
      await go(''); await label('Classic China').waitFor(); await button('Account and settings').click();
      await shot('03-account', label('Language · 语言'));
      await go('city/beijing/'); await button('Save favourite').waitFor();
      await guidePhoto(page,'beijing-52',zh);
      await shot('04-city',label('Read more','展开阅读'));
      const nextPhoto=()=>page.getByRole('button',{name:t('Next photo','下一张照片'),exact:true}).click();
      await nextPhoto();
      await shot('04-city-second',await guidePhoto(page,'beijing-07',zh));
      await shot('04-city-credit',await openCredit(page,'beijing-07',zh));
      await page.locator('[data-sheet],[data-dialog]').last().getByRole('button',{name:t('Close'),exact:true}).click();
      await page.getByTestId('guide-credit').waitFor({state:'detached'});
      await page.getByRole('button',{name:t('Previous photo','上一张照片'),exact:true}).click();
      await guidePhoto(page,'beijing-52',zh);
      await click('Read more','展开阅读');
      await shot('04-city-expanded',label(...beijing.intro));
      await click('Show less','收起');
      for (const [key,en,cn,body] of [
        ['areas','Neighbourhoods','街区',beijing.areas[0].note],
        ['months','When to go','什么时候去',beijing.months[4].note],
        ['meals','What to eat','吃什么',beijing.meals[0]],
        ['travel','Getting around','交通指南',beijing.transport],
        ['outings','Day trips','周边一日游',beijing.trips[0].note],
        ['advice','Good to know','实用信息',beijing.suits],
      ]) {
        const trigger=page.getByRole('button',{name:t(en,cn),exact:true});
        await trigger.click();
        const sheet=page.locator('[data-sheet],[data-dialog]').last();
        await shot('04-city-'+key,sheet.getByText(t(...body),{exact:true}),true);
        if (key==='months') {
          const first=await sheet.getByText(/ °C$/).first().innerText();
          if (!first.startsWith(t('May ·','5月 ·'))) failures.push(prefix+' expected May first, got '+first);
        }
        await sheet.getByRole('button',{name:t('Close'),exact:true}).click();
        await sheet.waitFor({state:'detached'});
        await trigger.waitFor();
      }
      await go('region/yn/'); await shot('05-region', label('See the day-by-day plan', '查看每日行程'));
      await go('place/palace/'); await guidePhoto(page,'beijing-07',zh);
      await shot('06-place', button('Save favourite'));
      await button('What to see').click();
      await shot('06-place-walk',label('Steps and access','台阶与通行'),true);
      await go('place/beihai/');await guidePhoto(page,'beijing-05',zh);await nextPhoto();
      await shot('06-beihai-second',await guidePhoto(page,'beijing-11',zh));
      await go('place/victoria-peak/');
      await shot('06-peak-panorama',await guidePhoto(page,'hongkong-53',zh));
      await shot('06-peak-credit',await openCredit(page,'hongkong-53',zh));
      for(const [city,id] of [['nanjing','nanjing-03'],['qingdao','qingdao-91'],['taipei','taipei-16']]){
        await go('city/'+city+'/');
        await shot('04-'+city,await guidePhoto(page,id,zh));
      }
      await go('place/tp-beitou/');
      await shot('06-beitou',await guidePhoto(page,'taipei-60',zh));
      await shot('06-beitou-credit',await openCredit(page,'taipei-60',zh));
      await go('city/guangzhou/');
      await shot('04-guangzhou',await guidePhoto(page,'guangzhou-12',zh));
      await go('place/canton-tower/');
      await shot('06-tower',await guidePhoto(page,'guangzhou-01',zh));
      await nextPhoto();
      await shot('06-tower-night',await guidePhoto(page,'guangzhou-79',zh));
      await shot('06-tower-credit',await openCredit(page,'guangzhou-79',zh));
      await go('place/army/');await button('What to see').click();
      await shot('06-army-walk',label('5 · Individual figures on display · 35 min','5 · 单件陶俑展陈 · 35 分钟'),true);
      await go('place/tianmen/');
      await guidePhoto(page,'zhangjiajie-29',zh);
      await shot('06-mountain-notice',label(...notices.find(n=>n.id==='tianmen').text));
      await wall.set('2026-12-24T02:14:00Z');
      await go('place/sh-museum/');
      await shot('06-museum-notice',label(...notices.find(n=>n.id==='sh-museum').text));
      await wall.set(reviewStart);
      await go('routes/'); await shot('07-routes', label('Featured routes'), true);
      await go('route/' + ids.palace + '/'); await shot('08-route', label('Plan this route'));
      await go('journey/yn/'); await shot('09-regional-plan', label('Edit stops'));
      await go('toolkit/'); await shot('10-toolkit', label('Entry requirements'));
      const directory = await label('All tools').count() > 0;
      await click('Practical guides');
      await shot('11-guides', page.getByLabel(t('Search practical guides', '搜索实用指南')));
      await go('assistant/'); await shot('12-assistant', label('Quick phrases · offline', '常用语 · 离线'));
      await go('trips/'); await shot('13-empty-trips', label('Plan a trip'));
      const press = (en, cn) => page.getByRole('button', {name: t(en, cn), exact: true}).click();
      const next = () => press('Next', '下一步');
      let lastStep;
      const plan = async (name, step) => {
        const ready = page.getByTestId('plan-' + (typeof step === 'number' ? 'step-' + step : step));
        await ready.waitFor();
        // Only undo scrolling caused by answering the same question below
        // the fold. A newly opened question must reach the top on its own.
        if (step === lastStep) await ready.evaluate(el => {
          for (let node = el.parentElement; node; node = node.parentElement) {
            if (node.scrollTop) node.scrollTop = 0;
          }
        });
        lastStep = step;
        // With the fixed clock RN Web can deliver the final scroll position
        // only at scroll end. Wait for both the content and the header to settle.
        // Always audit the real layout, even if the header stays in the way.
        const settled = await page.waitForFunction(() => {
          const screen = document.querySelector('[data-testid^="plan-"]');
          if (!screen || document.querySelector('[data-pagebar]')) return false;
          for (let node = screen.parentElement; node; node = node.parentElement)
            if (node.scrollTop) return false;
          return true;
        }, undefined, {timeout: 1500}).catch(error => {
          if (error.name !== 'TimeoutError') throw error;
          return false;
        });
        if (!settled) failures.push(prefix + ' ' + name + ' planner did not settle at the top');
        await shot('14-' + name, ready);
      };
      await go('plan/'); await plan('cities-empty', 1);
      const search = page.getByLabel(t('Search cities', '搜索城市'), {exact: true});
      await search.fill(zh ? '北京' : 'Beijing'); await plan('search', 1); await search.fill('');
      await press('First visit', '初次来华'); await plan('theme', 1); await press('All themes', '浏览主题');
      await press('Not sure, help me choose', '还没想好，帮我选');
      const answers = [['History', '人文历史'], ['Big cities', '大城市'], ['Two cities', '去两座城市']];
      for (const [i, choice] of answers.entries()) {
        await plan('quiz-' + (i+1) + '-empty', 'quiz-' + i);
        await press(...choice); await plan('quiz-' + (i+1) + '-answered', 'quiz-' + i);
        if (i === 2) await press('See suggestions', '查看建议');
        else await next();
      }
      await plan('suggestions', 'quiz-3'); await press('Beijing → Xi’an', '北京 → 西安');
      await plan('cities-answered', 1); await next(); await plan('dates-empty', 2);
      await press("I don’t know yet", '日期还没定'); await plan('flexible-empty', 2);
      await press('7 days', '7 天'); await plan('flexible-answered', 2);
      await press('Pick dates', '选择日期'); await press('May 8, 2030','2030年5月8日'); await press('May 14, 2030','2030年5月14日');
      await plan('dates-answered', 2); await next(); await plan('travellers-empty', 3);
      await press('+ Adults', '+ 成人'); await press('+ Children', '+ 儿童');
      await page.getByLabel(t('Age of child 1', '儿童 1 年龄')).fill('4');
      await press('Limited walking', '步行受限'); await plan('travellers-answered', 3);
      await page.reload(); await plan('resume', 'resume'); await press('Continue your plan', '继续规划');
      await next(); await plan('preferences-empty', 4);
      await press('History'); await press('Relaxed'); await press('10:00'); await press('Vegetarian', '素食');
      await plan('preferences-answered', 4); await next(); await plan('stay-empty', 5);
      await press('Hotel level · Comfort', '酒店档次 · 舒适'); await press('Daily budget · Value', '日常预算 · 经济');
      await press('Arrival 16:00', '抵达 16:00'); await press('Departure 12:00', '离开 12:00');
      await plan('stay-answered', 5); await next(); await plan('sights-empty', 6);
      await press('Forbidden City', '故宫'); await plan('sights-answered', 6);
      await press('Review trip', '查看行程摘要'); await plan('summary', 7);
      await press('Create my trip', '创建行程');
      await shot('15-itinerary', label('Day by day'));
      await press('Trip options');await press('Prepare','行前准备');
      const reminder=page.getByText(zh?/出发前请导出一份行程/:/Export a copy of your trip before you leave/);
      await reminder.scrollIntoViewIfNeeded();await shot('M1-before-departure',reminder,true);
      await page.getByRole('tab',{name:t('Itinerary'),exact:true}).click();
      await label('Day by day').waitFor();
      await press('Trip options');await press('Prepare','行前准备');
      await label('China Ready').waitFor();
      if(await reminder.count())throw Error('Repeated departure reminder');
      await page.getByRole('tab',{name:t('Itinerary'),exact:true}).click();
      await label('Day by day').waitFor();
      const rename=async(name,kind)=>{
        await press('Trip options');await press('Rename','重命名');
        const field=page.getByRole('textbox',{name:t('Trip name','行程名称'),exact:true});
        await field.waitFor();
        if(await label('Saved in Trips on this device.','已保存到“行程”，可离线查看。').count())throw Error('Previous save notice overlaps rename');
        await field.fill('  '+name+'  ');
        await shot('R7-rename-'+kind,field,true);
        await press('Save','保存');await field.waitFor({state:'detached'});
        await page.getByText(name,{exact:false}).first().waitFor();
      };
      const cityName=t('Our spring trip','春天的旅行'),regionalName=t('Tea country','茶山之旅');
      await rename(cityName,'city');
      await press('Trip options'); await press('Edit trip preferences'); await plan('edit', 7);
      await go(''); await shot('16-discover-saved', label('Classic China'));
      const pinErrors=await page.evaluate(points=>{
        const map=document.querySelector('[data-map-layer]');
        const matrix=map?.querySelector('g[data-line]')?.getScreenCTM();
        if(!matrix)return ['Missing saved route'];
        const errors=[], dots=new Set();
        const visible=[...map.querySelectorAll('button[data-marker]:not([hidden])')];
        for(const button of visible){
          const id=button.dataset.marker;
          if(id.startsWith('label-'))continue;
          dots.add(id);
          const truePoint=new DOMPoint(...points[id]).matrixTransform(matrix);
          const r=button.firstElementChild.getBoundingClientRect();
          const delta=Math.hypot(r.left+r.width/2-truePoint.x,r.top+r.height/2-truePoint.y);
          if(!r.width||!r.height||!(delta<=6))errors.push(id+' displaced by '+delta+'px');
        }
        for(const id of ['beijing','xian'])if(!dots.has(id))errors.push('Missing stop '+id);
        for(const {dataset:{marker:id}} of visible)
          if(id.startsWith('label-')&&!dots.has(id.slice(6)))errors.push('Orphan '+id);
        return errors;
      },geography.markers);
      for(const issue of pinErrors)failures.push('16-discover-saved-'+prefix+' '+issue);
      await go('trips/'); await shot('17-saved-trips', label(directory ? 'New trip' : 'Day by day'), true);
      await go('journey/yn/'); await click('Save to Trips');
      await shot('18-regional-trip', label('View trips'));
      await rename(regionalName,'region');
      await go('trips/');
      for(const name of [cityName,regionalName])await page.getByRole('button',{name:new RegExp('^'+name+' · ')}).waitFor();
      await shot('R7-renamed-trips',page.getByText(cityName,{exact:true}).first(),true);
      await go('toolkit/');
      if (directory) await click('All tools');
      await shot('19-tools-list', label('Get around'), true);
      await go('plan/'); await press('First visit', '初次来华'); await press('Beijing'); await next();
      await press("I don’t know yet", '日期还没定'); await press('5 days', '5 天'); await next();
      for (let i = 0; i < 4; i++) await press('Skip', '跳过');
      await plan('summary-defaults', 7);
      await go('route/' + ids.palace + '/'); await press('Plan this route');
      await plan('route-dates-empty', 2); await press('May 8, 2030','2030年5月8日'); await plan('route-dates-answered', 2);
      await next(); await plan('route-travellers-empty', 3); await press('+ Older travellers', '+ 年长旅客');
      await plan('route-travellers-answered', 3);
      await press('Skip', '跳过'); await plan('route-summary', 7);
      for (const name of planShots) if (!shots.some(s => s.file === '14-' + name + '-' + prefix + '.png'))
        failures.push('Missing planner capture ' + name + ' ' + prefix);
      await openDayTrip(page,root);
      for(const [type,index,visit,meal,move] of cityDays){
        await page.getByTestId('open-day-'+index).click();
        const day=page.getByTestId('day-page-'+index);
        await shot('20-'+type+'-closed',day);
        for(const [kind,id] of [['visit',visit],['meal',meal],['move',move]]){
          const item=page.getByTestId('day-item-'+id);
          await item.click();
          const details=page.getByTestId('day-item-details');
          await details.waitFor();
          if(kind==='visit')await details.getByText(t('With children','带孩子游览'),{exact:true}).waitFor();
          await item.evaluate(el=>el.scrollIntoView({block:'start'}));
          await shot('20-'+type+'-'+kind,details,true);
          await item.click();await details.waitFor({state:'detached'});
        }
        await page.goBack();await day.waitFor({state:'detached'});
      }
      await go('');await press('Visa & entry','签证入境');
      await shot('21-entry',label('China Atlas is not a government app','China Atlas 不是政府应用。'),true);
      await press('Macao');await shot('22-border',label('Macao Public Security Police'),true);
      const [subscription,,longPass]=storeOffers(zh);
      await wall.set(passStart);
      await exerciseHelper(page,{zh,build,shot,products:[subscription,longPass],onChat:async question=>{
        const reset=page.getByRole('button',{name:zh?'新对话':'New chat',exact:true});
        const headerBottom=await reset.evaluate(el=>{
          const b=el.getBoundingClientRect();
          if(!el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)))throw Error('Header action covered');
          return b.bottom;
        });
        const request=page.getByText(question,{exact:true});
        await request.evaluate((el,edge)=>{
          const b=el.getBoundingClientRect();
          if(b.top<edge || b.bottom>innerHeight || !el.contains(document.elementFromPoint(b.left+b.width/2,b.top+b.height/2)))
            throw Error('Question is outside the visible conversation');
        },headerBottom);
        if(!(await page.locator('[data-page]').ariaSnapshot()).includes(question))throw Error('Question missing from accessibility tree');
      }});
      for(const name of [...passShots,'before-departure'])if(!shots.some(s=>s.file==='M1-'+name+'-'+prefix+'.png'))
        failures.push('Missing pass capture '+name+' '+prefix);
      await exerciseSignIn(page,{zh,shot});
      await wall.set(reviewStart);
      await go('journals/');await click('Shanghai · 外滩');
      await label('Free to use (CC0)','可自由使用（CC0）').first().waitFor();
      await shot('25-media',label('Block this contributor','屏蔽这位发布者'),true);
      for (const path of ['delete-account','privacy']) {
        await page.goto(new URL(path+'/'+(zh?'zh/':''),root).href);
        await shot('26-'+path,page.locator('h1'),true);
      }
      await exerciseBackup(page,{lang:language,theme,shot:(name,target)=>shot('S3-'+name,target,true)});
      for(const name of backupShots)if(!shots.some(s=>s.file==='S3-'+name+'-'+prefix+'.png'))
        failures.push('Missing backup capture '+name+' '+prefix);
      console.log('Captured', prefix);
    } catch (error) {
      failures.push(prefix + ' ' + page.url() + ' ' + error.message);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  writeFileSync(resolve(output, 'manifest.json'), JSON.stringify({build, gzipBytes, shots, failures}, null, 2) + '\n');
}
const opened=shots.filter(s=>s.width===390&&s.file.startsWith('20-')&&s.list);
if(opened.length){
  const heights=opened.map(s=>s.height);
  console.log('Opened day at 390 px:',Math.min(...heights),'to',Math.max(...heights),'px,',
    (Math.min(...heights)/844).toFixed(2),'to',(Math.max(...heights)/844).toFixed(2),'screens');
}
console.log(shots.length, 'screenshots,', gzipBytes, 'bytes gzip,', failures.length, 'findings');
// S2 adds email sent, wrong code, slow Google and an expired session.
if (shots.length !== (18 + 7 + 4 + planShots.length + cityDays.length * 4 + 7 + 14 + 11 + 5 + 4 + 1 + backupShots.length + passShots.length + 1) * widths.length * 4 || values.check && failures.length) throw Error(failures.join('\n') || 'Incomplete captures');
