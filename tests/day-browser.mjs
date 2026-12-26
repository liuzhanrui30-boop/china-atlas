import {assertWorkerDate,browserClock,reviewStart} from './browser-clock.mjs';
// Operator-only, against the unmodified Pages export. Real service worker for
// offline reload, independent browser contexts for every scenario.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync,statSync} from 'node:fs';
import {resolve,sep,extname} from 'node:path';
import {chromium} from 'playwright';
import notices from '../src/notices.json' with {type:'json'};
import xian from '../src/sightGuides/xian.json' with {type:'json'};
import settings from '../src/publicConfig.json' with {type:'json'};
import {planStatusFixture} from './plan-status-fixture.mjs';
import {cityDays,closeHotelCard,dayStore,openDayTrip} from './day-fixture.mjs';

const wall=browserClock(reviewStart);
const dir=resolve('dist/github-pages'),base=new URL(settings.web).pathname+'/';
const mime={'.webmanifest':'application/manifest+json','.js':'application/javascript','.css':'text/css',
  '.html':'text/html; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png',
  '.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon','.mp4':'video/mp4'};
const server=createServer((req,res)=>{
  try{
    const path=new URL(req.url,'http://127.0.0.1').pathname;
    let file=resolve(dir,decodeURIComponent(path.slice(base.length)));
    if(!path.startsWith(base)||file!==dir&&!file.startsWith(dir+sep))throw Error('outside export');
    if(statSync(file).isDirectory())file=resolve(file,'index.html');
    const bytes=readFileSync(file);
    const content=path===base+'offline-worker.js'?wall.worker(bytes):bytes;
    res.setHeader('Date',new Date().toUTCString());
    res.writeHead(200,{'Content-Type':mime[extname(file)]??'application/octet-stream','Content-Length':content.length});
    res.end(content);
  }catch{res.writeHead(404);res.end()}
});
const errors=[];
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||'chrome'});
try{
  await new Promise((done,reject)=>server.once('error',reject).listen(0,'127.0.0.1',done));
  const root='http://127.0.0.1:'+server.address().port+base;
  for(const lang of ['en','zh']){
    const z=lang==='zh',t=(en,zh)=>z?zh:en;
    async function scenario(name,run,offline=false,fixture){
      let p;
      const failures=[];
      try{
        p=await wall.page(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'reduce',
          timezoneId:'Asia/Shanghai',serviceWorkers:offline?'allow':'block'});
        p.on('pageerror',error=>failures.push(error.message));
        p.setDefaultTimeout(12000);
        await p.context().route('https://**/*',r=>r.abort());
        if(fixture?.helper)await p.route('**/api/plan/status',route=>route.fulfill({
          headers:{'Access-Control-Allow-Origin':'*'},json:planStatusFixture(route.request(),{enabled:true,email:true})
        }));
        await p.addInitScript(lang=>localStorage.setItem('china-atlas:language',lang),lang);
        if(fixture?.now)await wall.set(fixture.now);
        await p.goto(root);
        await p.getByTestId('atlas-ready').waitFor();
        if(offline){
          await p.waitForFunction(()=>navigator.serviceWorker.controller?.state==='activated',undefined,{timeout:45000});
          await assertWorkerDate(p);
        }
        await openDayTrip(p,root,fixture?.data,fixture?.name);
        const page=i=>p.getByTestId('day-page-'+i),item=id=>p.getByTestId('day-item-'+id);
        const open=async(i=1)=>{await p.getByTestId('open-day-'+i).click();await page(i).waitFor()};
        const click=(en,zh)=>p.getByRole('button',{name:t(en,zh),exact:true}).click();
        const details=p.getByTestId('day-item-details');
        const edit=async(id='visit:palace')=>{await item(id).click();await click('Edit item','编辑安排')};
        const trip=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items[0].trip);
        const undo=async()=>{
          await click('Undo','撤销');
          await p.getByRole('button',{name:t('Undo','撤销'),exact:true}).waitFor({state:'hidden'});
          const day=(await trip()).days[1];
          assert.deepEqual(day.stops,['palace','jingshan']);assert.equal(day.timing,undefined);
        };
        await run({p,page,item,open,click,edit,details,trip,undo});
        assert.deepEqual(failures,[]);
        console.log('PASS',lang,name);
      }catch(cause){
        const failure=new Error(lang+' · '+name+' — '+cause.message+' '+failures.join(' '),{cause});
        errors.push(failure);console.error(failure.message);
      }finally{await p?.close()}
    }
    for(const [en,cn,prefix] of [
      ['Ask about this day','问问这一天',t('Day 2, ','第 2 天，')],
      ['Change this day','调整这一天',t('Change day 2, ','帮我调整第 2 天，')],
      ['Change my trip','调整我的行程',t('Change my trip, ','帮我调整行程，')]
    ])await scenario(en,async({p,open,click,trip})=>{
      const original=await trip();
      if(en==='Change my trip')await click('Trip options','行程选项');else await open(1);
      await click(en,cn);
      await p.getByRole('button',{name:t('Remove trip','移除行程'),exact:true}).waitFor();
      assert.equal(await p.getByRole('textbox',{name:t('Your trip or question','行程或问题')}).inputValue(),prefix);
      assert.deepEqual(await trip(),original);
    },false,{helper:true});
    const cityNight=structuredClone(dayStore);
    const firstVisit=cityNight.items[0].trip;
    firstVisit.firstVisit=true;
    firstVisit.days[5].stops.push('bund');
    firstVisit.days[6].stops=[];
    await scenario('a first visit keeps the Bund after dinner',async({p,open,item,details,trip})=>{
      await open(5);
      const bund=item('visit:bund');
      assert.match(await bund.getAttribute('aria-label'),/^(19|2[0-3]):/);
      const ids=await p.getByTestId('day-timeline').locator('[data-testid^="day-item-"]').evaluateAll(rows=>rows.map(r=>r.dataset.testid));
      assert.ok(ids.indexOf('day-item-dinner')>=0&&ids.indexOf('day-item-dinner')<ids.indexOf('day-item-move:bund'));
      assert.ok(ids.indexOf('day-item-move:bund')<ids.indexOf('day-item-visit:bund'));
      await bund.click();assert.match(await details.innerText(),/Chen Yi Square|陈毅广场/);
      assert.deepEqual((await trip()).days[5].stops,firstVisit.days[5].stops);
    },false,{data:cityNight});

    const lintong=structuredClone(cityNight);
    lintong.items[0].trip.fillGaps=true;
    await scenario('the warrior pits and palace fit either side of lunch',async({p,open,item,details})=>{
      await open(3);
      const pits=item('visit:army'),palace=item('visit:huaqing');
      await item('move:army').click();
      assert.match(await details.innerText(),t(/Estimate · 1 hr 5 min\b/,/估算 · 1 小时 5 分钟/));
      assert.match(await details.innerText(),/Taxi|出租车/);
      assert.match(await pits.getAttribute('aria-label'),t(/^10:05–13:35 .* · 3 hr 30 min$/,/^10:05–13:35 .* · 3 小时 30 分钟$/));
      assert.equal(await item('resume:army').count(),0);
      const ids=await p.getByTestId('day-timeline').locator('[data-testid^="day-item-"]').evaluateAll(rows=>rows.map(r=>r.dataset.testid));
      const required=['visit:army','lunch','rest','move:huaqing','visit:huaqing','return'];
      assert.deepEqual(ids.filter(id=>required.includes(id.slice('day-item-'.length))),required.map(id=>'day-item-'+id));
      await pits.click();
      assert.match(await details.innerText(),/Walking order|游览顺序/);
      const walk=await details.getByText(/^1 · (North entrance|北门)/).innerText();
      const durations=t(
        ['30 min','1 hr 5 min','30 min','50 min','35 min'],
        ['30 分钟','1 小时 5 分钟','30 分钟','50 分钟','35 分钟']);
      const steps=xian.find(guide=>guide.id==='army').steps;
      assert.equal(steps.length,durations.length);
      assert.deepEqual(walk.split(/\r?\n/),steps.map(({name},i)=>(i+1)+' · '+name[+z]+' · '+durations[i]));
      assert.match(await palace.getAttribute('aria-label'),t(/^15:15–17:55 .* · 2 hr 40 min$/,/^15:15–17:55 .* · 2 小时 40 分钟$/));
      await palace.click();
      assert.match(await details.innerText(),/华清路38号/);
    },false,{data:lintong});

    await scenario('local dinner, usual ingredients and the waiter card',async({open,item,details,click,p})=>{
      await open();
      await item('dinner').click();
      assert.match(await details.innerText(),/北京烤鸭/);
      assert.match(await details.innerText(),/běijīng kǎoyā/);
      assert.match(await details.innerText(),/Usually contains gluten|通常含麸质/);
      await click('Show to waiter','出示给服务员');
      await p.getByText(/请问有北京烤鸭/).first().waitFor();
    });
    await scenario('the food lanes lead to dinner in the Muslim Quarter',async({open,item})=>{
      await open(2);
      assert.match(await item('dinner').innerText(),/Muslim Quarter|回民街/);
    });

    const yanji=structuredClone(dayStore);
    yanji.items[0].name='Yanji';
    yanji.items[0].trip={
      preferences:{start:'2027-04-07',days:4,cities:['yanji'],arrival:'yanji',departure:'yanji',
        pace:'Full',budget:'Comfort',interests:['Nature']},
      firstVisit:true,fillGaps:true,checked:[],
      days:[['yj-river'],['yj-changbai'],['yj-folk','yj-museum','yj-university'],['yj-market']].map((stops,i)=>({
        date:'2027-04-'+String(7+i).padStart(2,'0'),kind:i===0?'arrival':i===3?'departure':'explore',city:'yanji',stops,
      })),
    };
    await scenario('Changbai train connections and the overnight suggestion',async({p,open,item,details,click})=>{
      await open(1);
      for(const [id,first,last] of [['move:yj-changbai',35,50],['return',50,35]]){
        assert.match(await item(id).getAttribute('aria-label'),t(/ · 3 hr 15 min · est\.$/,/ · 3 小时 15 分钟 · 估算$/));
        await item(id).click();
        const body=await details.innerText();
        assert.match(body,/Yanji West|延吉西站/);
        assert.match(body,/Changbaishan station|长白山站/);
        assert.ok(body.includes(t(
          'To station '+first+' min · At station 30 min · Train 1 hr 20 min · Onward '+last+' min',
          '前往车站 '+first+' 分钟 · 进站候车 30 分钟 · 火车 1 小时 20 分钟 · 出站接驳 '+last+' 分钟')),body);
        await item(id).click();
      }
      await click('Before you go','出门前');
      await p.getByText(/round trip takes longer.*night|往返用时比游览还长.*住一晚/).first().waitFor();
    },false,{data:yanji,name:/^(Yanji|延吉)/});

    const exhibition=structuredClone(dayStore);
    exhibition.items[0].name='Shanghai';
    exhibition.items[0].trip={
      preferences:{start:'2027-11-12',days:5,cities:['shanghai'],arrival:'shanghai',departure:'shanghai',
        pace:'Balanced',budget:'Comfort',interests:['History']},
      checked:[],days:[12,13,14,15,16].map((d,i)=>({date:'2027-11-'+d,city:'shanghai',
        kind:i===0?'arrival':i===4?'departure':'explore',stops:i>0&&i<4?['sh-museum']:[]})),
    };
    await scenario('each museum date and the pre-trip list use the same exhibition window',async({p,open,page,click})=>{
      const body=notices.find(n=>n.id==='sh-museum').text[z?1:0];
      for(const i of [1,2,3]){
        await open(i);
        const day=page(i);
        assert.equal(await day.getByText(body,{exact:true}).count(),i===3?0:1);
        if(i!==3){
          const notice=day.getByTestId('notice-sh-museum-2027-11-'+(12+i));
          await notice.getByRole('button').click();
          await notice.getByRole('link').waitFor();
        }
        await click('Close','关闭');await day.waitFor({state:'detached'});
      }
      await click('Trip options','行程选项');await click('Prepare','行前准备');
      await p.getByTestId('notice-sh-museum-2027-11-13').waitFor();
      await p.getByTestId('notice-sh-museum-2027-11-14').waitFor();
      assert.equal(await p.getByText(body,{exact:true}).count(),2);
      assert.equal(await p.getByTestId('notice-sh-museum-2027-11-15').count(),0);
    },false,{data:exhibition,name:/^(Shanghai|上海)/,now:'2026-12-24T02:14:00Z'});

    const closed=structuredClone(dayStore);
    closed.items[0].name='Luoyang';
    closed.items[0].trip={
      preferences:{start:'2027-01-13',days:3,cities:['luoyang'],arrival:'luoyang',departure:'luoyang',
        pace:'Balanced',budget:'Comfort',interests:['History']},
      checked:[],days:[13,14,15].map((d,i)=>({date:'2027-01-'+d,city:'luoyang',
        kind:i===0?'arrival':i===2?'departure':'explore',stops:i===1?['ly-museum']:[]})),
    };
    await scenario('a saved museum visit stays intact until the traveller accepts a replacement',async({open,page,item,trip,click})=>{
      await open(1);
      const day=page(1);
      await day.getByTestId('notice-ly-museum-2027-01-14').getByText(t('Closed for now','暂时关闭'),{exact:true}).waitFor();
      await day.getByText(/usually closed on this date|在这一天通常不开放/).waitFor();
      assert.equal(await item('visit:ly-museum').count(),0);
      assert.deepEqual((await trip()).days[1].stops,['ly-museum']);
      await day.getByRole('button',{name:/^(Use |改为)/}).click();
      await day.getByTestId('notice-ly-museum-2027-01-14').waitFor({state:'hidden'});
      const stops=(await trip()).days[1].stops;
      assert.ok(stops.length&&!stops.includes('ly-museum'));
      await item('visit:'+stops[0]).waitFor();
      await click('Undo','撤销');
      await day.getByTestId('notice-ly-museum-2027-01-14').waitFor();
      assert.deepEqual((await trip()).days[1].stops,['ly-museum']);
    },false,{data:closed,name:/^(Luoyang|洛阳)/,now:'2026-12-24T02:14:00Z'});

    const river=structuredClone(dayStore);
    river.items[0].name='Guilin';
    river.items[0].trip={
      preferences:{start:'2030-05-20',days:4,cities:['guilin'],arrival:'guilin',departure:'guilin',
        pace:'Balanced',budget:'Comfort',interests:['Nature'],people:3,childAges:[5]},
      firstVisit:true,fillGaps:true,checked:[],
      days:[['elephant-hill'],['li-river'],['yulong-river'],[]].map((stops,i)=>({
        date:'2030-05-'+(20+i),kind:i===0?'arrival':i===3?'departure':'explore',city:'guilin',stops,
      })),
    };
    await scenario('a river cruise changes the overnight area',async({open,item,details,click})=>{
      await open();
      assert.match(await item('pack').innerText(),/Guilin centre|桂林市中心/);
      await item('bags').click();assert.match(await details.innerText(),/cruise operator|游船公司/);
      await item('visit:li-river').click();assert.match(await details.innerText(),/磨盘山/);
      assert.match(await item('checkin').innerText(),/Yangshuo|阳朔/);
      await item('visit:li-river').click();await click('Close','关闭');await open(2);
      assert.match(await item('leave').innerText(),/Yangshuo|阳朔/);
      await item('visit:yulong-river').click();assert.match(await details.innerText(),/遇龙河/);
      assert.match(await details.innerText(),/阳朔遇龙桥/);
    },false,{data:river,name:/^(Guilin|桂林)/});

    await scenario('open, inspect and collapse',async({p,open,item,details,click})=>{
      await open();assert.ok(await p.locator('[data-testid^="day-item-"]').count()>=10);
      const row=item('visit:palace');
      assert.equal(await row.getAttribute('aria-expanded'),'false');await row.click();
      assert.equal(await row.getAttribute('aria-expanded'),'true');
      assert.match(await details.innerText(),/故宫博物院/);assert.match(await details.innerText(),/Palace Museum/);
      await row.click();await details.waitFor({state:'hidden'});
      await item('lunch').click();await click('Show to waiter','出示给服务员');
      await p.getByText(/请问有/).waitFor();await click('Close','关闭');
      assert.equal(await item('lunch').getAttribute('aria-expanded'),'true');
      await item('move:palace').click();await click('Show to driver','给司机看');
      await p.getByText(/麻烦送我到/).waitFor();await click('Close','关闭');
      assert.equal(await item('move:palace').getAttribute('aria-expanded'),'true');
      await click('Navigate','导航');await click('Show to driver','给司机看');
      await p.getByText(/麻烦送我到/).waitFor();await click('Close','关闭');
      await p.getByRole('button',{name:/Amap|高德/}).waitFor();await click('Close','关闭');
      await p.getByRole('button',{name:t('Edit item','编辑安排'),exact:true}).waitFor();
      assert.equal(await item('move:palace').getAttribute('aria-expanded'),'true');
    });
    await scenario('a fast second close leaves the overview open',async({p,open,click})=>{
      await open();await click('Before you go','出门前');
      await p.emulateMedia({reducedMotion:'no-preference'});
      await click('Show to driver','给司机看');
      await closeHotelCard(p,/私人地址 425/,lang,true);
      await p.getByTestId('open-day-1').waitFor();
    });
    await scenario('cancel a replacement or a conflict without losing the draft',async({p,open,edit,click,item})=>{
      await open();await edit();
      const time=p.getByLabel(t('Start time','开始时间'),{exact:true});
      await time.fill('21:00');
      await click('Replace visit','替换景点');await p.getByTestId('day-choice-beihai').waitFor();
      await click('Close','关闭');assert.equal(await time.inputValue(),'21:00');
      await click('Save time','保存时间');await p.getByTestId('day-conflict').waitFor();
      await click('Close','关闭');assert.equal(await time.inputValue(),'21:00');
      await click('Close','关闭');assert.equal(await item('visit:palace').getAttribute('aria-expanded'),'true');
    });
    await scenario('add a note with a compact viewport',async({p,open,click,trip})=>{
      await open();await click('Add note','添加事项');
      await p.setViewportSize({width:320,height:420});
      await p.getByLabel(t('Title','标题'),{exact:true}).fill('R4');
      const field=p.getByLabel(t('Note','备注'),{exact:true});
      await field.fill(t('Meet in the lobby','在大堂见'));
      await p.keyboard.press('ArrowLeft');
      await click('Save note','保存事项');
      await p.getByText('R4',{exact:true}).waitFor();
      assert.equal((await trip()).days[1].custom[0].note,t('Meet in the lobby','在大堂见'));
    });
    await scenario('narrow day actions and secondary labels',async({p,open,item,details})=>{
      await p.setViewportSize({width:320,height:844});await open();
      const buttons=p.getByTestId('day-actions').getByRole('button');
      const [first,second]=await buttons.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().toJSON()));
      assert.ok(first.width>=44&&first.height>=44&&second.width>=44&&second.height>=44);
      assert.ok(second.left-first.right>=16||second.top-first.bottom>=12);
      const color=el=>getComputedStyle(el).color;
      const total=p.getByTestId('day-page-1').getByText(/Est\. .*km on foot|预计步行/);
      assert.equal(await total.evaluate(color),await item('breakfast').getByText('09:00',{exact:true}).evaluate(color));
      await item('visit:palace').click();
      const label=details.getByText(t('Why stop here','看点'),{exact:true});
      const link=details.getByText(t('Edit item','编辑安排'),{exact:true});
      assert.notEqual(await label.evaluate(color),await link.evaluate(color));
    });
    await scenario('free time accounts for the waits on arrival, sightseeing and departure',async({open,click,item})=>{
      await open(0);
      for(const [i,id,start,end] of [[0,'free:dinner','14:45','17:30'],[1,'free:dinner','15:00','17:30'],[6,'free:pickup','12:25','15:45']]){
        if(i!==0)await open(i);
        const row=await item(id).innerText();
        assert.ok(row.includes(t('Free time','自由时间'))&&row.includes(start)&&row.includes(end),row);
        if(i===6)assert.doesNotMatch(row,/hotel|酒店/i);
        await click('Close','关闭');
      }
    });
    await scenario('add a nearby walk to a saved day and undo',async({open,p,item,details,click,trip,undo})=>{
      await open();
      const gap=item('free:dinner'),dinner=await item('dinner').innerText();
      await gap.click();
      const choices=details.getByRole('button',{name:/^(Add to this day|添加到当天) · /});
      assert.ok([2,3].includes(await choices.count()));
      const original=(await trip()).days[1];
      assert.equal(original.timing,undefined);
      await choices.first().click();
      await p.getByRole('button',{name:t('Undo','撤销'),exact:true}).waitFor();
      const entry=Object.keys((await trip()).days[1].timing).find(k=>k.startsWith('extra:dinner:'));
      assert.ok(entry);
      const stop=entry.slice('extra:dinner:'.length);
      await item('visit:'+stop).waitFor();
      assert.equal(stop,'temple-heaven');
      assert.equal(await item('resume-route:'+stop).count(),0);
      assert.ok(dinner.includes(t('Imperial centre','皇城中心')));
      assert.equal(await item('dinner').innerText(),dinner.replace(t('Imperial centre','皇城中心'),t('Southern centre','南城')));
      await item('visit:'+stop).click();
      await details.getByRole('button',{name:t('Remove visit','移除景点'),exact:true}).click();
      await item('visit:'+stop).waitFor({state:'detached'});
      await click('Undo','撤销');await item('visit:'+stop).waitFor();
      await undo();await gap.waitFor();
      assert.deepEqual((await trip()).days[1],original);
    });
    await scenario('arrows, keyboard, reload and browser Back',async({p,page,click,open})=>{
      await open();await click('Next day','后一天');await page(2).waitFor();
      await click('Previous day','前一天');await page(1).waitFor();
      await p.keyboard.press('ArrowLeft');await page(0).waitFor();
      await p.keyboard.press('ArrowRight');await page(1).waitFor();
      await p.reload();await page(1).waitFor();
      await p.goBack();await page(1).waitFor({state:'detached'});
      await p.getByTestId('open-day-1').waitFor();
      await p.goForward();await page(1).waitFor();
    });
    await scenario('touch swipe in both directions',async({p,page,open})=>{
      await open();
      const cdp=await p.context().newCDPSession(p);
      for(const [x,end,day] of [[320,60,2],[60,320,1]]){
        for(let i=0;i<=6;i++)await cdp.send('Input.dispatchTouchEvent',{type:i?'touchMove':'touchStart',
          touchPoints:[{x:x+(end-x)*i/6,y:355}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page(day).waitFor();
      }
    });
    await scenario('offline first open, reload and change city',async({p,open,item,details,page,click})=>{
      await p.context().setOffline(true);
      await open();await p.reload();await page(1).waitFor();await item('visit:palace').click();
      assert.match(await details.innerText(),/Meridian Gate|午门/);
      await click('Next day','后一天');await page(2).waitFor();await item('visit:muslim-quarter').click();
      assert.match(await details.innerText(),/Beiyuanmen|北院门/);
    },true);
    await scenario('print view and downloaded itinerary',async({p,open,click})=>{
      await open();await click('Print view','打印预览');
      const preview=await p.getByTestId('day-print').innerText();
      assert.match(preview,/Free time|自由时间/);assert.match(preview,/Meridian Gate|午门/);assert.doesNotMatch(preview,/私人地址/);
      const [download]=await Promise.all([p.waitForEvent('download'),click('Download printable day','下载打印版')]);
      const html=readFileSync(await download.path(),'utf8');
      assert.match(html,/Free time|自由时间/);assert.match(html,/Meridian Gate|午门/);assert.match(html,/Breakfast|早餐/);assert.doesNotMatch(html,/私人地址|<script/i);
    });
    for(const [type,i,visit,meal,ride] of cityDays)await scenario(type+' details',async({open,item,details})=>{
      await open(i);
      for(const id of [visit,meal,ride]){
        await item(id).click();await details.waitFor();assert.ok((await details.innerText()).length>12);
        await item(id).click();await details.waitFor({state:'hidden'});
      }
    });
    for(const [field,zh,value] of [['Start time','开始时间','10:00'],['Length in minutes','时长（分钟）','135']]){
      await scenario(field+' and undo',async({p,open,item,edit,trip,click,undo})=>{
        await open();const before=await item('rest').innerText();
        await edit();await p.getByLabel(t(field,zh),{exact:true}).fill(value);await click('Save time','保存时间');
        await p.getByRole('button',{name:t('Undo','撤销'),exact:true}).waitFor();
        assert.notEqual(await item('rest').innerText(),before);
        const editValue=(await trip()).days[1].timing['visit:palace'];
        assert.equal(field==='Start time'?editValue.at:editValue.minutes,field==='Start time'?600:135);
        await undo();assert.equal(await item('rest').innerText(),before);
      });
    }
    for(const [label,zh,expected] of [
      ['Move later','往后移',['jingshan','palace']],['Move earlier','往前移',['jingshan','palace']],
      ['Remove visit','移除景点',['jingshan']],['Replace visit','替换景点',['beihai','jingshan']],
      ['Add visit','添加景点',['palace','jingshan','beihai']],
    ])await scenario(label+' and undo',async({p,open,edit,click,trip,undo})=>{
      await open();if(label!=='Add visit')await edit(label==='Move earlier'?'visit:jingshan':'visit:palace');
      await click(label,zh);
      if(expected.includes('beihai'))await p.getByTestId('day-choice-beihai').click();
      await p.getByRole('button',{name:t('Undo','撤销'),exact:true}).waitFor();
      assert.deepEqual((await trip()).days[1].stops,expected);await undo();
    });
    for(const [field,zh,value] of [['Start time','开始时间','21:00'],['Length in minutes','时长（分钟）','600']]){
      await scenario(field+' conflict, one-tap fix and undo',async({p,open,edit,click,trip,undo})=>{
        await open();await edit();await p.getByLabel(t(field,zh),{exact:true}).fill(value);
        await click('Save time','保存时间');
        assert.match(await p.getByTestId('day-conflict').innerText(),/16:00/);
        assert.equal((await trip()).days[1].timing,undefined);
        await p.getByRole('button',{name:/^(Fit to day|按可用时段调整)/}).click();
        await p.getByTestId('day-conflict').waitFor({state:'hidden'});await undo();
      });
    }
    await scenario('long addition moves earlier, then undo',async({p,open,click,trip,undo})=>{
      await open();await click('Add visit','添加景点');await p.getByTestId('day-choice-great-wall').click();
      await p.getByTestId('day-conflict').waitFor();
      assert.deepEqual((await trip()).days[1].stops,['palace','jingshan']);
      await click('Move visit earlier','提前游览');
      await p.getByTestId('day-item-visit:great-wall').waitFor();
      assert.deepEqual((await trip()).days[1].stops.slice().sort(),['great-wall','jingshan','palace']);await undo();
    });
    for(const [savedStart,savedEnd,minutes] of [['15:30','16:40',930],['15:45','16:55',945]]){
      await scenario('direct rides to the wall and back fit a saved '+savedStart+' start',async({p,open,edit,click,item,trip,undo})=>{
        await open();await edit('visit:jingshan');
        await p.getByLabel(t('Start time','开始时间'),{exact:true}).fill(savedStart);
        await click('Save time','保存时间');await p.getByRole('button',{name:t('Undo','撤销'),exact:true}).waitFor();
        const previous=(await trip()).days[1];
        await edit();await click('Replace visit','替换景点');await p.getByTestId('day-choice-great-wall').click();
        await item('visit:great-wall').waitFor();
        assert.equal(await p.getByTestId('day-conflict').count(),0);
        for(const [id,start,end] of [
          ['move:great-wall','08:00','09:45'],['visit:great-wall','09:45','12:30'],['lunch','12:30','13:20'],
          ['rest','13:20','13:40'],['move:jingshan','13:40','15:25'],['visit:jingshan',savedStart,savedEnd],
        ]){
          const row=await item(id).innerText();
          assert.ok(row.includes(start)&&row.includes(end),id+' '+row);
        }
        const day=(await trip()).days[1];
        assert.deepEqual(day.stops,['great-wall','jingshan']);
        assert.equal(day.timing['visit:jingshan'].at,minutes);
        await click('Undo','撤销');assert.deepEqual((await trip()).days[1],previous);await undo();
      });
    }
    for(const mode of ['order','replace']){
      await scenario(mode+' conflicts with a saved start, resolve and undo both changes',async({p,open,edit,click,trip,undo})=>{
        await open();await edit('visit:jingshan');
        await p.getByLabel(t('Start time','开始时间'),{exact:true}).fill(mode==='replace'?'15:15':'15:30');
        await click('Save time','保存时间');await p.getByRole('button',{name:t('Undo','撤销'),exact:true}).waitFor();
        const previous=(await trip()).days[1];
        await edit();
        if(mode==='replace'){
          await click('Replace visit','替换景点');await p.getByTestId('day-choice-great-wall').click();
        }else await click('Move later','往后移');
        await p.getByTestId('day-conflict').waitFor();
        assert.deepEqual((await trip()).days[1],previous);
        if(mode==='replace')assert.match(await p.getByTestId('day-conflict').innerText(),/15:25/);
        await p.getByRole('button',{name:/^(Use |改为|Fit to day|按可用时段调整)/}).click();
        await p.getByTestId('day-conflict').waitFor({state:'hidden'});
        assert.notDeepEqual((await trip()).days[1],previous);
        await click('Undo','撤销');assert.deepEqual((await trip()).days[1],previous);await undo();
      });
    }
    await scenario('saved time survives reload',async({p,open,edit,click,item})=>{
      await open();await edit();await p.getByLabel(t('Start time','开始时间'),{exact:true}).fill('10:00');
      await click('Save time','保存时间');await p.getByRole('button',{name:t('Undo','撤销'),exact:true}).waitFor();
      await p.reload();await item('visit:palace').waitFor();assert.match(await item('visit:palace').innerText(),/10:00/);
    });
  }
}finally{await browser.close();server.close()}
if(errors.length)throw new AggregateError(errors,errors.map(e=>e.message).join('\n'));
