import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog';
import {editDay,repairDay} from '../src/dayEdits';
import {printableTimeline} from '../src/dayPrint';
import {dayTimeline,type Timeline} from '../src/dayTimeline';
import {fullyClosed,noticeRows,noticesFor,noticePeriod,suggestedVisits,timelineVisits} from '../src/notices';
import records from '../src/notices.json';
import {addStopToDay,availableStopsForDay,buildTrip,defaultPreferences,openOn,paces,tripTasks} from '../src/planner';
import {indoorChoice} from '../src/rainPlans';
import {defaultRegionPlan,regionalDays,regionalGuide,visitIssues} from '../src/regionPlan';
import {regionalTasks} from '../src/regionTasks';
import {loadSightGuides} from '../src/sightGuides';
import {isTrip} from '../src/tripsStore';
import {calendarFile,travelCardFile} from '../src/tripFiles';
import {visitOptions,visitStatus} from '../src/visitFit';

const place=(id:string)=>places.find(p=>p.id===id)!;
const source=(trip:ReturnType<typeof buildTrip>)=>({trip,catalog:places});
function absent(view:Timeline,id:string){
  assert.ok(!view.visited.some(s=>s.id===id));
  assert.ok(!view.day.options.some(s=>s.id===id));
  assert.ok(!view.items.some(r=>r.to===id||r.stop?.id===id||r.id==='move:'+id||r.ideas?.some(o=>o.stop.id===id)));
  assert.notEqual(view.rainStop?.id,id);
  assert.ok(!view.book.some(b=>b.label===place(id)?.name));
}

test('a full closure wins over priority, gap filling, rain, additions and booking tasks in every pace',async()=>{
  for(const id of ['ly-museum','qd-beer']){
    const p=place(id),guides=await loadSightGuides(p.city);
    for(const pace of paces){
      const trip=buildTrip({...defaultPreferences(3,[p.city]),start:'2027-01-13',pace},places,id);
      const options=visitOptions({trip,id:'test',name:p.city,updatedAt:'2026-12-24'},p,places,Date.parse('2026-12-24T04:00Z'));
      assert.deepEqual(options.slots,[]);
      assert.deepEqual(options.blocked.map(d=>d.reason),['closed','closed','closed']);
      for(const [i,d] of trip.days.entries()){
        assert.equal(visitStatus(p,d.date,0),'closed');
        assert.ok(!d.stops.includes(id));
        assert.ok(!availableStopsForDay(trip,i).some(s=>s.id===id));
        assert.equal(addStopToDay(trip,i,id),trip);
        for(const lang of ['en','zh'] as const){
          const v=dayTimeline(source(trip),i,lang,guides);
          assert.deepEqual(v.conflicts,[]);
          absent(v,id);
          assert.equal(editDay(source(trip),v,{kind:'add',id}),undefined);
        }
      }
      assert.ok(!tripTasks(trip).some(t=>t.id==='book-'+id));
      assert.ok(!(await suggestedVisits(trip,places,'en')).some(s=>s.id===id));
    }
  }
});

test('the last affected day is inclusive and an announced end restores the usual Luoyang timetable',()=>{
  const n:{id:string;until:string|null}=records.find(r=>r.id==='ly-museum')!;
  const original=n.until;
  assert.equal(original,null);
  assert.equal(fullyClosed(n.id,'2026-10-18'),false);
  assert.equal(fullyClosed(n.id,'2026-10-19'),true);
  assert.equal(fullyClosed(n.id,'2030-01-02'),true);
  const plan=()=>buildTrip({...defaultPreferences(3,['luoyang']),start:'2027-01-13'},places,n.id);
  try{
    n.until='2027-01-13';
    assert.equal(fullyClosed(n.id,n.until),true);
    const trip=plan(),date=trip.days.find(d=>d.stops.includes(n.id))!.date;
    assert.ok(date>n.until);
    assert.ok(tripTasks(trip).some(t=>t.id==='book-'+n.id));
    assert.ok(!openOn(place(n.id),'2027-01-18')); // Monday
    assert.ok(defaultRegionPlan('ha','2027-01-19').order.includes(3));
  }finally{n.until=original}
  assert.ok(plan().days.every(d=>!d.stops.includes(n.id)));
});

test('Qingdao switches from full closure to a partial notice on 21 February, including a suggested visit',async()=>{
  const id='qd-beer',guides=await loadSightGuides('qingdao');
  assert.equal(noticesFor(id,'2026-11-30').length,0);
  assert.equal(fullyClosed(id,'2026-12-01'),true);
  assert.equal(noticePeriod(noticesFor(id,'2027-02-20')[0]!,false),'1 December 2026 to 20 February 2027');
  for(const start of ['2027-02-20','2027-02-21']){
    const trip=buildTrip({...defaultPreferences(1,['qingdao']),start},places,id);
    const v=dayTimeline(source(trip),0,'en',guides);
    assert.deepEqual(v.conflicts,[]);
    assert.equal(trip.days[0]!.stops.includes(id),start==='2027-02-21');
    if(start==='2027-02-20')absent(v,id);
    else{
      assert.ok(v.visited.some(s=>s.id===id));
      assert.deepEqual(noticeRows(timelineVisits(v)).map(r=>r.notice.until),['2027-06-30']);
      assert.ok(!fullyClosed(id,start));
      const print=await printableTimeline(source(trip),'en',0);
      assert.ok(print.includes(noticesFor(id,start)[0]!.text[0]!));
      assert.ok(print.includes('21 February 2027 to 30 June 2027'));
    }
  }
  const trip=buildTrip({...defaultPreferences(3,['qingdao']),start:'2027-02-20'});
  assert.deepEqual((await suggestedVisits(trip,places,'en')).filter(v=>v.id===id).map(v=>v.date),['2027-02-21']);
  assert.equal(noticesFor(id,'2027-07-01').length,0);
});

test('saved stops retain their conflict and notice until repair, including a departure with only a walk left',async()=>{
  for(const id of ['ly-museum','qd-beer']){
    const city=place(id).city,guides=await loadSightGuides(city);
    for(const lang of ['en','zh'] as const){
      const trip=buildTrip({...defaultPreferences(3,[city]),start:'2027-01-13'});
      const i=city==='luoyang'?2:1;
      trip.days[i]!.stops=[id];
      const saved=JSON.stringify(trip),src=source(trip);
      const view=dayTimeline(src,i,lang,guides);
      assert.deepEqual(view.conflicts.map(c=>c.id),['visit:'+id]);
      assert.match(view.conflicts[0]!.message,/usually closed|通常不开放/);
      assert.ok(noticeRows(timelineVisits(view)).some(r=>r.notice.closed));
      assert.ok(!tripTasks(trip,places,lang).some(t=>t.id==='book-'+id));
      absent(view,id);
      const action=noticesFor(id,view.day.date)[0]!.text[lang==='zh'?1:0]!;
      for(const output of [travelCardFile(trip,places,lang),await printableTimeline(src,lang,i),
        calendarFile(trip,places,lang).replaceAll('\r\n ','')]){
        assert.ok(output.includes(action));
        assert.ok(!output.includes(place(id).address));
      }
      const repair=repairDay(src,view,'visit:'+id,lang,guides);
      assert.ok(repair&&'trip' in repair.fix&&isTrip(repair.fix.trip));
      assert.equal(JSON.stringify(trip),saved);
      const fixed=dayTimeline(repair.fix,i,lang,guides);
      assert.deepEqual(fixed.conflicts,[]);
      assert.ok(fixed.items.some(row=>row.stop&&repair.label.endsWith(row.stop.name)));
      assert.ok(!fixed.day.stops.some(s=>s.id===id));
      if(city==='luoyang')assert.ok(fixed.items.some(r=>r.outing&&r.end<=fixed.items.find(item=>item.id==='pickup')!.start));
    }
  }
});

test('Henan respects the partner closure in recommendations, rain, editing, saved days and preparation',()=>{
  const date='2027-01-13',plan=defaultRegionPlan('ha',date);
  assert.equal(regionalGuide('ha').stops[3]!.partner?.id,'ly-museum');
  assert.ok(!plan.order.includes(3));
  for(const [i] of regionalDays(plan).entries())absent(dayTimeline({plan},i),'ha3');
  assert.match(indoorChoice('ha',0,date,'en')!.title,/Yingtian/);
  const saved=defaultRegionPlan('ha',date,[3]);
  const i=regionalDays(saved).findIndex(d=>d.picks.includes(3));
  const v=dayTimeline({plan:saved},i);
  assert.deepEqual(visitIssues(saved).map(x=>x.index),[3]);
  assert.equal(v.conflicts[0]?.id,'visit:ha3');
  assert.ok(!regionalTasks(saved).some(t=>t.pick===3));
  assert.equal(noticeRows(timelineVisits(v))[0]?.notice.id,'ly-museum');
  const repair=repairDay({plan:saved},v,'visit:ha3','en',{});
  assert.ok(repair&&'plan' in repair.fix);
  assert.deepEqual(dayTimeline(repair.fix,i).conflicts,[]);
  assert.ok(!repair.fix.plan.order.includes(3));
  assert.deepEqual(saved.order,[3]);
});

test('a closure also blocks a saved evening and routes around it',()=>{
  const id='qd-may-fourth',start='2027-01-13';
  const trip=buildTrip({...defaultPreferences(3,['qingdao']),start});
  const i=trip.days.findIndex(d=>d.stops.includes(id));
  assert.ok(i>=0&&dayTimeline(source(trip),i).items.some(r=>r.kind==='evening'&&r.stop?.id===id));
  records.push({...records.find(n=>n.id==='ly-museum')!,id});
  try{
    const view=dayTimeline(source(trip),i);
    absent(view,id);
    assert.ok(view.conflicts.some(c=>c.id==='visit:'+id));
    assert.ok(buildTrip(trip.preferences).days.every(d=>!d.stops.includes(id)));
  }finally{records.pop()}
});
