import attractions from '../src/attractions.json' with {type:'json'};
import {require as load} from 'tsx/cjs/api';
import {planStatusFixture} from './plan-status-fixture.mjs';
import {measurePriceLines} from './price-lines-fixture.mjs';
import {measureCoverTitle,titleResult} from './cover-title-fixture.mjs';
import {browserClock,reviewStart} from './browser-clock.mjs';
// pnpm test:plan — use the operator's Pages export. No server or external writes.
import assert from 'node:assert/strict';
import {existsSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {chromium} from 'playwright';
import config from '../src/publicConfig.json' with {type:'json'};
import credits from '../src/guidePhotos.json' with {type:'json'};
import {runChecks} from './quiet-browser.mjs';
import {openDayTrip} from './day-fixture.mjs';
import {guidePhoto} from './guide-gallery-browser.mjs';

const wall=browserClock(reviewStart);
const {places}=load('../src/catalog.ts',import.meta.url);
const {admissionText,sightPriceLines}=load('../src/notices.ts',import.meta.url);
const {toChinese}=load('../src/language.ts',import.meta.url);

async function checkPriceLines(price,zh,width,scale=1){
  const dates=[reviewStart.slice(0,10),'2030-07-15','2030-10-15','2030-12-20'];
  const rows=places.flatMap(p=>dates.map(date=>({id:p.id,date,values:sightPriceLines(p,date,zh)})));
  assert.equal(rows.length,283*dates.length);
  // Keep the real card at full width. Reserve another 10% in the clones
  // so the browser wraps whole words and uses its actual fallback fonts.
  async function check(fraction){
    const {errors,wrapped,fixture}=await price.evaluate(measurePriceLines,{rows,width,scale,fraction});
    assert.deepEqual(fixture,[1,2,'too many lines','clipped','clipped','clamped']);
    assert.deepEqual(errors,[]);
    return wrapped;
  }
  const wrapped=await check(1);
  if((width===320&&scale===2)||width===390)await check(.9);
  if(width===390&&scale===1){
    // Count each sight once, even if only one of the four seasons needs two lines.
    const count=places.length-wrapped.length;
    console.log(zh?'zh':'en',count+'/'+places.length+' one-line prices at 390 px. Wrapped:',wrapped);
    assert.ok(count>=Math.ceil(.95*places.length),JSON.stringify(wrapped));
  }
}

async function outingCover(page,id,zh){
  const photo=Object.entries(credits).find(([,p])=>p.sightId===id);
  if(!photo)return page.getByTestId('illustration-'+id).first().waitFor();
  await guidePhoto(page,photo[0],zh);
  assert.equal(await page.getByTestId('illustration-'+id).count(),0);
}

const dir=resolve('dist/github-pages'), root=new URL(config.web+'/');
assert.ok(existsSync(resolve(dir,'index.html')),'Missing dist/github-pages export');
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
const checks=[];
function scenario(name,language,touch,run) {
  checks.push([[name,language,touch?'touch':'keyboard'].join(' / '),async()=>{
    const page=await wall.page(browser,{viewport:{width:touch?390:1024,height:844},isMobile:touch,hasTouch:touch,
      timezoneId:'Asia/Shanghai',serviceWorkers:'block',reducedMotion:'reduce'});
    page.setDefaultTimeout(8000);
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    try {
      await page.addInitScript(lang=>localStorage.setItem('china-atlas:language',lang),language);
      await page.route(/^https?:\/\//,route=>{
        const req=route.request(), url=new URL(req.url());
        if(req.method()!=='GET'){errors.push('Unexpected write '+url.pathname);return route.abort()}
        const headers={'Access-Control-Allow-Origin':'*'};
        if(url.href===config.cloud+'/api/plan/status')return route.fulfill({headers,json:planStatusFixture(req)});
        if(url.href===config.cloud+'/public/media')return route.fulfill({headers,json:[]});
        if(!url.href.startsWith(root.href))return route.abort();
        let file=resolve(dir,decodeURIComponent(url.pathname.slice(root.pathname.length)));
        if((file!==dir&&!file.startsWith(dir+sep))||!existsSync(file))return route.fulfill({status:404});
        if(statSync(file).isDirectory())file=resolve(file,'index.html');
        return route.fulfill({path:file});
      });
      const zh=language==='zh';
      const t=(en,cn)=>zh&&cn?cn:en;
      const go=async path=>{
        await page.goto(new URL(path,root).href);
        await page.getByTestId('atlas-ready').waitFor();
      };
      const button=(en,cn)=>page.getByRole('button',{name:t(en,cn),exact:true});
      const text=(en,cn)=>page.getByText(t(en,cn),{exact:true}).first().waitFor();
      const step=async n=>{
        const screen=page.getByTestId('plan-step-'+n);
        await screen.waitFor();
        assert.equal(await screen.getByRole('heading',{level:1}).count(),1);
        const small=await screen.locator('[role=button],input').evaluateAll(elements=>elements.flatMap(el=>{
          const {width,height}=el.getBoundingClientRect();
          return width<43.99||height<43.99?[el.getAttribute('aria-label')||el.textContent]:[];
        }));
        assert.deepEqual(small,[],'Small controls on step '+n);
      };
      const focus=async target=>{
        await target.waitFor();
        await target.evaluate(el=>el.scrollIntoView({block:'center',inline:'nearest'}));
        if(touch) await target.tap();
        else {
          // Walk the actual tab order, including the calendar, without pointer input.
          for(let i=0;i<100;i++){
            if(await target.evaluate(el=>document.activeElement===el))return;
            await page.keyboard.press('Tab');
          }
          assert.fail('Unreachable by Tab: '+await target.innerText());
        }
      };
      const press=async(en,cn)=>{
        const target=button(en,cn);
        await focus(target);
        if(!touch)await page.keyboard.press('Enter');
      };
      const fill=async(en,cn,value)=>{
        const target=page.getByRole('textbox',{name:t(en,cn),exact:true});
        await focus(target);
        await page.keyboard.insertText(value);
        assert.equal(await target.inputValue(),value);
      };
      const empty=async()=>{
        await step(1);await text('0 / 6');
        assert.ok(await button('Next','下一步').isDisabled());
        assert.equal(await page.getByTestId('plan-step-1').locator('[aria-pressed=true]').count(),0);
      };
      const store=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')??'{"items":[]}'));
      const create=async()=>{
        assert.deepEqual((await store()).items,[]);
        await press('Create my trip','创建行程');
        await text('Day by day','每日安排');
        const saved=await store();
        assert.equal(saved.items.length,1);
        assert.equal(saved.activeId,saved.items[0].id);
        assert.equal(await page.evaluate(()=>localStorage.getItem('china-atlas:guided-plans-v1')),null);
        return saved.items[0].trip;
      };
      const next=()=>press('Next','下一步'), skip=()=>press('Skip','跳过');
      await run({page,go,press,fill,step,text,button,empty,store,create,next,skip,zh});
      assert.deepEqual(errors,[]);
    } catch (error) {
      const where=await page.evaluate(()=>({
        path:location.pathname,
        screen:document.querySelector('[data-testid^="plan-"]')?.getAttribute('data-testid'),
        position:history.state?.planCursor?.index,
      })).catch(()=>undefined);
      throw new Error(error.message+' '+JSON.stringify(where),{cause:error});
    } finally { await page.close() }
  }]);
}

for(const lang of ['en','zh'])scenario('localised search suggestions',lang,true,async({page,go,press,text,zh})=>{
  for(const width of [320,390,430]){
    await page.setViewportSize({width,height:844});await go('');
    await press('Search cities, sights or food','搜索城市、景点或美食');
    const field=page.getByLabel(zh?'搜索目的地':'Destination search',{exact:true});
    await field.fill('travel to bejing');
    await text('Open city guide','打开城市攻略');
    await text('Showing results for Beijing','正在显示“北京”的搜索结果');
    await field.fill('fuzhou');
    await text('No city guide yet. Explore the region instead.','还没有这座城市的攻略。可以先看看所在地区。');
    await text('Fujian','福建');await text('Jiangxi','江西');
    assert.equal(await page.getByText(zh?'打开城市攻略':'Open city guide',{exact:true}).count(),0);
    await field.fill('suhzou');
    await text('Showing results for Suzhou','正在显示“苏州”的搜索结果');
    await field.fill('suzhou');
    await page.getByText(zh?'正在显示“苏州”的搜索结果':'Showing results for Suzhou',{exact:true}).waitFor({state:'hidden'});
    await text('Open city guide','打开城市攻略');
    await field.fill('travel to shangai disneyland');
    await text('Shanghai Disneyland','上海迪士尼乐园');
    await field.fill(zh?'长城':'great wall');
    await text('Jinshanling Great Wall','金山岭长城');
    const hits=await page.locator('body').innerText();
    const position=(zh?['慕田峪长城','八达岭长城','金山岭长城']:['Mutianyu Great Wall','Badaling Great Wall','Jinshanling Great Wall']).map(name=>hits.indexOf(name));
    assert.ok(position[0]>=0&&position[1]>position[0]&&position[2]>position[1],hits);
    await field.fill('badalnig');
    await text('Badaling Great Wall','八达岭长城');
    await field.fill('terracota');
    await text('Terracotta Army','秦始皇帝陵博物院（兵马俑）');
    await press('Clear search','清空搜索');
    for(const [en,cn,title,local] of [
      ['Alipay','支付宝','Set up Alipay and WeChat Pay','开通支付宝和微信支付'],
      ['Toilet','厕所','Find and use a toilet','找厕所与用厕所'],
      ['Tax refund','退税','Get your sales tax back','离境退税'],
    ]){
      await press(en,cn);await text(title,local);
      assert.equal(await field.inputValue(),zh?cn:en);
      await press('Clear search','清空搜索');
    }
  }
});

for(const lang of ['en','zh']) for(const touch of [false,true]) {
  scenario('guided trip',lang,touch,async({page,go,press,step,text,empty,fill,button,next,skip,create,zh})=>{
    await go(touch?'':'trips/');
    await press('Plan a trip','规划行程');await empty();
    const food=button('Food','美食');
    await food.scrollIntoViewIfNeeded();
    const image=food.locator('img');
    await image.evaluate(img=>img.decode());
    assert.match(await image.getAttribute('src'),/\/guide-cards\/chengdu-91\./);
    assert.equal(await image.getAttribute('alt'),credits['chengdu-91'][zh?'captionZh':'captionEn']);
    await fill('Search cities','搜索城市',zh?'北京':'Beijing');
    await press('Beijing','北京');await text('1 / 6');await next();
    await step(2);await text('2 of 6','第 2 步，共 6 步');
    assert.ok(await button('Next','下一步').isDisabled());
    await press('May 8, 2030','2030年5月8日');
    assert.ok(await button('Next','下一步').isDisabled());
    await press('May 14, 2030','2030年5月14日');await next();await step(3);
    await press('+ Adults','+ 成人');await press('+ Children','+ 儿童');
    await fill('Age of child 1','儿童 1 年龄','4');
    await press('Limited walking','步行受限');
    await press('Back','返回');await step(2);
    for(const date of [['May 8, 2030','2030年5月8日'],['May 14, 2030','2030年5月14日']])assert.equal(await button(...date).getAttribute('aria-pressed'),'true');
    await next();await step(3);
    await page.reload();await press('Continue your plan','继续规划');await step(3);
    assert.equal(await page.getByRole('textbox',{name:zh?'儿童 1 年龄':'Age of child 1'}).inputValue(),'4');
    assert.equal(await button('Limited walking','步行受限').getAttribute('aria-pressed'),'true');
    await next();await step(4);
    await press('Nature','自然风景');await press('Relaxed','轻松');await press('10:00');await press('Vegetarian','素食');
    await next();await step(5);await skip();await step(6);
    await text('3 hr · Book ahead','3 小时 · 需提前预约');
    await press('Forbidden City','故宫');
    await press('Review trip','查看行程摘要');await step(7);
    await press('Edit stay and travel','编辑住宿与交通');await step(5);
    await press('Hotel level · Premium','酒店档次 · 高端');await press('Daily budget · Value','日常预算 · 经济');
    await fill('Arrival · Airport or station (optional)','抵达 · 机场或车站（可选）','PEK');
    await press('Arrival 16:00','抵达 16:00');await press('Departure 12:00','离开 12:00');
    await press('Done','完成');await step(7);
    const review=await page.getByTestId('plan-step-7').innerText();
    assert.ok(review.includes(zh?'高端酒店 · 经济预算\n16:00 抵达北京 PEK · 12:00 离开北京':
      'Premium hotel · Value budget\nArrive Beijing PEK 16:00 · Leave Beijing 12:00'),review);
    assert.doesNotMatch(review,/0 trips? between cities|0 次换城/);
    const omission=zh?'因步行受限，未安排慕田峪长城。':'Mutianyu Great Wall is left out because of limited walking.';
    const checkReason=async()=>{
      const warnings=page.getByTestId('sight-warnings');
      await warnings.waitFor();
      assert.equal(await warnings.getByText(omission,{exact:true}).count(),1);
      assert.equal(await warnings.getByRole('button').count(),0);
      assert.equal(await warnings.getByRole('link').count(),0);
    };
    await checkReason();
    const trip=await create(), p=trip.preferences;
    assert.deepEqual(p.cities,['beijing']);assert.equal(p.days,7);assert.equal(p.start,'2030-05-08');
    assert.equal(p.people,2);assert.deepEqual(p.childAges,[4]);assert.equal(p.mobility,'limited');
    assert.equal(p.pace,'Relaxed');assert.deepEqual(p.interests,['Nature']);assert.deepEqual(p.foodNeeds,['vegetarian']);
    assert.deepEqual([p.hotel,p.budget,p.arrivalPoint,p.arrivalTime,p.departureTime],['Premium','Value','PEK','16:00','12:00']);
    assert.deepEqual(trip.mustSee,['palace']);assert.ok(trip.days.some(d=>d.stops.includes('palace')));
    assert.equal(trip.days[1].agent.startTime,'10:00');
    assert.equal(await page.getByTestId('sight-warnings').count(),0);
    await press('Trip options','行程选项');await press('Edit trip preferences','编辑旅行偏好');await step(7);
    await checkReason();
    await press('Edit travellers','编辑同行人员');await step(3);await press('Back','返回');await step(7);
  });
  scenario('flexible dates and all skips',lang,touch,async({go,press,next,skip,empty,step,create,page,zh})=>{
    await go('plan/');await empty();await press('First visit','初次来华');
    await press('Beijing','北京');await press('Xi’an','西安');await next();
    await press("I don’t know yet",'日期还没定');await press('3 days','3 天');await press('Use 5 days','调整为 5 天');
    await next();
    for(const n of [3,4,5,6]){await step(n);await skip()}
    await step(7);
    assert.match(await page.getByTestId('plan-step-7').innerText(),zh?/默认/:/default/);
    const p=(await create()).preferences;
    assert.equal(p.flexible,true);assert.equal(p.days,5);assert.deepEqual(p.cities,['beijing','xian']);
    assert.equal(p.people,1);assert.deepEqual(p.interests,[]);assert.equal(p.budget,'Comfort');assert.equal(p.pace,'Balanced');
    await go('');
    assert.match(await page.locator('[data-upcoming]').innerText(),zh?/暂定/:/Tentative/);
    await go('plan/');await empty();
  });
}

scenario('leave, return and start again','en',true,async({page,go,empty,press,next,step,store})=>{
  await go('plan/');await empty();await press('Food');await press('Chengdu');await next();await step(2);
  await go('trips/');await press('Plan a trip');await press('Continue your plan');await step(2);
  await page.goBack();await step(1);
  await go('');await page.getByText('Classic China',{exact:true}).first().waitFor();
  assert.equal(await page.locator('[data-upcoming]').count(),0);
  await press('Plan a trip');await press('Start again');await empty();
  assert.deepEqual((await store()).items,[]);
});

scenario('city entry and removal','en',false,async({go,press,step,empty,text})=>{
  await go('city/beijing/');await press('Plan a trip here');await step(1);await text('1 / 6');
  await press('Remove Beijing');await empty();
});
for(const lang of ['en','zh'])scenario('illustrated places, reservations and separate stays',lang,true,async({go,press,page,text,empty,zh})=>{
  await go('place/tiananmen-square/');
  await outingCover(page,'tiananmen-square',zh);
  await page.getByText(zh?'门票与预约':'Tickets and booking',{exact:true}).first().click();
  await page.getByText(/天安门广场预约参观服务平台/).first().waitFor();
  await go('place/tiananmen-square/');
  await page.getByText(zh?'实用信息':'Good to know',{exact:true}).first().click();
  await text('Pair this visit','顺路游览');
  await text('Forbidden City','故宫');
  await go('place/jiuzhaigou/');
  await press('Add to trip','加入行程');
  await press('Plan a separate stay','安排单独住宿');
  await empty();
  await press('Chengdu · Jiuzhaigou','成都 · 九寨沟');
  await text('1 / 6');
});
for(const lang of ['en','zh']){
  for(const [id,n,title,cn,reason,why,action,buttonText] of [
    ['jiuzhaigou',3,'Jiuzhaigou','九寨沟','Jiuzhaigou needs 5 days in Chengdu, including travel.','九寨沟含往返交通，成都行程需 5 天。','Add 2 days','增加 2 天'],
    ['mount-emei',2,'Mount Emei','峨眉山','Mount Emei needs 3 days in Chengdu, including travel.','峨眉山含往返交通，成都行程需 3 天。','Add 1 day','增加 1 天'],
    ['mount-emei',4,'Mount Emei','峨眉山'],
    ['chimelong-ocean-kingdom',3,'Chimelong Ocean Kingdom','珠海长隆海洋王国','Chimelong Ocean Kingdom needs 4 days in Guangzhou, including travel.','珠海长隆海洋王国含往返交通，广州行程需 4 天。','Add 1 day','增加 1 天'],
    ['wuzhen',5,'Wuzhen','乌镇','Wuzhen needs a full day from Hangzhou.','乌镇需要从杭州出发，留出一整天。','Move one night from Suzhou to Hangzhou','从苏州移一晚到杭州'],
  ])scenario('review places '+id+' from '+n+' days',lang,true,async({go,step,next,fill,skip,press,create,zh,page})=>{
    await go('plan/');await step(1);
    const cities=id==='wuzhen'?[['Shanghai','上海'],['Suzhou','苏州'],['Hangzhou','杭州']]:id==='chimelong-ocean-kingdom'?[['Guangzhou','广州']]:[['Chengdu','成都']];
    for(const [city,local] of cities){
      await fill('Search cities','搜索城市',zh?local:city);
      await press(city,local);
    }
    await next();await step(2);
    await press("I don’t know yet",'日期还没定');
    await press(n===5?'5 days':'3 days',n===5?'5 天':'3 天');
    if(n===2)await press('One day shorter','减少一天');
    if(n===4)await press('One day longer','增加一天');
    await next();
    for(const k of [3,4,5]){await step(k);await skip()}
    await step(6);
    if(id==='wuzhen'){await press('Hangzhou','杭州');await press(title,cn)}
    else await press(title+' · Separate stay · Check connections',cn+' · 需另订住宿并核对往返班次');
    await press('Review trip','查看行程摘要');await step(7);
    const fix=page.getByTestId('outing-fix');
    if(action){
      await fix.waitFor();
      assert.equal(await page.getByText(zh?why:reason,{exact:true}).count(),1);
      assert.doesNotMatch(await page.getByTestId('plan-step-7').innerText(),/Change dates or remove|无法安排以下景点/);
      await press(action,buttonText);
    }
    await fix.waitFor({state:'hidden'});
    const trip=await create();
    const i=trip.days.findIndex(d=>d.stops.includes(id));
    assert.ok(i>0,id);
    await page.getByTestId('open-day-'+i).click();
    const timeline=page.getByTestId('day-timeline');
    await timeline.waitFor();
    for(const row of ['breakfast','out','visit:'+id,'lunch','return','dinner','evening'])
      await timeline.getByTestId('day-item-'+row).waitFor();
    if(id==='mount-emei'){
      await press('Previous day','前一天');
      const first=page.getByTestId('day-page-0');
      await first.getByTestId('day-item-arrival').waitFor();
      assert.match(await first.getByTestId('day-item-arrival').getAttribute('aria-label'),/13:00/);
      for(const row of ['bags','to-station','train','checkin','dinner'])await first.getByTestId('day-item-'+row).waitFor();
      for(const row of ['breakfast','pack'])assert.equal(await first.getByTestId('day-item-'+row).count(),0);
    }
    if(id==='chimelong-ocean-kingdom'){
      assert.equal(trip.days.length,4);
      assert.equal(i,2);
      await press('Next day','后一天');
      const last=page.getByTestId('day-page-3');
      await last.getByTestId('day-item-pickup').waitFor();
      for(const row of ['train','store','lunch','out'])await last.getByTestId('day-item-'+row).waitFor();
      const flight=last.locator('[data-testid^="day-item-station:"]');
      assert.match(await flight.getAttribute('aria-label'),zh?/18:00.*机场值机/:/18:00.*Airport check-in/);
      for(const row of ['dinner','evening','checkin'])assert.equal(await last.getByTestId('day-item-'+row).count(),0);
    }
  });
  scenario('photo and drawn cover titles and price summaries at 320 px',lang,true,async({go,page,zh})=>{
    await page.setViewportSize({width:320,height:790});
    for(const colorScheme of ['light','dark']){
      await page.emulateMedia({colorScheme});
      for(const p of attractions){
        await go('place/'+p.id+'/');
        await outingCover(page,p.id,zh);
        const price=page.getByTestId('sight-price');
        await price.waitFor();
        const place=places.find(place=>place.id===p.id);
        const expected=sightPriceLines(place,reviewStart.slice(0,10),zh);
        for(const line of expected)await price.getByText(line,{exact:true}).waitFor();
        assert.deepEqual(await price.locator(':scope > *').allInnerTexts(),expected,p.id+' '+lang+' '+colorScheme);
        if(p===attractions[0]){
          await checkPriceLines(price,zh,320);
          if(colorScheme==='light')await checkPriceLines(price,zh,320,2);
        }
        assert.doesNotMatch(await price.innerText(),/Adult \/ teen|指定日.*成人/);
        const heading=page.getByTestId('illustrated-title').getByRole('heading',{level:1});
        await heading.waitFor();
        const {actual,fixture}=await heading.evaluate(measureCoverTitle,p===attractions[0]);
        if(p===attractions[0]){
          assert.deepEqual(Object.fromEntries(Object.entries(fixture).map(([key,m])=>[key,titleResult(m)])),
            {one:1,two:2,cut:'clipped',clamp:'clamped',wide:'width',covered:'covered',low:'backing'});
        }
        const result=titleResult(actual);
        assert.ok(Number.isInteger(result)&&result>0,p.id+' '+lang+' '+colorScheme+' '+result+' '+JSON.stringify(actual));
        assert.equal(actual.text,zh?toChinese(place.name):place.name,p.id);
      }
    }
    await go('place/chimelong-safari/');
    await page.getByText(zh?'门票与预约':'Tickets and booking',{exact:true}).first().click();
    const tariff=admissionText(places.find(p=>p.id==='chimelong-safari'),reviewStart.slice(0,10),zh);
    const full=zh?toChinese(tariff):tariff;
    assert.match(full,/¥300.*¥240.*¥210/);
    await page.getByText(full,{exact:true}).waitFor();
  });
  scenario('duration above price on phones and wide screens',lang,true,async({go,page,zh})=>{
    for(const width of [390,1024]){
      await page.setViewportSize({width,height:844});
      await go('place/army/');
      const price=page.getByTestId('sight-price');
      await price.waitFor();
      await checkPriceLines(price,zh,width);
      if(width===390)await checkPriceLines(price,zh,width,2);
    }
  });
}

scenario('place entry requires an explicit city choice','en',true,async({go,press,empty,text,store})=>{
  await go('place/palace/');await press('Add to trip');await press('Plan Beijing trip');await empty();
  await press('Beijing · Forbidden City');await text('1 / 6');
  assert.deepEqual((await store()).items,[]);
});
scenario('skipping route travellers waits for confirmation','en',false,async({go,press,next,skip,step,create})=>{
  await go('route/jiangnan-gardens/');await press('Plan this route');await step(2);
  await press('May 8, 2030','2030年5月8日');await next();await step(3);await skip();await step(7);
  const trip=await create();
  assert.equal(trip.preferences.people,1);
  assert.equal(trip.days.length,6);
});
scenario('two-question route copy','en',true,async({go,press,text,next,create})=>{
  await go('route/jiangnan-gardens/');await press('Plan this route');await text('1 of 2');
  await press('May 8, 2030','2030年5月8日');await next();await text('2 of 2');await press('+ Adults');await press('+ Older travellers');
  const trip=await create();
  assert.deepEqual(trip.days.map(d=>d.city),['shanghai','suzhou','suzhou','hangzhou','hangzhou','shanghai']);
  assert.equal(trip.preferences.people,2);assert.equal(trip.preferences.seniors,1);
});
scenario('three questions and two suggested sets','en',false,async({go,press,empty,next,page,text})=>{
  await go('plan/');await empty();await press('Not sure, help me choose');
  await press('Scenery');await next();await press('Less familiar places');await next();await press('Two cities');await press('See suggestions');
  assert.equal(await page.getByTestId('plan-quiz-3').getByRole('button',{name:/→/}).count(),2);
  await press('Dali → Lijiang');await text('2 / 6');
});
scenario('holiday fix keeps duration','en',true,async({go,press,next,skip,create})=>{
  await go('plan/');await press('First visit');await press('Beijing');await next();
  for(let i=0;i<5;i++)await press('Next month');
  await press('Oct 1, 2030','2030年10月1日');await press('Oct 5, 2030','2030年10月5日');await press('Start Oct 9, 2030','改为2030年10月9日出发');
  await next();for(let i=0;i<4;i++)await skip();
  const p=(await create()).preferences;
  assert.equal(p.start,'2030-10-09');assert.equal(p.days,5);
});

async function toDates({go,press,next,step},path='trips/') {
  await go(path);
  if(path!=='plan/')await press('Plan a trip','规划行程');
  await press('Food','美食');await press('Chengdu','成都');await next();await step(2);
}
async function toTravellers(ctx,path) {
  await toDates(ctx,path);
  await ctx.press('May 8, 2030','2030年5月8日');await ctx.press('May 14, 2030','2030年5月14日');await ctx.next();await ctx.step(3);
}
async function toReview(ctx,path) {
  await toTravellers(ctx,path);
  for(const n of [4,5,6,7]){await ctx.skip();await ctx.step(n)}
}
scenario('Back from the first question returns to the caller','en',true,async({go,page,press,empty,button})=>{
  await go('trips/');await press('Plan a trip');await empty();
  await page.goBack();await button('Plan a trip').waitFor();
  assert.equal(await page.getByTestId('plan-step-1').count(),0);
  await page.goForward();await empty();
  await press('Back');await button('Plan a trip').waitFor();
});
scenario('Back on resume after a tab change keeps the draft','en',true,async ctx=>{
  const {page,press,button,step}=ctx;
  await toDates(ctx);
  await page.getByRole('tab',{name:'Toolkit',exact:true}).tap();await button('All tools').waitFor();
  await page.getByRole('tab',{name:'Trips',exact:true}).tap();
  await press('Plan a trip');await button('Continue your plan').waitFor();
  await page.goBack();await button('Plan a trip').waitFor();
  await press('Plan a trip');await press('Continue your plan');await step(2);
  await page.goBack();await step(1);await button('Remove Chengdu').waitFor();
});
scenario('Back on resume after a reload leaves the entire visit','en',true,async ctx=>{
  const {page,button,press,step}=ctx;
  await toTravellers(ctx);await page.reload();await button('Continue your plan').waitFor();
  await page.goBack();await button('Plan a trip').waitFor();
  await press('Plan a trip');await press('Continue your plan');await step(3);
});
scenario('repeated browser Back and Forward after Continue','en',false,async ctx=>{
  const {page,step,press,button,next}=ctx;
  await toTravellers(ctx);await press('Limited walking');await next();await step(4);
  await page.reload();await press('Continue your plan');await step(4);
  for(const n of [3,2,1]){await page.goBack();await step(n)}
  await button('Remove Chengdu').waitFor();
  for(const n of [2,3,4]){
    await page.goForward();await step(n);
    if(n===2)assert.equal(await button('May 14, 2030','2030年5月14日').getAttribute('aria-pressed'),'true');
    if(n===3)assert.equal(await button('Limited walking').getAttribute('aria-pressed'),'true');
  }
});
scenario('Start again then Back does not restore the old answers','en',true,async ctx=>{
  const {page,press,empty,button}=ctx;
  await toTravellers(ctx);await page.reload();await press('Start again');await empty();
  await page.goBack();await button('Plan a trip').waitFor();
  await press('Plan a trip');await empty();
});
scenario('Back from the city suggestions and picking a set','en',true,async({page,go,empty,press,next,step,text})=>{
  await go('plan/');await empty();await press('Not sure, help me choose');
  await press('Scenery');await next();await press('Less familiar places');await next();
  await press('Two cities');await press('See suggestions');await page.getByTestId('plan-quiz-3').waitFor();
  await page.goBack();await page.getByTestId('plan-quiz-2').waitFor();
  assert.equal(await page.getByRole('button',{name:'Two cities'}).getAttribute('aria-pressed'),'true');
  await page.goForward();await press('Dali → Lijiang');await step(1);await text('2 / 6');
  await next();await step(2);await page.goBack();await step(1);await text('2 / 6');
});
scenario('Back through route confirmation, travellers, dates and guide','en',true,async({go,press,next,skip,step,page,button})=>{
  await go('route/jiangnan-gardens/');await press('Plan this route');
  await press('May 8, 2030','2030年5月8日');await next();await step(3);await skip();await step(7);
  await page.goBack();await step(3);await page.goBack();await step(2);
  assert.equal(await button('May 8, 2030','2030年5月8日').getAttribute('aria-pressed'),'true');
  await page.goBack();await button('Plan this route').waitFor();
});
scenario('Back cancels a summary edit and Done keeps it','en',false,async ctx=>{
  const {page,press,step}=ctx;
  await toReview(ctx);await press('Edit travellers');await press('+ Older travellers');
  await page.goBack();await step(7);
  assert.match(await page.getByTestId('plan-step-7').innerText(),/1 adult \(default\)/);
  await page.goForward();await step(3);await press('Done');await step(7);
  assert.match(await page.getByTestId('plan-step-7').innerText(),/1 older traveller/);
  await page.goBack();await step(6);
});
scenario('Back through a saved trip edit returns to the saved itinerary','en',true,async ctx=>{
  const {page,press,step,create,text,store}=ctx;
  await toReview(ctx);await create();
  await press('Trip options');await press('Edit trip preferences');await step(7);
  await press('Edit travellers');await press('+ Children');
  await page.goBack();await step(7);await page.goBack();await text('Day by day');
  assert.equal((await store()).items[0].trip.preferences.people,1);
});
scenario('Back after copying a route returns to its guide','en',true,async({go,press,next,create,page,button})=>{
  await go('route/jiangnan-gardens/');await press('Plan this route');
  await press('May 8, 2030','2030年5月8日');await next();await create();
  await page.goBack();await button('Plan this route').waitFor();
  assert.equal(await page.locator('[data-testid^="plan-"]').count(),0);
});
for(const entry of ['plan/','trips/']) scenario('Back after creation from '+entry,'en',true,async ctx=>{
  const {page,create,button,store,text}=ctx;
  await toReview(ctx,entry);await create();
  await page.goBack();
  if(entry==='plan/')await page.locator('[data-upcoming]').waitFor();
  else await button('New trip').waitFor();
  assert.equal(await page.locator('[data-testid^="plan-"]').count(),0);
  await page.goForward();await text('Day by day');assert.equal((await store()).items.length,1);
});
scenario('a new question opens at the top after scrolling to Next','zh',true,async ctx=>{
  const {page,step,next,press}=ctx;
  await page.setViewportSize({width:320,height:844});
  await toTravellers(ctx);await next();await step(4);await next();await step(5);
  await press('Departure 12:00','离开 12:00');
  await page.locator('[data-pagebar]').waitFor();
  await next();await step(6);
  const top=await page.getByTestId('plan-step-6').evaluate(el=>el.getBoundingClientRect().top);
  assert.ok(top>=0 && top<30,'Unexpected progress position '+top);
  assert.equal(await page.locator('[data-pagebar]').count(),0);
});
for(const lang of ['en','zh']){
  const wall=['Mutianyu Great Wall doesn’t fit. Add a day','慕田峪长城排不下。 增加一天'];
  for(const beforeSave of [true,false])scenario('Fix a missing Wall visit '+(beforeSave?'on review':'in a saved trip'),lang,true,
    async({go,press,next,step,skip,create,button,store,page})=>{
      await go('plan/');await press('First visit','初次来华');await press('Beijing','北京');await next();
      await press('May 8, 2030','2030年5月8日');await press('May 9, 2030','2030年5月9日');await next();
      for(const n of [3,4,5,6]){await step(n);await skip()}
      await step(7);await button(...wall).waitFor();
      if(beforeSave)await press(...wall);
      const first=await create();
      assert.equal(first.days.length,beforeSave?3:2);
      if(!beforeSave){
        assert.ok(!first.days.some(d=>d.stops.includes('great-wall')));
        await press(...wall);
        await page.waitForFunction(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items.length===2);
      }
      const saved=await store();
      if(!beforeSave)assert.deepEqual(saved.items[0].trip,first);
      const fixed=saved.items.find(item=>item.id===saved.activeId).trip;
      assert.equal(fixed.preferences.start,'2030-05-08');
      assert.equal(fixed.preferences.days,3);
      assert.ok(fixed.days.some(d=>d.stops.includes('great-wall')));
      assert.ok(fixed.days.some(d=>d.stops.includes('palace')));
      await button(...wall).waitFor({state:'hidden'});
    });

  scenario('adjacent sight warnings have distinct rows and tap areas',lang,true,async({go,page,press,next,step,skip,zh})=>{
    await page.setViewportSize({width:320,height:844});
    await go('plan/');await press('First visit','初次来华');await press('Beijing','北京');await next();
    await press('May 8, 2030','2030年5月8日');await press('May 9, 2030','2030年5月9日');await next();
    await step(3);await skip();await step(4);await skip();await step(5);
    await press('Arrival 16:00','抵达 16:00');await press('Departure 12:00','离开 12:00');await next();
    await step(6);await skip();await step(7);
    const warnings=page.getByTestId('sight-warnings');
    await warnings.waitFor();
    const rows=await warnings.getByRole('button').evaluateAll(items=>items.map(el=>{
      const {top,bottom,width,height}=el.getBoundingClientRect();
      return {top,bottom,width,height,name:el.getAttribute('aria-label')};
    }));
    assert.equal(rows.length,2);
    assert.match(rows[0].name,zh?/故宫排不下/:/Forbidden City doesn’t fit/);
    assert.match(rows[1].name,zh?/慕田峪长城排不下/:/Mutianyu Great Wall doesn’t fit/);
    assert.ok(rows.every(r=>r.width>=44&&r.height>=44));
    assert.ok(rows[1].top-rows[0].bottom>=11.99,JSON.stringify(rows));
  });

  scenario('surveyed visit pins, an area overview and the city-only fallback',lang,true,async({go,page,press,button,zh,store})=>{
    await go('trips/');
    const stops=[[],['palace','tiananmen-square'],['ming-tombs'],['badaling'],[]];
    const trip={preferences:{start:'2030-05-20',days:5,cities:['beijing'],arrival:'beijing',departure:'beijing',
      budget:'Comfort',pace:'Balanced',interests:['History']},checked:[],
      days:stops.map((ids,i)=>({city:'beijing',date:'2030-05-'+(20+i),kind:i===0?'arrival':i===4?'departure':'explore',stops:ids}))};
    const item={trip,id:'trip-central',name:'Beijing',updatedAt:'2030-05-01T00:00:00.000Z'};
    await openDayTrip(page,root,{activeId:item.id,items:[item]},/^(Beijing|北京) · /);
    await press('Trip options','行程选项');await press('Trip map','行程地图');
    const day=n=>page.getByRole('button',{name:new RegExp(zh?'^第 '+n+' 天 · ':'^Day '+n+' · ')}).click();
    await day(2);
    const square=button('Stop 2 Tiananmen Square','行程站点 · 2 天安门广场');
    await square.waitFor();
    await button('Stop 1 Forbidden City','行程站点 · 1 故宫').waitFor();
    await press('City order','查看城市路线');await square.waitFor({state:'hidden'});
    await press('Show visits','查看当天景点');await square.waitFor();
    await day(3);
    const way=button('Stop 1 Sacred Way · Ming Tombs','行程站点 · 1 明十三陵神路');
    await way.waitFor();
    await page.getByText(zh?/仅标出神路/:/pin marks the Sacred Way only/).waitFor();
    await day(4);await way.waitFor({state:'hidden'});
    const wall=button('Stop 1 Badaling Great Wall · approximate area','行程站点 · 1 八达岭长城 · 大致区域');
    await wall.waitFor();
    await press('Area overview','景区概览');
    await wall.waitFor();
    await page.getByText(/OpenStreetMap/).first().waitFor();
    await press('Show day map','查看当天地图');
    await day(5);await wall.waitFor({state:'hidden'});
    assert.deepEqual((await store()).items[0].trip,trip);
    await day(2);await square.click();
    await outingCover(page,'tiananmen-square',zh);
  });

  scenario('an unconfirmed water town still shows only the planning base',lang,true,async({go,page,press,zh,store})=>{
    await go('trips/');
    const trip={preferences:{start:'2030-05-20',days:3,cities:['hangzhou'],arrival:'hangzhou',departure:'hangzhou',
      budget:'Comfort',pace:'Balanced',interests:['History']},checked:[],
      days:[[],['wuzhen'],[]].map((stops,i)=>({city:'hangzhou',date:'2030-05-'+(20+i),kind:['arrival','explore','departure'][i],stops}))};
    const item={trip,id:'trip-water',name:'Hangzhou',updatedAt:'2030-05-01T00:00:00.000Z'};
    await openDayTrip(page,root,{activeId:item.id,items:[item]},/^(Hangzhou|杭州) · /);
    await press('Trip options','行程选项');await press('Trip map','行程地图');
    await page.getByRole('button',{name:zh?/^第 2 天 · /:/^Day 2 · /}).click();
    await page.getByText(zh?/尚无核实的景点坐标/:/no verified pin/).waitFor();
    assert.equal(await page.getByText(zh?'景区概览':'Area overview',{exact:true}).count(),0);
    assert.deepEqual((await store()).items[0].trip,trip);
  });

  scenario('Short rail outing keeps the base hotel',lang,true,async({go,press,next,step,skip,create,text})=>{
    await go('plan/');await press('Food','美食');await press('Chengdu','成都');await press('Chongqing','重庆');await next();
    await press('May 8, 2030','2030年5月8日');await press('May 10, 2030','2030年5月10日');await next();
    for(const n of [3,4,5,6]){await step(n);await skip()}
    await step(7);await press('Day trip to Chongqing · Stay in Chengdu','重庆一日游，仍住成都');
    await text('Return the same day. Keep your hotel in Chengdu.','当天往返，全程住在成都。');
    const trip=await create();
    assert.deepEqual(trip.days.map(d=>d.city),['chengdu','chongqing','chengdu']);
    assert.equal(trip.days[1].rail.sameDayReturn,true);
    assert.equal(trip.days[1].stops.length,2);
    assert.equal(trip.days[2].rail,undefined);
  });
}
try {
  await runChecks(checks);
  console.log('PASS',checks.length,'guided planner scenarios');
} finally { await browser.close() }
