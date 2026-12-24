import {test} from 'node:test';
import assert from 'node:assert/strict';
import venueInfo from '../src/regionAccess.json';
import {possibleClosure,accessFor,regionalClosure} from '../src/regionAccess';
import {regions} from '../src/regions';
import geography from '../assets/map.json';
import locations from '../src/regionLocations.json';
import blueprints from '../src/regionRoutes.json';
import {decodeRoute,encodeRoute} from '../src/router';
import config from '../src/publicConfig.json';
import {pastedCode,readRegionalCode} from '../src/teamRoute';
import {daysBetween} from '../src/dates';
import {nextDate} from '../src/planner';
import {stayUrl} from '../src/services';
import {lookupPage,regionalSlug,rememberPage,saveRoute} from '../src/travelLibrary';
import {mapLabels,projectRegion,regionMapLayout} from '../src/regionMapLayout';
import {defaultRegionPlan,fewerMoves,planForSearch,isRegionId,localCurrency,matchesRegion,recommendedPlan,regionalDays,regionalGuide,regionalIds,
  regionalStays,routeBases,suggestStart,travelRules,validOrder,validRegionPreferences,visitIssues,type RegionalPreferences} from '../src/regionPlan';
import {regionEstimate} from '../src/regionBudget';
import {bookingId,completedFor,regionalTasks} from '../src/regionTasks';
import {arrival,rideNote,routeHubs} from '../src/regionArrival';
import {readDayTimes} from '../src/dayTiming';
import {addressKey,hotelTonight,RegionalConflict,readRegionFragment,readRegionPlans,regionFragment,regionPlanKey,removeRegionPlan,saveRegionPlan} from '../src/regionStore';
import {regionCalendar,regionTravelCard} from '../src/regionFiles';

const start='2032-12-29';
test('regional edits stay local across unrelated saves, validate on opening, and clear on route changes',()=>{
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const memory=new Map<string,string>();
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem:(key:string)=>memory.get(key),setItem:(key:string,value:string)=>memory.set(key,value),
    }});
    const plan=defaultRegionPlan('bj',start);
    const dates=regionalDays(plan).map(d=>d.date),date=dates[0]!;
    const times={[date]:{breakfast:{at:520,minutes:40}}};
    const first=saveRegionPlan(plan,[],{expected:null,times});
    saveRegionPlan(defaultRegionPlan('yn',start),[]);
    const record=readRegionPlans().bj!;
    assert.deepEqual(readDayTimes(record.times,dates),times);
    assert.equal(regionFragment(record.plan),regionFragment(plan));
    const updated=saveRegionPlan(plan,[],{expected:first.updated,visits:[]});
    assert.deepEqual(readDayTimes(updated.times,dates),times);
    const invalid={[date]:{...times[date],dinner:{at:1500}},[nextDate(start,-1)]:{leave:{minutes:20}}};
    assert.deepEqual(readDayTimes(invalid,dates),times);
    const reset=saveRegionPlan(plan,[],{expected:updated.updated,times:{}});
    assert.equal(reset.times,undefined);
    saveRegionPlan(plan,[],{expected:reset.updated,times});
    assert.equal(saveRegionPlan({...plan,start:nextDate(start,1)},[]).times,undefined);
  }finally{
    if(original)Object.defineProperty(globalThis,'localStorage',original);else Reflect.deleteProperty(globalThis,'localStorage');
  }
});

function orders(prefix:number[]=[],left=[0,1,2,3]):number[][]{
  return [...(prefix.length?[prefix]:[]),...left.flatMap(n=>orders([...prefix,n],left.filter(x=>x!==n)))];
}
const alternatives=orders();

test('34 regional routes link to 136 individually named places in the right region',()=>{
  assert.equal(regionalIds.length,34);
  assert.equal(Object.keys(locations).length,136);
  assert.deepEqual(regionalIds,regions.map(r=>r.id));
  assert.equal(Object.keys(blueprints).length,34);
  let bases=0;
  const seen=new Set<string>();
  for(const id of regionalIds){
    const {data,stops,region}=regionalGuide(id);
    const p=recommendedPlan(id);
    assert.ok(validRegionPreferences(p),id);
    assert.equal(visitIssues(p).length,0,id);
    assert.equal(stops.length,4);
    assert.ok(data.titleZh.length>1&&data.title.length>5&&data.travel.length>52&&data.tip.length>35);
    assert.ok(data.travelZh.length>10&&data.tipZh.length>10);
    assert.equal(new URL(data.reference.url).protocol,'https:');
    assert.equal(travelRules(id).entry.startsWith('https://'),true);
    assert.ok(matchesRegion(id,region.chinese)&&matchesRegion(id,region.name));
    assert.deepEqual(decodeRoute(encodeRoute({name:'journey',id})+'/'),{name:'journey',id});
    assert.equal(lookupPage('/journey/'+id)?.title,region.name);
    const v=geography.regions[id].match(/-?[\d.]+/g)!.map(Number);
    const xs=v.filter((_,i)=>i%2===0),ys=v.filter((_,i)=>i%2===1);
    const inBounds=(loc:{lon:number;lat:number})=>{
      const {x,y}=projectRegion(loc);
      assert.ok(x>=Math.min(...xs)-.15&&x<=Math.max(...xs)+.15&&y>=Math.min(...ys)-.15&&y<=Math.max(...ys)+.15,
        id+' '+JSON.stringify(loc).slice(0,80));
    };
    for(const b of data.bases){
      inBounds(b);bases++;
      assert.ok(b.en&&b.zh&&b.area&&b.areaZh);
      assert.ok(matchesRegion(id,b.en)&&matchesRegion(id,b.zh),b.zh);
    }
    for(const s of stops){
      assert.ok(data.bases[s.base]);
      assert.match(s.mode,/^[msrbk]$/);
      assert.ok(s.location.label&&s.en&&s.zh&&!seen.has(s.key));
      seen.add(s.key);
      assert.match(s.pin,/[\u3400-\u9fff]/);
      assert.match(s.location.source,/^(area|Q\d+)$/);
      const link=new URL(s.location.url);
      assert.equal(link.protocol,'https:');
      assert.doesNotMatch(link.href,/token=|AspxAutoDetectCookieSupport|stack-key=|invite=/i);
      assert.ok(matchesRegion(id,s.location.label)&&matchesRegion(id,s.name)&&matchesRegion(id,s.pin));
      inBounds(s.location);
    }
  }
  assert.equal(bases,67);
  assert.equal(seen.size,136);
  assert.equal(isRegionId('__proto__'),false);
  assert.equal(isRegionId('constructor'),false);
  assert.equal(lookupPage('/journey/no'),undefined);
  assert.ok(matchesRegion('sn','Xi-an')&&matchesRegion('xj','Urumqi')&&matchesRegion('mo','Macau'));
  assert.ok(regionalGuide('js').data.bases[0]!.lon>120);
  assert.ok(regionalGuide('jx').data.bases[1]!.lon>117);
  assert.match(regionalGuide('jl').stops[1]!.pin,/2599/);
});

test('all bases provide local last-mile instructions, optional walks and scoped transport suggestions',()=>{
  const unique=new Set<string>();
  for(const id of regionalIds){
    const {data}=regionalGuide(id);
    data.bases.forEach((base,i)=>{
      const en=arrival(id,i,'en'),zh=arrival(id,i,'zh');
      assert.equal(en.name,base.en);assert.equal(zh.name,base.zh);
      assert.match(zh.walk,/[\u3400-\u9fff]/);
      assert.match(zh.ride,/[\u3400-\u9fff]/);
      assert.ok(en.walk.length>=40&&en.ride.length>=40&&en.walk!==zh.walk);
      assert.ok(!unique.has(en.ride));
      unique.add(en.ride);
      if(id!=='jx'||i!==2)assert.ok(en.hub);
    });
    const template=defaultRegionPlan(id,start);
    for(const d of regionalDays(template)){
      assert.ok(rideNote(template,'en',d));
      for(const hub of routeHubs(template,d))assert.ok(data.gateway.includes(hub));
    }
  }
  assert.equal(unique.size,67);
  const dali=defaultRegionPlan('yn',start,[1]);
  assert.deepEqual(routeHubs(dali),['Dali · 大理站']);
  assert.equal(regionTravelCard(dali,'en').includes('昆明站'),false);
  assert.ok(routeHubs(defaultRegionPlan('hi',start,[2]))[0]?.includes('万宁站'));
  assert.ok(routeHubs(defaultRegionPlan('jl',start,[0]))[0]?.includes('长白山站'));
  assert.deepEqual(routeHubs(defaultRegionPlan('xz',start)),[]);
  assert.match(regionalTasks(defaultRegionPlan('mo',start)).find(x=>x.id.startsWith('connect-'))!.detail,/Macau Pass/);
  assert.ok(!regionalTasks(defaultRegionPlan('hk',start)).some(x=>x.detail.includes('Alipay')));
});

test('search previews include the actual attraction and group backtracking only on request',()=>{
  for(const id of regionalIds){
    for(const [i,stop] of regionalGuide(id).stops.entries()){
      for(const query of [stop.name,stop.chinese]){
        const {plan}=planForSearch(id,query);
        assert.ok(validRegionPreferences(plan),stop.key+' '+query);
        const closed=stop.key==='ha3'&&regionalClosure(stop.key,plan.start);
        assert.equal(plan.order.includes(i),!closed,stop.key+' '+query);
      }
    }
    for(const order of alternatives){
      const p=defaultRegionPlan(id,start,order),before=regionFragment(p);
      const next=fewerMoves(p);
      if(next){
        assert.equal(regionFragment(p),before);
        assert.deepEqual(next.order.slice().sort(),order.slice().sort());
        const moves=(v:RegionalPreferences)=>regionalDays(v).filter(d=>d.kind==='transfer').length;
        assert.ok(moves(next)<moves(p));
      }
    }
  }
  for(const q of ['Huashan','Hua Shan','华山','Mount Hua']){
    assert.ok(matchesRegion('sn',q));
    assert.equal(planForSearch('sn',q).focus,2);
  }
  assert.deepEqual(planForSearch('gx','Longji').plan.order,[2,0,1]);
  assert.deepEqual(planForSearch('hi','Wanning').plan.order,[1,2,0]);
  assert.deepEqual(planForSearch('gx','Guangxi').plan.order,[0,1]);
  assert.deepEqual(fewerMoves(defaultRegionPlan('yn',start,[2,1,3,0]))?.order,[2,3,1,0]);
});

test('all 2,176 regional orders keep every activity once, continuous hotel nights and dated checks',()=>{
  assert.equal(alternatives.length,64);
  let cases=0;
  for(const id of regionalIds){
    for(const order of alternatives){
      const p=defaultRegionPlan(id,start,order);
      const days=regionalDays(p),stays=regionalStays(days);
      assert.deepEqual(days.flatMap(d=>d.picks),order);
      assert.deepEqual(readRegionFragment(regionFragment(p),id),p);
      assert.equal(stays.reduce((n,s)=>n+s.nights,0),days.length-1);
      for(const [i,d] of days.entries()){
        assert.equal(d.date,nextDate(start,i));
        if(i)assert.equal(d.base,days[i-1]!.end);
        for(const pick of d.picks)assert.equal(d.base,regionalGuide(id).stops[pick]!.base);
        if(d.kind==='transfer')assert.notEqual(d.base,d.end);
        if(d.picks.length>1)assert.ok(d.picks.length===2&&!d.picks.some(i=>regionalGuide(id).stops[i]!.type==='m'));
        const night=stays.filter(s=>s.checkIn<=d.date&&s.checkOut>d.date);
        assert.equal(night.length,i<days.length-1?1:0);
        if(night.length)assert.equal(night[0]!.base,d.end);
      }
      for(const stay of stays){
        assert.equal(daysBetween(stay.checkIn,stay.checkOut),stay.nights);
        const url=new URL(stayUrl('city',stay.checkIn,stay.checkOut,3,2)!);
        assert.equal(url.searchParams.get('checkin'),stay.checkIn);
        assert.equal(url.searchParams.get('checkout'),stay.checkOut);
        assert.equal(url.searchParams.get('no_rooms'),'2');
      }
      const tasks=regionalTasks(p);
      assert.equal(new Set(tasks.map(t=>t.id)).size,tasks.length);
      assert.deepEqual(tasks.map(t=>t.id),regionalTasks(p,'zh').map(t=>t.id));
      assert.ok(tasks.every((t,i)=>!i||tasks[i-1]!.due<=t.due));
      const estimate=regionEstimate(p,days);
      assert.equal(estimate.total[0],estimate.breakdown.reduce((n,x)=>n+x.band[0],0));
      assert.ok(estimate.total[0]>0&&estimate.total[1]>=estimate.total[0]);
      assert.equal(estimate.currency,localCurrency(id));
      cases++;
    }
  }
  assert.equal(cases,2176);
});

test('both map scales keep all marker hit areas and labels on a 320px phone',()=>{
  for(const id of regionalIds){
    for(const order of alternatives){
      const p=defaultRegionPlan(id,start,order);
      for(const close of [false,true]){
        const {pins,path}=regionMapLayout(p,254,278,close);
        assert.equal(pins.length,order.length);
        assert.doesNotMatch(path,/NaN|Infinity/);
        for(const [i,{center}] of pins.entries()){
          assert.ok(center.x>=22&&center.x<=232&&center.y>=22&&center.y<=256);
          for(const {center:q} of pins.slice(0,i))assert.ok(Math.abs(center.x-q.x)>=44||Math.abs(center.y-q.y)>=44,id);
        }
        const labels=mapLabels(pins,regionalGuide(id).stops.map(s=>s.location.label),254,278,order[0]!);
        for(const l of labels){
          assert.ok(l.x>=0&&l.y>=0&&l.x+l.width<=254&&l.y+l.height<=278);
          assert.ok(pins.every(({center:c})=>c.x+21<=l.x||c.y+21<=l.y||l.x+l.width<=c.x-21||l.y+l.height<=c.y-21));
        }
      }
    }
  }
});

test('a cruise is a real hotel move, and returning to a previous base books a separate stay',()=>{
  const p=defaultRegionPlan('gx',start);
  const days=regionalDays(p);
  assert.deepEqual(days.map(d=>d.kind),['arrive','visit','visit','leave']);
  assert.deepEqual(days.map(d=>d.end),[0,1,1,1]);
  assert.deepEqual(regionalStays(days).map(s=>[s.base,s.nights]),[[0,1],[1,2]]);
  assert.ok(!regionEstimate(p).breakdown.some(x=>x.name==='Between bases'));
  const back=regionalDays({...p,order:[2,0,1,3]});
  assert.deepEqual(routeBases(back),[0,1,0]);
  assert.deepEqual(regionalStays(back).map(s=>s.base),[0,1,0]);
  const extra={...p,extra:[0]};
  assert.equal(regionalDays(extra)[2]?.kind,'free');
  assert.equal(regionalStays(regionalDays(extra))[1]?.nights,3);
  assert.equal(regionalStays(regionalDays({...p,edges:'none',order:[3]})).length,0);
  assert.equal(regionalDays({...p,edges:'both',order:[3]}).length,3);
});

test('visitor rules are specific to each branch, language and published date range',()=>{
  assert.equal(Object.keys(venueInfo).length,35);
  const monday='2027-01-11';
  assert.equal(possibleClosure('bj3',monday),false);
  assert.equal(possibleClosure('bj3',nextDate(monday,1)),true);
  assert.equal(possibleClosure('fj3',monday),true);
  assert.equal(possibleClosure('nx3',monday),false);
  assert.equal(possibleClosure('ln3',monday),false);
  assert.equal(possibleClosure('ln0','2027-04-05'),true);
  assert.equal(possibleClosure('ln0','2027-04-12'),false);
  assert.equal(possibleClosure('qh3','2027-04-26'),true);
  assert.equal(accessFor('qh3','2027-05-03','en'),undefined);
  assert.equal(accessFor('__proto__',monday,'en'),undefined);
  for(const id of regionalIds){
    for(const lang of ['en','zh'] as const){
      const key=id+'3';
      const date=key==='ha3'?'2026-10-12':monday;
      if(key==='ha3'){
        const saved={...defaultRegionPlan(id,monday,[3]),edges:'none' as const};
        assert.equal(regionalTasks(saved,lang).some(t=>t.pick===3),false);
        assert.ok(possibleClosure(key,monday));
      }
      const p:RegionalPreferences={...defaultRegionPlan(id,date,[3]),edges:'none'};
      const entry=accessFor(key,date,lang)!;
      const task=regionalTasks(p,lang).find(t=>t.pick===3)!;
      assert.ok(entry.detail.length>15);
      assert.ok(task.detail.includes(entry.detail),key);
      assert.equal(new URL(task.url!).protocol,'https:');
      assert.ok(regionTravelCard(p,lang).includes(entry.detail),key);
      const ics=regionCalendar(p,lang);
      assert.ok(ics.split('\r\n').every(s=>Buffer.byteLength(s)<=75));
      assert.ok(ics.replace(/\r\n /g,'').replace(/\\,/g,',').includes(entry.detail),key);
    }
  }
});

test('predictable closures warn, offer a new date and never silently change explicit choices',()=>{
  const monday='2032-12-27';
  assert.equal(new Date(monday).getUTCDay(),1);
  for(const [id,index,startOn] of [['bj',0,monday],['sn',3,nextDate(monday,1)],['hk',3,nextDate(monday,3)]] as const){
    const p:RegionalPreferences={...defaultRegionPlan(id,startOn,[index]),edges:'none'};
    assert.deepEqual(visitIssues(p),[{index,date:startOn,season:false}]);
    const start=suggestStart(p)!;
    assert.equal(visitIssues({...p,start}).length,0);
    assert.equal(p.start,startOn);
  }
  assert.ok(!defaultRegionPlan('hl','2032-07-01').order.includes(1));
  assert.ok(defaultRegionPlan('hl','2032-01-02').order.includes(1));
  const summer=defaultRegionPlan('hl','2032-07-01',[1]);
  assert.equal(visitIssues(summer)[0]?.season,true);
  assert.equal(suggestStart(summer),undefined);
  assert.equal(regionalDays({...defaultRegionPlan('xz',start),edges:'none'})[0]!.kind,'arrive');
  assert.equal(regionalTasks(defaultRegionPlan('xz',start))[0]!.id.startsWith('permit-'),true);
});

test('per-person assumptions, local currencies, entry portals, task updates and privacy boundaries',()=>{
  for(const [id,code,host] of [['tw','TWD','boca.gov.tw'],['mo','MOP','macaotourism.gov.mo'],
      ['hk','HKD','immd.gov.hk'],['gx','CNY','nia.gov.cn']] as const){
    const p=defaultRegionPlan(id,start);
    const q={...p,people:5};
    const one=regionEstimate(p),group=regionEstimate(q);
    assert.equal(one.currency,code);
    assert.equal(group.rooms,3);
    assert.ok(group.total[0]>one.total[0]);
    assert.equal(new URL(travelRules(id).entry).hostname.endsWith(host),true);
    const done=regionalTasks(p).map(t=>t.id);
    assert.ok(completedFor(q,done).length<done.length);
    assert.ok(!completedFor({...p,start:nextDate(start,1)},done).some(s=>s.startsWith('rooms-')||s.startsWith('entry-')));
    assert.ok(!regionFragment(q).includes('rooms-'));
    for(const lang of ['en','zh'] as const){
      const calendar=regionCalendar(q,lang);
      assert.equal(calendar.match(/BEGIN:VEVENT/g)?.length,regionalDays(q).length);
      assert.ok(calendar.split('\r\n').every(s=>Buffer.byteLength(s)<=75));
      const html=regionTravelCard(q,lang);
      assert.match(html,/<!doctype html>/i);
      for(const i of q.order)assert.ok(html.includes(regionalGuide(id).stops[i]!.pin));
      for(const output of [html,calendar])assert.doesNotMatch(output,/script>|#journey=|rooms-|invite=|<img|localStorage|javascript:/i);
    }
  }
});

test('malformed shared and stored plans stay isolated, and clear removes the data',()=>{
  const p=defaultRegionPlan('yn',start);
  assert.ok(!validOrder([])&&!validOrder([0,0])&&!validOrder([2,4]));
  const code=regionFragment(p);
  for(const value of [code+'?invite=1',code+'x',code+'7',code.replace('.1.Comfort','.21.Comfort'),
    code.replace('2032-12-29','2032-02-31'),code.replace('.210.','.000.'),code.replace('yn','constructor'),'x'.repeat(200)])
    assert.equal(readRegionFragment(value,'yn'),undefined,value);
  assert.equal(readRegionFragment(code,'js'),undefined);
  const url=config.web+'/journey/yn/';
  assert.deepEqual(readRegionalCode(pastedCode(url+code)),p);
  assert.equal(pastedCode('https://elsewhere.example/journey/yn/'+code),'');
  assert.equal(pastedCode(url+'?invite=value'+code),'');
  assert.equal(pastedCode(config.web+'/journey/js/'+code),'');
  assert.ok(!validRegionPreferences({...p,start:'2029-02-29'}));
  assert.ok(!validRegionPreferences({...p,hidden:'ignore'}));
  assert.ok(!validRegionPreferences({...p,order:[9]}));
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const memory=new Map<string,string>();
  try{
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem:(s:string)=>memory.get(s),setItem:(s:string,value:string)=>memory.set(s,value),
    }});
    const done=regionalTasks(p).map(t=>t.id);
    saveRegionPlan(p,[...done,done[0]!,'mystery']);
    assert.deepEqual(readRegionPlans().yn?.done,done);
    const oldStamp=readRegionPlans().yn!.updated;
    const first=regionalStays(regionalDays(p))[0]!;
    const field=addressKey(first);
    const privateAddress='本地酒店 · 123 Private Street';
    const record=saveRegionPlan(p,done,{expected:oldStamp,addresses:{[field]:privateAddress,other:'discard me'}});
    assert.deepEqual(record.addresses,{[field]:privateAddress});
    assert.ok(!regionTravelCard(p,'en').includes(privateAddress)&&!regionCalendar(p,'zh').includes(privateAddress));
    assert.equal(regionFragment(record.plan),code);
    assert.throws(()=>saveRegionPlan(p,[],{expected:oldStamp}),RegionalConflict);
    assert.throws(()=>removeRegionPlan('yn',oldStamp),RegionalConflict);
    assert.deepEqual(readRegionPlans().yn?.addresses,record.addresses);
    const moved={...p,start:nextDate(p.start,9)};
    assert.deepEqual(saveRegionPlan(moved,done).addresses,{});
    const raw=JSON.parse(memory.get('china-atlas:'+regionPlanKey)!);
    memory.set('china-atlas:'+regionPlanKey,JSON.stringify({...raw,fj:raw.yn,bj:{plan:{...p,id:'bj',people:Infinity}},constructor:{}}));
    assert.deepEqual(Object.keys(readRegionPlans()),['yn']);
    removeRegionPlan('yn');
    assert.deepEqual(readRegionPlans(),{});
  }finally{
    if(old)Object.defineProperty(globalThis,'localStorage',old);else Reflect.deleteProperty(globalThis,'localStorage');
  }
  const library=saveRoute({saved:[],recent:[],enabled:true},regionalSlug('yn'));
  assert.deepEqual(library.saved,['region-yn']);
  assert.deepEqual(rememberPage(library,'/journey/yn'+code).recent,[]);
  assert.deepEqual(rememberPage(library,'/journey/yn').recent,['/journey/yn']);
});

test('booking checklists follow exact stays and migrate the old combined confirmation without guessing',()=>{
  for(const id of regionalIds){
    const plan=defaultRegionPlan(id,start);
    const days=regionalDays(plan),stays=regionalStays(days);
    const tasks=regionalTasks(plan).filter(t=>t.checkIn);
    assert.deepEqual(tasks.map(t=>t.checkIn),stays.map(s=>s.checkIn),id);
    const keys=stays.map(s=>bookingId(plan,s));
    assert.deepEqual(tasks.map(t=>t.id),keys);
    assert.equal(new Set(keys).size,keys.length);
    const old='rooms-'+[start,days.at(-1)!.date,plan.order.join(''),plan.people,plan.edges,plan.extra.join(''),plan.relaxed?1:0].join('-')+plan.budget;
    assert.deepEqual(completedFor(plan,[old]),keys);
    assert.deepEqual(completedFor({...plan,people:2},[old,...keys]),[]);
    assert.deepEqual(completedFor({...plan,start:nextDate(start,1)},[old,...keys]),[]);
    for(const key of keys)assert.deepEqual(completedFor(plan,[key,key,'other']),[key]);
    assert.equal(regionFragment(plan).includes('rooms'),false);
  }
});

test('taxi shortcut only suggests an unambiguous hotel for this exact night',()=>{
  const plan=defaultRegionPlan('yn',start);
  const stays=regionalStays(regionalDays(plan));
  assert.ok(stays.length>1);
  const addresses=Object.fromEntries(stays.map((s,i)=>[addressKey(s),'Hotel '+i]));
  const record={plan,addresses,done:[],updated:10};
  assert.equal(hotelTonight([record],nextDate(start,-1)),undefined);
  assert.equal(hotelTonight([record],stays.at(-1)!.checkOut),undefined);
  assert.equal(hotelTonight([record],start),'Hotel 0');
  assert.equal(hotelTonight([record],stays[0]!.checkOut),'Hotel 1');
  assert.equal(hotelTonight([record,{...record,addresses:{}}],start),undefined);
  assert.equal(hotelTonight([record],start,{address:'Another hotel'}),undefined);
  assert.equal(hotelTonight([],start,{address:'Hotel C'}),'Hotel C');
});
