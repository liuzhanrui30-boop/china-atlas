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
import {buildTrip,defaultPreferences} from '../src/planner';

const ids=new Set(places.map(p=>p.id));
for(const region of Object.keys(routes) as RegionId[]){
  for(const stop of regionalGuide(region).stops) if(!stop.partner&&stop.key!=='sn3') ids.add(stop.key);
}
const schema=z.strictObject({
  id:z.string().refine(id=>ids.has(id),'Unknown sight or a regional alias of a catalogue sight'),
  from:z.iso.date(),until:z.iso.date().nullable(),checked:z.iso.date(),
  source:z.url({protocol:/^https$/}),ticketRequired:z.literal(true).optional(),
  text:z.tuple([z.string().min(10).max(290).regex(/[a-z]/i),z.string().min(5).max(125).regex(/\p{Script=Han}/u)]),
}).refine(n=>!n.until||n.until>=n.from);
test('every notice names a real sight, two languages and a unique dated source',()=>{
  assert.equal(regionalNoticeId(regionalGuide('sn').stops[3]!), 'small-pagoda');
  const checked=schema.array().parse(records);
  assert.equal(new Set(checked.map(n=>[n.id,n.from,n.source].join('/'))).size,checked.length);
  for(const id of [undefined,'','huashan','sh3','sn3','not-a-place']) {
    assert.equal(schema.safeParse({...records[0],id}).success,false);
  }
  for(const id of ['sn2','tianmen','sh-museum'])assert.equal(noticesFor(id,'2026-12-24')[0]?.checked,'2026-12-23');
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

test('ticketed dates suppress the regular admission line in sight and day details',async()=>{
  const museum=places.find(p=>p.id==='sh-museum')!;
  const guides=await loadSightGuides('shanghai');
  const trip=buildTrip({...defaultPreferences(3,['shanghai']),start:'2026-12-23'});
  trip.days[1]!.stops=[museum.id];
  for(const lang of ['en','zh'] as const){
    const value=admissionText(museum,trip.days[1]!.date,lang==='zh');
    assert.equal(value,lang==='zh'?'所有观众均须凭票入场':'Every visitor needs a ticket');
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
