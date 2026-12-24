import assert from 'node:assert/strict';
import test from 'node:test';
import {assistant} from './helper-fixture.mjs';
import {saved} from './helper-replan-cases.mjs';
import {afterDaylight,schedule} from '../server/full-days.mjs';
import {savedTool} from '../server/trip-tools.mjs';
import {daysOf} from '../server/trip-view.mjs';

const start='2027-09-01';
const requests=[{lessWalking:true},{children:1},{pace:'Relaxed'},{interests:['History']},{rain:true}];
const visits=v=>v.items.filter(r=>r.kind==='visit'&&r.stop);
function clean(views){
  assert.deepEqual(views.flatMap(v=>v.conflicts.map(c=>c.message)),[]);
  assert.deepEqual(views.flatMap(v=>v.items.filter(afterDaylight).map(r=>[r.stop.id,r.end])),[]);
}

// Actual saved stop order from 63f7b26. Rebuilding a fixture through the
// corrected planner alone would stop exercising the migration-free repair.
function legacy(route){
  const xiamen=route[0]==='guangzhou';
  const t=saved(route,7,start);
  const old=xiamen?[['nanputuo'],['gulangyu'],['huandao']]:
    [['yj-museum','yj-university'],['yj-changbai','yj-river'],['yj-market']];
  for(const [i,stops] of old.entries())t.days[4+i].stops=stops;
  return t;
}
for(const route of [['guangzhou','xiamen'],['shenyang','yanji']]){
  test(route.join(' to ')+' avoids a closed transfer-day visit and repairs the original saved trip',async()=>{
    const trip=legacy(route),copy=structuredClone(trip),id=trip.days[4].stops[0];
    const old=await schedule(trip,'en');
    assert.equal(old[4].conflicts[0].id,'visit:'+id);
    const next=saved(route,7,start);
    assert.ok(!next.days[4].stops.includes(id));
    clean(await schedule(next,'en'));
    for(const args of [...requests,{foodNeeds:['vegetarian']}]){
      const result=await savedTool(trip,'replan_trip',args);
      clean(await schedule(result.trip,'en'));
      assert.ok(!result.trip.days[4].stops.includes(id));
      assert.deepEqual(trip,copy);
    }
  });
}

test('the late Xi’an train leaves ten minutes, so the teahouse moves within Chengdu',async()=>{
  const original=saved(['xian','chengdu'],8,start);
  for(const args of [{lessWalking:true},{children:1}]){
    const p=await savedTool(original,'replan_trip',args);
    const vs=await schedule(p.trip,'en');
    clean(vs);
    const at=vs.flatMap((v,i)=>visits(v).some(r=>r.stop.id==='chengdu-teahouse')?[i]:[]);
    assert.equal(at.length,1);
    assert.ok(at[0]>4);
    assert.equal(p.trip.days[at[0]].city,'chengdu');
    assert.ok(!p.trip.days[4].stops.includes('chengdu-teahouse'));
  }
});

test('outdoor arrivals and suggested trails finish by daylight, with real guide hours taking precedence',async()=>{
  for(const [cities,n,date,i,key,at] of [
    [['changsha','beijing'],7,start,0,'cs-orange',935],
    [['xining','beijing'],7,start,0,'xn-tibetan',965],
    ['pingyao',5,'2032-04-10',0,'py-bank',985],
    ['hongkong',5,'2032-04-10',3,'dragon-back',860],
    ['dali',5,'2032-04-10',1,'dl-cangshan',870],
    [['xian','xining'],7,start,4,'xn-dongguan',1020],
    [['xian','chengdu'],8,start,4,'chengdu-teahouse',975]
  ]){
    const vs=await schedule(saved(cities,n,date),'en');
    clean(vs);
    const row=visits(vs[i]).find(r=>r.stop.id===key);
    assert.ok(row,key);
    assert.deepEqual([row.start,row.end],[at,1050],key);
    assert.ok(row.end-row.start>=30,key);
  }
  assert.ok(!afterDaylight({kind:'visit',end:1080,stop:{place:{hours:'Daytime'},close:1080}}));
});

test('one light outing survives on otherwise free days in relaxed and child weeks',async()=>{
  for(const id of ['guangzhou','kunming','lijiang','chengdu','guilin','lhasa']){
    const trip=saved(id,7,'2032-04-10');
    const before=await schedule(trip,'en');
    const days=before.flatMap((v,i)=>v.day.kind==='free'&&visits(v).length===1?[i]:[]);
    assert.ok(days.length,id);
    for(const [tool,args] of [['replan_trip',{pace:'Relaxed'}],['change_pace',{pace:'Relaxed'}],['replan_trip',{children:1}]]){
      const p=await savedTool(trip,tool,args),vs=await schedule(p.trip,'en');
      clean(vs);
      for(const i of days){
        const rows=visits(vs[i]);
        assert.equal(rows.length,1,id+' day '+(i+1));
        assert.equal(rows[0].stop.id,visits(before[i])[0].stop.id,id);
        assert.ok(rows[0].end-rows[0].start<=70);
        assert.equal(p.trip.times[daysOf(trip)[i].date][rows[0].outing].at,rows[0].start);
      }
    }
  }
});

test('a requested day off stays free in a relaxed week',async()=>{
  const t=saved('lijiang',7,'2032-04-10');
  for(const [lang,question] of [['en','Make it relaxed and leave day 5 free.'],['zh','放慢节奏，第5天留空。']]){
    const p=await savedTool(t,'replan_trip',{pace:'Relaxed'},lang,{question});
    assert.deepEqual(visits((await schedule(p.trip,lang))[4]),[]);
  }
});

test('a saved explicit visit uses the last 30 minutes of daylight without moving its start',async()=>{
  const t=saved(['xian','chengdu'],8,start),date=daysOf(t)[4].date;
  const key='visit:chengdu-teahouse';
  t.times[date]={[key]:{at:1020,minutes:90}};
  const p=await savedTool(t,'replan_trip',{foodNeeds:['vegetarian']});
  assert.deepEqual(p.trip.times[date][key],{at:1020,minutes:30});
  assert.deepEqual(t.times[date][key],{at:1020,minutes:90});
  assert.deepEqual(p.trip.days[4].stops,t.days[4].stops);
  clean(await schedule(p.trip,'en'));
});

test('unplaceable visits are named once and protected visits stay with a time to check',async()=>{
  for(const [lang,check,left] of [['en',/Check whether/,/Left out/],['zh',/请确认/,/移除/]]){
    const route=['xian','chengdu'];
    const dropped=await savedTool(saved(route,7,start),'replan_trip',{lessWalking:true},lang);
    assert.ok(!dropped.trip.days.some(d=>d.stops.includes('chengdu-teahouse')));
    assert.equal(dropped.changes.filter(c=>left.test(c)&&c.includes('17:30')).length,1);
    for(const [t,deadline] of [[legacy(['guangzhou','xiamen']),'17:00'],[saved(route,8,start),'17:30']]){
      const date=daysOf(t)[4].date;
      for(const held of [{mustSee:t.days[4].stops},{lockedDates:[date]}]){
        const p=await savedTool({...t,...held},'replan_trip',{children:1},lang);
        assert.deepEqual(p.trip.days[4].stops,t.days[4].stops);
        assert.equal(p.changes.filter(c=>check.test(c)&&c.includes(deadline)).length,1,lang+' '+deadline);
        if(held.lockedDates)assert.deepEqual(p.trip.times[date],t.times[date]);
      }
    }
  }
});

test('a requested day off with a child leaves the next free day’s walk in place',async()=>{
  const t=saved('guangzhou',7,'2032-04-10');
  for(const [lang,question] of [['en','With one child, rest on day 5.'],['zh','带一个孩子，第五天休息。']]){
    const p=await savedTool(t,'replan_trip',{children:1},lang,{question});
    const vs=await schedule(p.trip,lang);
    assert.deepEqual(visits(vs[4]),[]);
    assert.equal(visits(vs[5])[0]?.stop.id,'lane-guangzhou-7');
  }
});

for(const kind of ['local','worker'])test(kind+' repairs both saved transfer conflicts in either language',async t=>{
  const {ask}=await assistant(t,kind);
  for(const route of [['guangzhou','xiamen'],['shenyang','yanji']]){
    const trip=legacy(route),id=trip.days[4].stops[0];
    for(const language of ['en','zh']){
      const zh=language==='zh';
      const {result}=await ask({q:zh?'带一个孩子，请调整行程。':'Replan with one child.',trip,language,
        calls:[['replan_trip',{children:1}]],reply:zh?'请核对时间。':'Check the times.'});
      const p=result.proposal;
      assert.ok(p,result.content);
      assert.ok(!p.trip.days[4].stops.includes(id));
      assert.equal(result.content.split('17:00').length,2,result.content);
      clean(await schedule(p.trip,language));
    }
  }
});

test('a saved full day with one late visit can move it without losing the whole request',async()=>{
  const t=saved('chengdu',4,start),date=daysOf(t)[1].date;
  for(const d of t.days)d.stops=d.stops.filter(k=>k!=='chengdu-teahouse');
  t.days[1].stops=['chengdu-teahouse'];
  t.days[2].stops=[];
  t.times[date]={'visit:chengdu-teahouse':{at:1040,minutes:90}};
  assert.ok((await schedule(t,'en'))[1].items.some(afterDaylight));
  const p=await savedTool(t,'replan_trip',{foodNeeds:['vegetarian']});
  const vs=await schedule(p.trip,'en');
  clean(vs);
  assert.ok(!p.trip.days[1].stops.length);
  assert.ok(visits(vs[1]).some(r=>r.outing));
  assert.equal(vs.flatMap(visits).filter(r=>r.stop.id==='chengdu-teahouse').length,1);
  assert.equal(p.changes.filter(c=>c.includes('17:30')).length,1);
});
