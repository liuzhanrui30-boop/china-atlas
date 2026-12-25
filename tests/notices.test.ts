import assert from 'node:assert/strict';
import {test} from 'node:test';
import {z} from 'zod';
import {places} from '../src/catalog';
import {admissionText,cityVisits,noticeRows,noticesFor,regionalNoticeId,regionalVisits,suggestedVisits,timelineVisits} from '../src/notices';
import records from '../src/notices.json';
import {defaultRegionPlan,regionalDays,regionalGuide,type RegionId} from '../src/regionPlan';
import routes from '../src/regionRoutes.json';
import {dayTimeline} from '../src/dayTimeline';
import {loadSightGuides} from '../src/sightGuides';
import {buildTrip,defaultPreferences,nextDate} from '../src/planner';

const ids=new Set(places.map(p=>p.id));
for(const region of Object.keys(routes) as RegionId[]){
  for(const stop of regionalGuide(region).stops) if(!stop.partner&&stop.key!=='sn3') ids.add(stop.key);
}
const pair=z.tuple([z.string().min(10).max(290).regex(/[a-z]/i),z.string().min(5).max(125).regex(/\p{Script=Han}/u)]);
const schema=z.strictObject({
  id:z.string().refine(id=>ids.has(id),'Unknown sight or a regional alias of a catalogue sight'),
  from:z.iso.date(),until:z.iso.date().nullable(),checked:z.iso.date(),
  source:z.url({protocol:/^https$/}),ticketRequired:z.literal(true).optional(),
  text:pair,detail:pair.optional(),caution:pair.optional(),closed:z.literal(true).optional(),
  additionalSources:z.array(z.url({protocol:/^https$/})).min(1).optional(),
}).refine(n=>!n.until||n.until>=n.from);
test('every notice names a real sight, two languages and a unique dated source',()=>{
  assert.equal(regionalNoticeId(regionalGuide('sn').stops[3]!), 'small-pagoda');
  const checked=schema.array().parse(records);
  assert.equal(new Set(checked.map(n=>[n.id,n.from,n.source].join('/'))).size,checked.length);
  for(const id of [undefined,'','huashan','sh3','sn3','not-a-place']) {
    assert.equal(schema.safeParse({...records[0],id}).success,false);
  }
  for(const id of ['sn2','tianmen','sh-museum'])assert.equal(noticesFor(id,'2026-12-25')[0]?.checked,'2026-12-25');
});

test('each source is a distinct public page and every dated notice expires on the next local day',()=>{
  for(const notice of records){
    const {id,from,until,source,additionalSources,checked}=notice;
    const links=[source,...additionalSources??[]];
    assert.equal(new Set(links).size,links.length,id);
    for(const link of links){
      const url=new URL(link);
      assert.equal(url.protocol,'https:');
      assert.equal(url.username+url.password,'');
      assert.ok(url.hostname.includes('.')&&url.pathname!=='/',link);
    }
    const shown=(date:string)=>noticeRows([{id,date}]).some(row=>row.notice===notice);
    assert.equal(shown(nextDate(from,-1)),false,id);
    assert.equal(shown(from),true,id);
    if(until){
      assert.ok(checked<=until,id);
      assert.equal(shown(until),true,id);
      assert.equal(shown(nextDate(until,1)),false,id);
    }else assert.equal(shown(nextDate(from,365)),true,id);
  }
  assert.deepEqual(noticesFor('qd-beer','2027-02-20').map(n=>n.closed),[true]);
  assert.deepEqual(noticesFor('qd-beer','2027-02-21').map(n=>n.from),['2027-02-21']);
});

test('notices include both local boundaries, expire immediately and work from the offline bundle',()=>{
  const museum=records.find(n=>n.id==='sh-museum')!;
  assert.deepEqual(noticesFor('sh-museum','2026-07-08'),[]);
  for(const date of ['2026-07-09','2026-12-24','2027-11-14'])assert.deepEqual(noticesFor('sh-museum',date),[museum]);
  assert.deepEqual(noticesFor('sh-museum','2027-11-15'),[]);
  for(const [id,before,from] of [['sn2','2026-09-14','2026-09-15'],['tianmen','2026-10-12','2026-10-13']] as const){
    assert.deepEqual(noticesFor(id,before),[]);
    assert.equal(noticesFor(id,from)[0]?.until,null);
    assert.equal(noticesFor(id,'2030-06-30')[0]?.text.length,2);
  }
  assert.deepEqual(noticesFor('palace','2026-12-24'),[]);
});

test('preparation keeps repeated dates, coalesces duplicate day rows and follows regional partners',()=>{
  const visits=cityVisits(['2026-07-08','2026-07-09','2026-07-10','2027-11-15'].map(date=>({date,stops:['sh-museum','bund']})),places);
  assert.deepEqual(noticeRows([...visits,...visits]).map(r=>r.visit.date),['2026-07-09','2026-07-10']);
  for(const [id,key,pick] of [['sn','sn2',2],['sh','sh-museum',3]] as const){
    const plan=defaultRegionPlan(id,'2026-12-24',[pick]);
    for(const zh of [true,false]){
      const list=noticeRows(regionalVisits(regionalDays(plan),regionalGuide(id).stops,zh));
      assert.equal(list.length,1);
      assert.equal(list[0]!.notice.id,key);
      assert.match(list[0]!.visit.name!,zh?/华山|上海博物馆/:/Mount Hua|Shanghai Museum/);
    }
  }
});

test('the People’s Square exhibition explains free entry and the Monday exception in both languages',()=>{
  const museum=noticesFor('sh-museum','2026-12-25')[0]!;
  assert.match(museum.text[0]!,/who gets in free before buying a ticket/);
  assert.match(museum.text[1]!,/购票前.*免票条件/);
  const [en,zh]=museum.detail!;
  assert.match(en!,/Children aged 6 or under enter free \(up to two per adult\)/);
  assert.match(en!,/Visitors with disabilities enter free with ID/);
  assert.match(en!,/Closed on Mondays except public holidays/);
  assert.match(zh!,/6 岁及以下儿童免票，每位成人最多可带两名/);
  assert.match(zh!,/残障人士凭有效证件免票/);
  assert.match(zh!,/周一闭馆，法定节假日除外/);
});

test('ticketed dates suppress the regular admission line in sight and day details',async()=>{
  const museum=places.find(p=>p.id==='sh-museum')!;
  const guides=await loadSightGuides('shanghai');
  const trip=buildTrip({...defaultPreferences(3,['shanghai']),start:'2026-12-23'});
  trip.days[1]!.stops=[museum.id];
  for(const lang of ['en','zh'] as const){
    const value=admissionText(museum,trip.days[1]!.date,lang==='zh');
    assert.equal(value,lang==='zh'?'需购票，符合条件者免票':'Paid entry unless exempt');
    const visit=dayTimeline({trip,catalog:places},1,lang,guides).items.find(v=>v.id==='visit:sh-museum')!;
    assert.ok(visit.details.some(row=>row.value===value));
    assert.equal(admissionText(museum,'2027-11-15',lang==='zh'),museum.ticketCny);
  }
});

test('a museum suggested after Yuyuan reaches preparation without changing the saved stops',async()=>{
  const trip=buildTrip({...defaultPreferences(3,['shanghai']),start:'2026-12-23'});
  trip.fillGaps=true;
  trip.days.forEach((day,i)=>{day.stops=i===1?['yuyuan']:[]});
  const saved=JSON.stringify(trip);
  for(const lang of ['en','zh'] as const){
    const visits=await suggestedVisits(trip,places,lang);
    assert.deepEqual(noticeRows(visits).map(r=>[r.visit.id,r.visit.date]),[['sh-museum','2026-12-24']]);
    assert.equal(JSON.stringify(trip),saved);
    assert.deepEqual(await suggestedVisits({...trip,fillGaps:false},places,lang),[]);
  }
});

test('regional day pages and preparation agree on the actual visit date and sight id',async()=>{
  for(const [region,pick,city] of [['sn',2,'xian'],['sh',3,'shanghai']] as const){
    const plan=defaultRegionPlan(region,'2026-12-23',[pick]);
    const days=regionalDays(plan);
    const guides=await loadSightGuides(city);
    const prep=noticeRows(regionalVisits(days,regionalGuide(region).stops,false));
    assert.equal(prep.length,1);
    const shown=days.flatMap((_,i)=>noticeRows(timelineVisits(dayTimeline({plan},i,'en',guides))));
    assert.deepEqual(shown.map(r=>[r.visit.date,r.notice]),prep.map(r=>[r.visit.date,r.notice]));
  }
});

test('partial notices preserve access, both Beitou records and both pier sources',()=>{
  const date='2026-12-24';
  const visits=Array(2).fill({id:'tp-beitou',date});
  assert.deepEqual(noticeRows(visits).map(r=>r.notice.from).sort(),['2025-01-24','2026-11-09']);
  assert.equal(noticesFor('tp-beitou','2025-01-23').length,0);
  assert.equal(noticesFor('tp-beitou','2027-10-31').length,2);
  assert.equal(noticesFor('tp-beitou','2027-11-01').length,1);
  const pier=noticesFor('qd-zhanqiao','2026-12-31')[0]!;
  assert.match(pier.detail?.[1]??'',/^栈桥尽头的回澜阁/);
  assert.equal(pier.source,'https://www.sohu.com/a/1111244911_120646855');
  assert.deepEqual(pier.additionalSources,['https://weibo.com/2/detail/5353869539279904']);
  assert.deepEqual(noticesFor('qd-zhanqiao','2027-01-01'),[pier]);
  assert.equal(noticesFor('tp-101','2027-01-17').length,1);
  assert.equal(noticesFor('tp-101','2027-01-18').length,1);
  for(const n of records){
    const beitouMuseum=n.id==='tp-beitou'&&n.from==='2026-11-09';
    assert.equal(n.checked,beitouMuseum?'2026-12-24':'2026-12-25',n.id+' '+n.from);
    assert.equal(!!n.closed,n.id==='ly-museum'||n.id==='qd-beer'&&n.from==='2026-12-01');
    assert.ok(n.text.every(line=>line.split(/[.。!?！？]/).filter(s=>s.trim()).length===1),n.id);
  }
});

test('the pier and Taipei 101 give plans, not confirmed dates, through the last day of January',()=>{
  const pier=noticesFor('qd-zhanqiao','2026-12-25')[0]!;
  const tower=noticesFor('tp-101','2026-12-25')[0]!;
  for(const n of [pier,tower]){
    assert.equal(n.until,'2027-01-31');
    assert.deepEqual(noticesFor(n.id,'2027-01-31'),[n]);
    assert.deepEqual(noticesFor(n.id,'2027-02-01'),[]);
  }
  assert.match(pier.text[0]!,/Huilan Pavilion’s latest notice or ask on site before walking/);
  assert.match(pier.text[1]!,/栈桥尽头前.*回澜阁的开放公告或在现场询问/);
  assert.match(pier.detail![0]!,/reopening.*was planned for late December 2026/);
  assert.match(pier.detail![1]!,/原计划于 2026 年 12 月下旬重新开放/);
  assert.match(tower.text[0]!,/Before buying a ticket, check the price and whether .*91 is open/);
  assert.match(tower.text[1]!,/购票前.*核对票价.*91 层户外观景台是否开放/);
  assert.match(tower.detail![0]!,/planned for mid-January 2027, with a ticket price increase at the same time/);
  assert.match(tower.detail![1]!,/原定于 2027 年 1 月中旬重开，票价预计从重开当天起上调/);
});

test('Tianmen directions stay behind the summary in two sentences and both languages',()=>{
  const change=noticesFor('tianmen','2027-01-14')[0]!;
  const [en,zh]=change.detail!;
  assert.match(en!,/^Only Route C runs\. Take the shuttle from the city cableway station to the mountain gate, then the Tianmen Cave express cableway and the escalators to the summit, and return the same way\.$/);
  assert.match(zh!,/^目前只开放 C 线。从市区索道站乘接驳车到山门，换乘天门洞快线索道，再乘穿山扶梯登顶，返程原路返回。$/);
  assert.match(change.caution![0]!,/Glass walkways/);
  assert.match(change.caution![1]!,/玻璃栈道/);
});
