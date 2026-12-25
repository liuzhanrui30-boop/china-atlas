import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places} from '../src/catalog';
import {nextDate} from '../src/planner';
import {travelWindow,tripTiming,requestedArrival,windowMessages} from '../src/dateRequest';
import {localAgent} from '../src/localAgent';
import {makePlan,tripSpec,type PlanSpec} from '../src/agent';
import {estimateTrip} from '../src/estimate';
import {travelParty} from '../src/requestRules';
import {staysFor} from '../src/overnights';
import {changeFreeDay,defaultRegionPlan,regionalDays,regionalIds,regionalStays,validRegionPreferences} from '../src/regionPlan';
import {regionalReply} from '../src/regionAgent';
import {readRegionFragment,regionFragment} from '../src/regionStore';
import {isTrip} from '../src/tripsStore';
import {parseTripPrompt} from '../src/tripPrompt';

const today='2030-12-15';
const ask=(text:string,draft?:PlanSpec)=>localAgent(text,draft,places,'en');

test('arrival dates, written ranges and cross-year trips use inclusive China dates',()=>{
  for(const [q,start,n] of [
    ['Dec 29–Jan 3, 2032','2031-12-29',6],['29 Dec - 3 Jan 2032','2031-12-29',6],
    ['1-6 May 2032','2032-05-01',6],['2031年12月30日到1月2日','2031-12-30',4],
    ['May 1, 2032 – May 3, 2032','2032-05-01',3],['May 2nd through 5th 2032','2032-05-02',4],
    ['2032/03/04 through 2032/03/04','2032-03-04',1],['2月27日至3月2日','2031-02-27',4],
    ['from 2031-02-27 to 2031-03-02','2031-02-27',4],['2029年1月1日','',0],
  ] as const){
    const span=travelWindow(q,today);
    if(!n){assert.equal(span.issue,'past');continue}
    assert.equal(span.start,start,q);
    assert.equal(span.days,n,q);
    assert.equal(span.end,nextDate(start,n-1),q);
  }
  assert.equal(travelWindow('February 29',today).start,'2032-02-29');
  assert.equal(travelWindow('28/04/2032',today).start,'2032-04-28');
  assert.equal(travelWindow('04/28/2032',today).start,'2032-04-28');
  assert.equal(travelWindow('明天',today).start,'2030-12-16');
  assert.equal(tripTiming('1st of May 2032 for two weeks',today).length,14);
  assert.equal(tripTiming('two nights in Shanghai',today).length,3);
});

test('ambiguous, impossible and conflicting dates are never saved as a different window',()=>{
  for(const q of ['05/06/2032','5/6','May 2032','in June','next month','2031年5月','2031-02-29',
    'April 31','Dec 20-5','2032-01-03 to 2032-02-03','April 2, April 5, April 9, 2032']){
    assert.ok(travelWindow(q,today).issue,q);
  }
  for(const q of ['4 days in Chengdu May 3–8, 2032','Yunnan May 3–8, 2032 for 7 days',
    '2032-05-04 to 2032-05-06 for Beijing, Xian and Shanghai',
    '2032-05-04 to 2032-05-07, two nights in Beijing and two nights in Shanghai',
    '3 nights in Shanghai and Suzhou starting 2032-04-01']){
    const res=ask(q);
    assert.ok(res.content);assert.equal(res.draft,undefined,q);assert.equal(res.regional,undefined,q);
  }
  assert.equal(requestedArrival('Will it rain in June?'),undefined);
  assert.equal(requestedArrival('Start day 2 at 11:00'),undefined);
  assert.equal(requestedArrival('Start on May 2, 2032')?.start,'2032-05-02');
  assert.equal(requestedArrival('出发日期改成2032年5月2号')?.start,'2032-05-02');
});

test('explicit one-night stays, return nights and ends with no hotel retain the exact room nights',()=>{
  for(const [q,nights] of [
    ['3 nights in Beijing, 2 nights in Xi’an and 4 nights in Shanghai',[3,2,4]],
    ['北京住三晚，西安只住一晚，上海住四晚，2032年5月1日出发',[3,1,4]],
    ['Beijing 3 nights Xian 2 nights Shanghai 4 nights',[3,2,4]],
    ['Spend a night in Shanghai then three nights in Suzhou',[1,3]],
    ['Round trip from Shanghai, 1 night in Shanghai and 3 nights in Hangzhou',[1,3,0]],
    ['Shanghai one night, Suzhou 2 nights and Shanghai 1 night',[1,2,1]],
  ] as const){
    const reply=ask(q);
    assert.ok(reply.draft,q+' '+reply.content);
    const trip=makePlan(reply.draft);
    assert.ok(isTrip(trip));
    assert.deepEqual(staysFor(trip.days).map(s=>s.nights),nights,q);
    assert.equal(trip.days.length,nights.reduce<number>((a,b)=>a+b,1));
  }
});

test('moving a draft keeps day-level details, group, exclusions and overnight blocks, or refuses a conflict',()=>{
  const seed=ask('Beijing 3 nights Shanghai 2 nights, 2032-05-05 for 3 people').draft!;
  const prior={...seed,excluded:['great-wall'],details:[{day:2,stops:[],startTime:'10:30',note:'Rest'}]};
  const moved=ask('Please move my trip to September 1, 2032',prior);
  assert.deepEqual(moved.draft,{...prior,start:'2032-09-01'});
  assert.deepEqual(ask('从2032年9月1日出发',prior).draft,moved.draft);
  assert.equal(ask('start 05/06/2032',prior).draft,undefined);
  assert.equal(ask('Start on May 1-3, 2032',prior).content,windowMessages.length);
  const monday='2030-01-07';
  const museum={...seed,start:'2030-01-07',details:[{day:2,stops:['palace']}]};
  makePlan(museum);
  assert.equal(ask('Start on '+nextDate(monday,-1),museum).content,windowMessages.closed);
  assert.equal(museum.start,monday);
  const p=defaultRegionPlan('yn','2032-06-03');
  assert.deepEqual(regionalReply('Change the start date to 6 July 2032',p,'en').regional,{...p,start:'2032-07-06'});
  assert.equal(regionalReply('Start on July 2–4 2032',p,'en').regional,undefined);
});

test('group totals include adults, children and seniors once, and only explicit counts affect city estimates',()=>{
  for(const q of ['2 adults and one child','两个大人带一个小孩','两大一小','2大1小','3 travelers including one child']){
    const spec=ask('Beijing for 4 days. '+q).draft!;
    const trip=makePlan(spec);
    assert.equal(spec.people,3,q);
    assert.equal(spec.children,1,q);
    assert.equal(estimateTrip(trip,places).adults,2);
    assert.ok(isTrip(trip));
    assert.equal(tripSpec(trip).children,undefined,'private cost details stay out of imported drafts');
    assert.equal(ask('Plan six days in Yunnan for '+q).regional?.people,3,q);
  }
  for(const q of ['a child','2 or 3 adults and 1 child','two adults and kids','2 adults and 2 kids per room',
    '2 adults plus 1 child, a family of five'])assert.ok(travelParty(q).ambiguous,q);
  const spec=ask('4 days in Chengdu for two adults, a child and one senior').draft!;
  assert.deepEqual([spec.people,spec.children,spec.seniors],[4,1,1]);
  assert.match(ask('How much for two adults with two kids?',spec).content,/4 travellers/);
  assert.equal(ask('How much for one adult and two kids?',spec).draft,undefined);
  assert.equal(ask('2 adults',spec).draft?.children,undefined);
  assert.equal(ask('2 adults',spec).draft?.people,2);
  assert.equal(ask('Change to two adults and a child',spec).draft?.children,1);
  assert.ok(parseTripPrompt('Shanghai for 19 adults plus 2 kids').issue);
  assert.throws(()=>makePlan({...spec,people:1,children:2}));
});

test('regional hotel nights match only the requested sequence, with a concrete alternative if a transfer will not fit',()=>{
  for(const [q,nights] of [
    ['云南，昆明 2 晚，大理 2 晚，丽江 3 晚',[2,2,3]],
    ['江苏省，苏州住两晚，南京住两晚',[2,2]],
    ['2 nights in Guilin, 2 nights in Yangshuo',[2,2]],
    ['Taipei 2 nights and Tainan 3 nights',[2,3]],
  ] as const){
    const res=ask(q);
    assert.ok(res.regional,q+' '+res.content);
    assert.deepEqual(regionalStays(regionalDays(res.regional)).map(r=>r.nights),nights);
    assert.deepEqual(readRegionFragment(regionFragment(res.regional),res.regional.id),res.regional);
  }
  for(const [q,nights] of [['Two nights in Kunming, two nights in Dali and three nights in Lijiang',[2,2,3]],['Plan 4 nights in Sanya',[4]]] as const){
    const {draft}=ask(q);
    assert.deepEqual(staysFor(makePlan(draft).days).map(s=>s.nights),nights,q);
  }
  const missing=ask('Yunnan. One night in Kunming, two nights in Dali and two nights in Lijiang');
  assert.equal(missing.regional,undefined);
  assert.match(missing.content,/Kunming 2 nights, Dali 2 nights, Lijiang 1 night/);
});

test('all 34 areas preserve visit days and transfers when repeatedly adding or removing nights, up to 30 days',()=>{
  for(const id of regionalIds){
    const p=defaultRegionPlan(id,'2032-08-07');
    const initial=regionalDays(p),index=initial.findIndex(d=>d.kind==='visit');
    let current=p;
    for(let n=initial.length+1;n<=30;n++){
      current=changeFreeDay(current,index,1)!;
      const days=regionalDays(current);
      assert.equal(days.length,n,id);
      assert.equal(days[index+1]!.kind,'free');
      assert.deepEqual(days.filter(d=>d.kind!=='free').map(d=>d.picks),initial.map(d=>d.picks));
      assert.ok(validRegionPreferences(current));
      assert.deepEqual(readRegionFragment(regionFragment(current),id),current);
    }
    assert.equal(changeFreeDay(current,index,1),undefined);
    assert.ok(!validRegionPreferences({...current,extra:[...current.extra,current.extra[0]]}));
    for(let n=current.extra.length;n>0;n--)current=changeFreeDay(current,index+n,-1)!;
    assert.deepEqual(current,p,id);
  }
});
