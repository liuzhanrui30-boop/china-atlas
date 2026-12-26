import {browserClock} from './browser-clock.mjs';
// Operator only. Run with the installed tsx CLI against dist/github-pages.
// Exercise the same proposal and local save paths as the app, with recorded
// model calls and a temporary browser-only account.
import assert from 'node:assert/strict';
import {existsSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {chromium,webkit} from 'playwright';
import config from '../src/publicConfig.json' with {type:'json'};
import {cities} from '../src/catalog.ts';
import {saveTrip} from '../src/tripsStore.ts';
import {savedTool} from '../server/trip-tools.mjs';
import {timelines} from '../server/trip-view.mjs';
import {clock} from '../src/dayDetails.ts';
import {runAgent} from '../server/ai-core.mjs';
import {changeRecord,revision} from '../src/helperApply.ts';
import {helperTrip} from '../src/helperTrip.ts';
import {citySource} from './helper-fixture.mjs';
import {repairRequests} from './helper-replan-cases.mjs';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {checkProposalPosition,signedHelperVisit} from './helper-browser-fixture.mjs';
import {openDayTrip} from './day-fixture.mjs';

const wall=browserClock();
const dir=resolve('dist/github-pages'),base=new URL(config.web+'/');
assert.ok(existsSync(resolve(dir,'index.html')),'Missing dist/github-pages export');
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const lang of ['en','zh']){
    for(const [id,args,indices] of [
      ['beijing',{lessWalking:true},[1,4]],['xian',{interests:['Modern city']},[0,3]],
      ['nanjing',{interests:['Nature']},[2,3]],['suzhou',{interests:['Food']},[1,2,3]]
    ]){
      const source=citySource(id),row={...source,key:'city/'+id,updated:revision(source)};
      const proposal=await savedTool(helperTrip(row),'replan_trip',args,lang);
      const {trip}=changeRecord(row,row,proposal).after.item;
      assert.ok(indices.every(i=>trip.days[i].stops.length));
      const page=await wall.page(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,
        timezoneId:'Asia/Shanghai',serviceWorkers:'block',reducedMotion:'reduce'});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(10000);
      try{
        await page.addInitScript(value=>localStorage.setItem('china-atlas:language',value),lang);
        await page.route(/^https?:\/\//,route=>{
          const request=route.request(),url=new URL(request.url());
          if(request.method()!=='GET'){errors.push(request.method()+' '+url.pathname);return route.abort()}
          if(!url.href.startsWith(base.href))return route.abort();
          let file=resolve(dir,decodeURIComponent(url.pathname.slice(base.pathname.length)));
          if((file!==dir&&!file.startsWith(dir+sep))||!existsSync(file))return route.fulfill({status:404});
          if(statSync(file).isDirectory())file=resolve(file,'index.html');
          return route.fulfill({path:file});
        });
        await page.goto(base.href);
        await page.getByTestId('atlas-ready').waitFor();
        // Use the generated route title so the card can localize it in Chinese.
        const store=saveTrip({activeId:'',items:[]},trip);
        const title=lang==='zh'?cities[id].chinese:cities[id].name;
        await openDayTrip(page,base.href,store,title+' · ');
        for(const i of indices){
          await page.getByTestId('open-day-'+i).click();
          const sheet=page.getByTestId('day-page-'+i);
          await sheet.waitFor();
          for(const key of trip.days[i].stops)await page.getByTestId('day-item-visit:'+key).waitFor();
          assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
          await page.getByRole('button',{name:lang==='zh'?'关闭':'Close',exact:true}).click();
          await sheet.waitFor({state:'detached'});
        }
        if(id==='beijing'){
          await repairedVisits(page,lang);
          await chat(page,lang,saveTrip({activeId:'',items:[]},source.item.trip));
        }
        assert.deepEqual(errors,[]);
      }finally{await page.close()}
    }
  }
}finally{await browser.close()}

// Reopen each applied repair in the exported app. Compare the day sheet
// with the server timeline, including a walk with no catalogue stop ID.
async function repairedVisits(page,lang){
  const expected=['chengdu-teahouse','chengdu-teahouse','lane-lijiang-11','ls-potala','tower'];
  for(const [j,[q,original,name,args]] of repairRequests().entries()){
    const ids=[...new Set(original.days.map(d=>d.city))];
    const source=citySource(ids[0]);
    source.item.trip=buildTrip({...defaultPreferences(original.days.length,ids,original.plan.start),people:2});
    const row={...source,key:'city/'+source.item.id,updated:revision(source)};
    const proposal=await savedTool(helperTrip(row),name,args,lang);
    const {trip}=changeRecord(row,row,proposal).after.item;
    const views=(await timelines(proposal.trip,trip.days.length-1))(lang);
    const visits=views.flatMap((v,i)=>v.items.filter(r=>r.stop?.id===expected[j]).map(r=>({i,r})));
    assert.equal(visits.length,1,q);
    const [{i,r}]=visits;
    const title=ids.map(id=>cities[id][lang==='zh'?'chinese':'name']).join(' → ');
    await openDayTrip(page,base.href,saveTrip({activeId:'',items:[]},trip),title+' · ');
    await page.getByTestId('open-day-'+i).click();
    const item=page.getByTestId('day-item-'+r.id);
    await item.waitFor();
    assert.ok((await item.getAttribute('aria-label')).includes(clock(r.start)+'–'+clock(r.end)),q);
    await page.getByRole('button',{name:lang==='zh'?'关闭':'Close',exact:true}).click();
    await page.getByTestId('day-page-'+i).waitFor({state:'detached'});
  }
}

// One recorded call per turn. The exported app sends its actual filtered trip
// and conversation. All dates, conflicts and alternatives run through runAgent.
async function chat(page,lang,store){
  const zh=lang==='zh',t=(en,cn)=>zh?cn:en;
  const button=(...names)=>page.getByRole('button',{name:t(...names),exact:true}).first();
  const apply=button('Apply','应用'),undo=button('Undo','撤销');
  const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')));
  const key='china-atlas:trips-v2';
  await page.evaluate(({key,store})=>{
    localStorage.setItem(key,JSON.stringify(store));
    localStorage.setItem('china-atlas:helper-consent-v1','yes');
  },{key,store});
  const release=await signedHelperVisit(page);
  const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Content-Type, X-Atlas-Providers','Access-Control-Allow-Methods':'POST, OPTIONS'};
  const url=config.cloud+'/api/plan';
  const script=[
    ['replan_trip',{budget:'Value'}],
    ['move_stop',{day:2,id:'great-wall',toDay:3}],
    ['swap_days',{day:2,otherDay:4}],
    ['replan_trip',{lessWalking:true}],
    ['replan_trip',{interests:['Food']}],
    ['replan_day',{day:2,rain:true}],
    ['replan_trip',{budget:'Value'}],
  ];
  let turn=0;
  const answer=async route=>{
    const req=route.request();
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
    const {language,messages,trip}=req.postDataJSON();
    assert.equal(language,lang);assert.equal(trip.kind,'city');
    assert.doesNotMatch(JSON.stringify(trip),/Private|booking|address|spending|note/i);
    const [name,args]=script[turn++];
    if(name==='swap_days'){
      assert.equal(messages.at(-2).role,'assistant');
      assert.match(messages.at(-2).content,zh?/对调.*2.*4/:/Swap days 2 and 4/);
      assert.equal(messages.at(-1).content,t('yes, swap them','好，对调吧'));
    }
    let called=false;
    const result=await runAgent({language,messages,trip},{key:'recorded',request:async()=>{
      const choice=called?{finish_reason:'stop',message:{content:t('Check the proposed times.','请核对调整后的时间。')}}:
        {finish_reason:'tool_calls',message:{tool_calls:[{type:'function',id:'fixture',function:{name,arguments:JSON.stringify(args)}}]}};
      called=true;
      return Response.json({choices:[choice]});
    }});
    await route.fulfill({headers,json:result});
  };
  await page.route(url,answer);
  const ask=async(...names)=>{
    await page.getByRole('textbox',{name:t('Your trip or question','行程或问题')}).fill(t(...names));
    await button('Send','发送').click();
    await page.getByRole('button',{name:t('Report this answer','举报此回答'),exact:true}).nth(turns++).waitFor();
  };
  let turns=0;
  const cheaper=async()=>{
    await ask('Lower my budget','把预算调低一些');
    await apply.waitFor();
    await checkProposalPosition(page);
    const after=page.getByTestId('proposal-after-1');
    assert.equal(await after.getByText(t('After','调整后'),{exact:true}).count(),1);
    assert.doesNotMatch(await after.innerText(),/2032-/);
    assert.match(await after.innerText(),zh?/15:15–15:35.*地铁/:/15:15–15:35.*Metro/);
    await apply.click();await undo.waitFor();
    assert.equal((await data()).items[0].trip.helper.valuePlan,true);
  };
  try{
    await page.goto(new URL('assistant/',base).href);
    await button('Remove trip','移除行程').waitFor();
    await page.getByText(zh?/回答由 AI 生成/:/AI-generated answers/).first().waitFor();
    await cheaper();
    await undo.click();await undo.waitFor({state:'detached'});
    assert.deepEqual(await data(),JSON.parse(JSON.stringify(store)));
    await ask('Move the Great Wall to Tuesday','把长城移到周二');
    await page.getByText(zh?/周二.*对调.*2.*4/:/Tuesday.*Swap days 2 and 4/).waitFor();
    assert.equal(await apply.count(),0);
    const unchanged=t('Your trip has not changed.','行程没有改动。');
    assert.equal((await page.locator('body').innerText()).split(unchanged).length,2);
    await ask('yes, swap them','好，对调吧');
    await apply.click();await undo.waitFor();
    assert.deepEqual((await data()).items[0].trip.days[3].stops,['great-wall']);
    await undo.click();await undo.waitFor({state:'detached'});
    await ask('Less walking, please','想少走路');
    await button('See all changes','查看全部调整').click();
    await page.getByText(zh?/1 小时 30 分钟.*长廊/:/1 hr 30 min.*Long Corridor/).first().waitFor();
    await button('Keep as is','保持原样').click();
    await ask('Replan around food','多安排些美食');
    await apply.waitFor();
    const more=button('See all changes','查看全部调整');
    if(await more.count())await more.click();
    assert.equal(await page.getByText(zh?/只有 2 处.*美食/:/only 2 suitable food stops/).count(),1);
    await button('Keep as is','保持原样').click();
    await ask('Plan day 2 for rain and book the museum for me.','第二天改成室内景点，并帮我预约博物馆。');
    await apply.waitFor();await checkProposalPosition(page);
    const card=page.getByTestId('helper-proposal');
    // Day three already suggests the Capital Museum. Day two has a
    // full gallery visit, with its actual clock shown on the proposal.
    const original=helperTrip({kind:'city',item:store.items[0]});
    const expected=await savedTool(original,'replan_day',{day:2,rain:true},lang);
    const visit=(await timelines(expected.trip,1))(lang)[1].items.find(r=>r.outing==='extra:rain:798');
    assert.ok(visit&&visit.end-visit.start>=150);
    const range=clock(visit.start)+'–'+clock(visit.end);
    await card.getByText(zh?/798 艺术区画廊/:/Galleries at 798/).first().waitFor();
    assert.ok((await card.innerText()).includes(range));
    const booking=t('China Atlas does not book or pay for you.','China Atlas 不代订，也不代付款。');
    assert.equal((await page.locator('body').innerText()).split(booking).length,2);
    assert.ok(!(await card.innerText()).includes(booking));
    await apply.click();await undo.waitFor();
    const rainy=await data();
    assert.deepEqual(rainy.items[0].trip.days[1].timing['extra:rain:798'],{});
    await undo.click();await undo.waitFor({state:'detached'});
    assert.deepEqual(await data(),JSON.parse(JSON.stringify(store)));
    await cheaper();
    assert.equal(turn,script.length);
    await page.goto(new URL('trips/',base).href);
    await page.getByRole('button',{name:t('Beijing · ','北京 · ')}).click();
    await page.getByTestId('open-day-0').click();
    const move=page.getByTestId('day-item-move:drum-tower');
    await move.waitFor();
    assert.match(await move.innerText(),zh?/地铁/:/Metro/);
    assert.match(await move.getAttribute('aria-label'),/15:15–15:35/);
    await button('Close','关闭').click();
    await openDayTrip(page,base.href,rainy,t('Beijing · ','北京 · '));
    await page.getByTestId('open-day-1').click();
    const gallery=page.getByTestId('day-item-visit:798');
    await gallery.waitFor();
    assert.ok((await gallery.getAttribute('aria-label')).includes(range));
  }finally{
    await page.unroute(url,answer);
    await release();
  }
}
