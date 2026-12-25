import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {places} from '../src/catalog.ts';
import {toChinese} from '../src/language.ts';
import {findKnowHow} from '../src/knowHowIndex.ts';
import {findSections,guideIndex} from '../src/guideSearch.ts';
import {searchAtlas} from '../src/discovery.ts';
import {sightsInText} from '../src/sightNames.ts';
import {sightTitle} from '../src/sightTitle.ts';
import {gateKey,ticketGates,wayfinding} from '../src/wayfinding.ts';
import {findRoute,previewRoute,routeId} from '../src/routeGuide.ts';
import {matchesRoute,clearFilter} from '../src/routeFilter.ts';
import {parseTripPrompt} from '../src/tripPrompt.ts';
import {helperTrip} from '../src/helperTrip.ts';
import {readSharedTrip,tripCode} from '../src/transfer.ts';
import {project} from '../src/backupSchema.ts';
import {sharedSummary} from '../src/sharedDays.ts';
import {defaultRegionPlan,regionalGuide,visitName} from '../src/regionPlan.ts';
import {regionalTasks} from '../src/regionTasks.ts';
import {tripRange} from '../src/dateText.ts';
import {durationText,railDuration} from '../src/durationText.ts';
import {money} from '../src/regionBudget.ts';
import {estimateText} from '../src/dayDetails.ts';
import {logisticsText,tripStats} from '../src/reviewText.ts';
import {cardNotes} from '../src/helperApply.ts';

const source=file=>readFileSync('src/'+file,'utf8');

test('each translated search suggestion opens the same practical guide',()=>{
  for(const [en,zh,id] of [['Alipay','支付宝','pay-setup'],['Toilet','厕所','toilets'],['Tax refund','退税','refund']]){
    assert.equal(toChinese(en),zh);
    for(const query of [en,zh])assert.equal(findKnowHow(query,3)[0].id,id);
  }
});

test('only ferry and cruise choices ask for a pier, including when opened by address',()=>{
  assert.equal(gateKey('sh-museum'),'sh3');
  for(const [key,choice] of Object.entries(ticketGates)){
    const pier=key==='fj0'||key==='gx0';
    assert.equal(!!choice.pier,pier);
    for(const gate of choice.list)for(const zh of [false,true])
      assert.equal(wayfinding(gate.pin,zh).choice,choice);
  }
  assert.match(source('PlacePage.tsx'),/choice\.pier\?t\('Match the pier to your ticket','按票面核对码头'\):t\('Match the entrance to your ticket','按票面核对入口'\)/);
});

test('old and current sight and route names lead to the same stop and plan in search and Helper',()=>{
  const index=guideIndex(places),classic=findRoute('classic-china');
  const preview=previewRoute(classic,places,{start:'2032-04-10'});
  assert.equal(routeId(classic),'classic-china');
  assert.equal(classic.name,'Classic China');
  assert.equal(toChinese(classic.name),'初见中国');
  for(const query of ["The first-timer's classic",'The first-timer’s classic','初访中国经典线','Classic China','初见中国']){
    assert.equal(findSections(index,query)[0].title,classic.name);
    assert.ok(matchesRoute(preview,{...clearFilter,query},[]),query);
    const request=parseTripPrompt(query);
    assert.equal(request.issue,undefined,query);
    assert.deepEqual(request.preferences.cities,classic.cities);
    assert.equal(request.preferences.days,8);
    assert.deepEqual(request.preferences.allocation,[3,2,3]);
  }
  const palace=places.find(p=>p.id==='palace'),stop=regionalGuide('bj').stops[0];
  assert.equal(palace.name,'Palace Museum');
  assert.equal(toChinese(palace.name),'故宫博物院');
  assert.equal(sightTitle(palace.name),'Forbidden City');
  assert.equal(sightTitle('Forbidden City · Palace Museum'),'Forbidden City');
  assert.equal(toChinese(sightTitle(palace.name)),'故宫');
  assert.equal(visitName(stop,'en'),'Forbidden City');
  assert.equal(visitName(stop,'zh'),'故宫');
  assert.equal(visitName(stop,'en',true),'The Palace Museum’s central axis');
  assert.equal(sightTitle('National Palace Museum'),'National Palace Museum');
  for(const query of ['Palace Museum','Forbidden City · Palace Museum','Forbidden City','故宫博物院','故宫']){
    assert.equal(searchAtlas(query,places).places[0].id,'palace',query);
    assert.deepEqual(sightsInText(query,places),['palace']);
    assert.deepEqual(parseTripPrompt(query).preferences.cities,['beijing']);
  }
});

test('a renamed display title preserves local names, backup data, shared and team links and Helper IDs',()=>{
  const {trip}=previewRoute(findRoute('classic-china'),places,{start:'2032-04-10'});
  const stops=trip.days.map(d=>d.stops);
  assert.ok(stops.flat().includes('palace'));
  for(const name of ['The first-timer’s classic','初访中国经典线','Classic China','初见中国','Palace Museum','故宫博物院','Forbidden City','故宫']){
    const item={name,customName:true,trip,id:'trip-local',updatedAt:'2032-01-02T01:00:00Z'};
    const saved=project('city',item.id,JSON.parse(JSON.stringify(item)),false);
    assert.equal(saved.name,name);
    assert.deepEqual(saved.trip.days.map(d=>d.stops),stops);
    assert.deepEqual(helperTrip({kind:'city',item}).days.map(d=>d.stops),stops);
    for(const team of [false,true]){
      const code=tripCode(saved.trip,team),shared=readSharedTrip(code,places);
      assert.equal(code,tripCode(trip,team));
      assert.deepEqual(shared.days.map(d=>d.stops),stops);
      for(const lang of ['en','zh']){
        const days=sharedSummary(shared,places,lang).days;
        assert.ok(days.some(d=>d.stops.includes(lang==='zh'?'故宫':'Forbidden City')));
        assert.ok(!days.some(d=>/Palace Museum|故宫博物院/.test(d.stops)));
      }
    }
  }
});

test('route, day, regional and Helper formats agree while print keeps original units',()=>{
  assert.equal(tripRange('2030-05-20','2030-05-26','en'),'May 20 – 26, 2030');
  assert.equal(tripRange('2030-05-20','2030-06-01','en'),'May 20 – Jun 1, 2030');
  assert.equal(tripRange('2030-05-20','2030-05-26','zh'),'2030年5月20日至26日');
  for(const zh of [false,true]){
    for(const [n,en,cn] of [[59,'59 min','59 分钟'],[60,'1 hr','1 小时'],[100,'1 hr 40 min','1 小时 40 分钟'],
      [165,'2 hr 45 min','2 小时 45 分钟'],[180,'3 hr','3 小时'],[200,'3 hr 20 min','3 小时 20 分钟'],[420,'7 hr','7 小时']])
      assert.equal(durationText(n,zh),zh?cn:en);
    assert.equal(railDuration(zh?'约 45–90 分钟':'about 45–90 minutes',zh),zh?'约 45 分钟 – 1 小时 30 分钟':'about 45 min – 1 hr 30 min');
    assert.equal(estimateText(165,[131,237],'CNY',zh),zh?'估算 · 2 小时 45 分钟 · ¥131–237':'Estimate · 2 hr 45 min · ¥131–237');
    assert.equal(estimateText(165,[131,237],'CNY',zh,true),zh?'估算 · 165 分钟 · CNY 131–237':'Estimate · 165 min · CNY 131–237');
    for(const [code,sign] of [['CNY','¥'],['HKD','HK$'],['MOP','MOP$'],['TWD','NT$']])
      assert.equal(money(code,[3200,7315],zh),sign+'3,200–7,315');
  }
  assert.deepEqual(cardNotes({changes:['Pace · Balanced → Relaxed','节奏 · 均衡 → 轻松','Day 2 · Palace Museum 90 min','Day 3 · National Palace Museum']},[],''),
    ['Pace · Balanced to Relaxed','节奏 · 均衡 改为 轻松','Day 2 · Forbidden City 1 hr 30 min','Day 3 · National Palace Museum']);
  const plan=defaultRegionPlan('bj','2030-05-20');
  const cash=(lang,printing=false)=>regionalTasks(plan,lang,printing).find(t=>t.id.startsWith('connect-')).detail;
  assert.match(cash('zh'),/少量人民币现金/);
  assert.match(cash('en'),/Carry some yuan in cash/);
  assert.match(cash('en',true),/Carry some CNY in cash/);
  assert.ok(regionalTasks(plan).some(task=>task.name==='Check entry for every traveller'));
  const changes=['Day 2 · Mutianyu Great Wall 90 min','第 2 天 · 慕田峪长城 90 分钟'];
  assert.deepEqual(cardNotes({changes},[],''),['Day 2 · Mutianyu Great Wall 1 hr 30 min','第 2 天 · 慕田峪长城 1 小时 30 分钟']);
  assert.deepEqual(cardNotes({changes:[changes[0]]},[{day:2,after:'Mutianyu Great Wall 1 hr 30 min'}],''),[]);
});

test('display pages use the shared date, money and duration functions',()=>{
  for(const [pattern,pages] of [
    [/(?:^|[^.\w])(?:durationText|railDuration|min)\(/,'CityPage DayCompass DayEdit DayPage DraftPreview JourneySteps PlacePage PlanOptions RouteGuidePage RoutesPage TripViews VisitHours VisitPicker'],
    [/\b(?:tripRange|displayDate)\(/,'JourneySteps LiveTools PlanDates PlanReview RouteGuidePage StayEditor TravelDates TripViews'],
    [/\b(?:money|currencySign|amountText|numberText|amountRange|rangeCny)\(/,'ConversationCard CurrencySettings CurrencyTool Dining ExpenseEditor MoneyDisplay RegionalItinerary RegionalJourney RouteFinderSheet RoutesPage SpendingArt SpendingSheet'],
  ])for(const name of pages.split(' '))assert.match(source(name+'.tsx'),pattern,name);
});

test('review groups logistics on two lines with one default marker and omits zero changes',()=>{
  const f={hotel:'Comfort',budget:'Value',arrival:'beijing',departure:'xian',arrivalTime:'16:00',departureTime:'12:00'};
  assert.equal(logisticsText(f,f,false),'Comfort hotel · Value budget\nArrive Beijing 16:00 · Leave Xi’an 12:00');
  assert.ok(logisticsText({...f,hotel:'Premium'},f,true).startsWith('高端酒店 · 经济预算'));
  assert.equal(logisticsText(f,f,true),'舒适型酒店 · 经济预算\n16:00 抵达北京 · 12:00 离开西安');
  assert.equal(logisticsText(f,{budget:'Value',arrivalTime:'16:00',departureTime:'12:00'},false),
    'Comfort hotel (default) · Value budget\nArrive Beijing 16:00 · Leave Xi’an 12:00');
  for(const zh of [false,true]){
    const lines=logisticsText({...f,arrivalTime:undefined,departureTime:undefined},{},zh).split('\n');
    assert.equal(lines.length,2);
    for(const line of lines)assert.equal(line.split(zh?'（默认）':'(default)').length,2);
    assert.equal(tripStats(3,0,zh),zh?'3 处景点':'3 sights');
    assert.equal(tripStats(1,1,zh),zh?'1 处景点 · 1 次换城':'1 sight · 1 trip between cities');
    assert.equal(tripStats(2,2,zh),zh?'2 处景点 · 2 次换城':'2 sights · 2 trips between cities');
  }
});

test('Helper, planning and journal labels use the same English and Chinese names',()=>{
  for(const [file,words] of [
    ['AIPlanner',["localOnly?copy('Travel tools','旅行工具')","copy('Browse routes','看精选路线')","copy('Translate','翻译')"]],
    ['AssistantJourney',["'看精选路线':'Browse routes'"]],
    ['TripPlanner',['和谁一起去？','按这条路线规划','Plan with this route']],
    ['PlanOptions',['Book ahead','需提前预约']],
    ['PlanDates',['I don’t know yet','日期还没定']],
    ['Journals',['credit(active.author)','credit(active.license!)']],
  ])for(const word of words)assert.ok(source(file+'.tsx').includes(word),file+' '+word);
  assert.equal(toChinese('Free to use (CC0)'),'可自由使用（CC0）');
  assert.equal(toChinese('Translate'),'翻译');
  assert.equal(toChinese('Shared trip'),'共享行程');
  assert.equal(toChinese('Favourites'),'收藏夹');
});

test('the Google loading disclosure stays in privacy and a code mismatch is announced once below the field',()=>{
  const form=source('AssistantAccess.tsx'),privacy=readFileSync('deploy/store-pages.mjs','utf8');
  assert.doesNotMatch(form,/Google loads only|选择 Google 后才会加载/);
  assert.match(privacy,/choosing Google sign-in loads Google’s button/);
  assert.match(privacy,/选择 Google 登录后才会加载 Google 按钮/);
  assert.match(form,/That code didn’t match\. Check it or request a new one\./);
  assert.match(form,/验证码不对，请核对或重新获取。/);
  assert.match(form,/accessibilityLabel=\{pin\}[^]*?\/>\s*\{error===mismatch&&<View accessibilityRole="alert" accessibilityLiveRegion="assertive"><T raw kind="small" style=\{\{color:palette\.warning\}\}>/);
  assert.match(form,/AccessibilityInfo\.announceForAccessibility\(mismatch\)/);
});
