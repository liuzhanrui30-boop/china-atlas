import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places,type Place} from '../src/catalog';
import {makePlan,tripSpec,schedule} from '../src/agent';
import {buildTrip,defaultPreferences,resolvePins} from '../src/planner';
import {loadSightGuides} from '../src/sightGuides';
import {dayTimeline,type Timeline} from '../src/dayTimeline';
import {clock} from '../src/dayDetails';
import {printableTimeline} from '../src/dayPrint';
import {calendarFile,escapeCalendar,escapeText,travelCardFile} from '../src/tripFiles';
import {outingReview} from '../src/outingReview';
import {shortStay,sideTrip} from '../src/outingPlan';
import {readSharedTrip,tripCode} from '../src/transfer';
import {passDays} from '../src/dayPass';
import {isTrip} from '../src/tripsStore';
import {hotelStays} from '../src/overnights';
import {sharedSummary} from '../src/sharedDays';

const date='2027-01-13',catalog=places;
const outings=places.filter(p=>p.outing);
const example=(p:Place)=>buildTrip(defaultPreferences(p.outing?.stay==='emei'?3:p.outing?.stay==='zhuhai'?4:p.outing?.stay?5:1,[p.city],date),places,p.id);
const rows=(view:Timeline)=>view.items.map(r=>[r.id,r.title,r.start,r.end]);
function complete(view:Timeline,id:string,travel:boolean){
  assert.deepEqual(view.conflicts,[],id);
  const {items}=view;
  const kinds=travel&&view.day.arrival?['arrival','luggage','move','station','journey','checkin','dinner','evening']:
    travel&&view.day.departure?['breakfast','luggage','move','station','journey','lunch']:
    ['breakfast','move','lunch','dinner',travel?'checkin':'return',travel?'luggage':'visit','evening'];
  for(const kind of kinds){
    assert.ok(items.some(r=>r.kind===kind),id+' '+kind);
  }
  for(const [i,r] of items.entries()){
    assert.ok(r.title&&r.context&&!r.untimed&&r.start>=0&&r.end>r.start&&r.end<1440,id+' '+r.id);
    if(i)assert.ok(r.start>=items[i-1]!.end&&r.start-items[i-1]!.end<=120,id+' '+r.id);
  }
  assert.equal(new Set(items.map(r=>r.id)).size,items.length);
}
test('19 visits and every overnight transfer agree across the day, saved, shared, printed, offline and calendar views',async()=>{
  assert.equal(outings.length,19);
  for(const p of outings){
    const trip=example(p),source={trip,catalog},snapshot=JSON.stringify(trip);
    assert.ok(isTrip(JSON.parse(snapshot)),p.id);
    const passes=passDays(source);
    const shared=readSharedTrip(tripCode(trip),catalog);
    assert.ok(shared,p.id);
    const guides=await loadSightGuides(p.city);
    for(const lang of ['en','zh'] as const){
      const summary=sharedSummary(shared,catalog,lang);
      const calendar=calendarFile(trip,catalog,lang).replaceAll('\r\n ','');
      const offline=travelCardFile(trip,catalog,lang);
      let count=0;
      for(const [i,d] of trip.days.entries()){
        if(!d.stops.includes(p.id)&&!sideTrip(trip.days,i))continue;
        const travel=!d.stops.length;
        const view=dayTimeline(source,i,lang,guides);
        complete(view,p.id,travel);
        count++;
        assert.deepEqual(rows(dayTimeline({trip:shared,catalog},i,lang,guides)),rows(view),p.id);
        assert.deepEqual(rows(dayTimeline({trip:JSON.parse(snapshot),catalog},i,lang,guides)),rows(view),p.id);
        const html=await printableTimeline(source,lang,i);
        for(const item of view.items){
          const line=clock(item.start)+'–'+clock(item.end)+' · '+item.title;
          assert.ok(html.includes(escapeText(line)),p.id+' print '+line);
          assert.ok(offline.includes(escapeText(line)),p.id+' offline '+line);
          assert.ok(calendar.includes(escapeCalendar(line)),p.id+' calendar '+line);
        }
        if(travel){
          assert.equal(passes[i]!.phrase,'ticket');
          assert.match(passes[i]!.rows[d.kind==='arrival'?2:0]!.name,/Train/);
          assert.equal(summary.days[i]!.stops,view.day.base);
          assert.ok(view.items.some(r=>r.mode==='train'&&r.context.includes('12306')));
          assert.ok(view.items.findIndex(r=>r.kind==='luggage')<view.items.findIndex(r=>r.kind==='station'));
          if(p.outing?.stay==='aba')assert.ok(view.items.some(r=>r.id==='bus'));
        }else if(p.outing?.park){
          assert.match(view.items.find(r=>r.id==='lunch')!.context,lang==='zh'?/园内/:/park/);
          assert.ok(view.items.find(r=>r.id==='return')!.start>=990);
          assert.match(view.items.find(r=>r.stop?.id===p.id)!.context,lang==='zh'?/闭园/:/closing/);
        }
      }
      assert.equal(count,p.outing?.stay?3:1,p.id);
    }
    assert.equal(JSON.stringify(trip),snapshot);
  }
});

test('both Huanglong transfers and the visit details ask for a check without quoting a bus duration',async()=>{
  const trip=example(outings.find(p=>p.id==='huanglong')!);
  const guides=await loadSightGuides('chengdu');
  for(const lang of ['en','zh'] as const){
    const zh=lang==='zh';
    for(const day of [1,3]){
      const bus=dayTimeline({trip,catalog},day,lang,guides).items.find(r=>r.id==='bus')!;
      assert.match(bus.context,zh?/确认巴士班次和上车点/:/Check the bus and pickup point/);
      assert.doesNotMatch(bus.context,/\d/);
    }
    const visit=dayTimeline({trip,catalog},2,lang,guides).items.find(r=>r.stop?.id==='huanglong')!;
    const details=visit.details.map(d=>d.value).join(' ');
    assert.match(details,zh?/上车点和车程/:/pickup point and journey time/);
    assert.doesNotMatch(details,/35 (minutes|分钟)/);
  }
});

test('a saved length and start survive the lunch split, with only one price and no private data in exports',()=>{
  const trip=example(outings.find(p=>p.id==='shanghai-disneyland')!);
  trip.days[0]!.timing={'visit:shanghai-disneyland':{at:615,minutes:365}};
  trip.stays={shanghai:'Private accommodation'};
  const original=JSON.stringify(trip);
  const view=dayTimeline({trip,catalog},0);
  const visits=view.items.filter(r=>r.kind==='visit');
  assert.equal(visits[0]!.start,615);
  assert.equal(visits[0]!.visitMinutes,365);
  assert.equal(visits.reduce((n,r)=>n+r.end-r.start,0),365);
  assert.equal(visits[1]!.cost,undefined);
  assert.ok(calendarFile(trip,places,'en').includes('10:15–12:30'));
  assert.ok(!calendarFile(trip,places,'en').includes('Private accommodation'));
  assert.equal(readSharedTrip(tripCode(trip),places)!.days[0]!.agent,undefined);
  const copy=readSharedTrip(tripCode(trip,true),places)!;
  assert.equal(dayTimeline({trip:copy,catalog},0).items.find(r=>r.stop)!.start,615);
  assert.equal(JSON.stringify(trip),original);
});

test('short stays use the actual arrival and departure and keep a free afternoon on interior days',()=>{
  for(const p of outings.filter(shortStay)){
    const preferences={...defaultPreferences(3,[p.city],date),arrivalTime:'07:00'};
    const trip=buildTrip(preferences,catalog,p.id);
    assert.deepEqual(trip.days.map((_,i)=>sideTrip(trip.days,i)?.stage),['out','visit','back']);
    assert.deepEqual(hotelStays(trip).map(b=>[b.area,b.nights]),[[p.zone,2],[undefined,0]]);
    const first=dayTimeline({trip,catalog},0).items;
    assert.equal(first[0]!.id,'arrival');
    assert.equal(first[0]!.start,420);
    assert.ok(first.find(r=>r.kind==='checkin')!.end<=1140);
    const last=dayTimeline({trip,catalog},2).items;
    assert.deepEqual(last.slice(-3).map(r=>r.kind),['luggage','move','station']);
    assert.equal(last.at(-1)!.end,1080);
    const longer=buildTrip(defaultPreferences(5,[p.city],date),catalog,p.id);
    assert.ok(dayTimeline({trip:longer,catalog},1).items.find(r=>r.kind==='checkin')!.start<=810);
    assert.ok(dayTimeline({trip:longer,catalog},3).items.find(r=>r.id==='afternoon')!.start<=900);
    for(const edge of [{arrivalTime:'17:00'},{departureTime:'08:00'}]){
      assert.deepEqual(resolvePins({...preferences,...edge},[p.id],places).missing,[p.id]);
    }
  }
});

test('Qingcheng before Dujiangyan needs an early start and the later closing time',()=>{
  const ids=['mount-qingcheng','dujiangyan'];
  const pref=defaultPreferences(1,['chengdu'],'2027-04-10');
  const trip=buildTrip(pref,places,[...ids].reverse());
  assert.deepEqual(trip.days[0]!.stops,ids);
  for(const lang of ['en','zh'] as const){
    const day=dayTimeline({trip,catalog},0,lang);
    complete(day,'pair',false);
    assert.deepEqual(day.items.filter(r=>r.stop).map(r=>[r.stop!.id,r.start,r.end]),[[ids[0],510,810],[ids[1],900,1080]]);
    assert.equal(day.items.filter(r=>r.kind==='lunch').length,1);
  }
  for(const choice of [{start:date},{startTime:'09:00'},{pace:'Relaxed' as const}]){
    assert.equal(resolvePins({...pref,...choice},ids,places).missing.length,1);
  }
});

test('Helper, the late-start check and the actual day use the same lunch and connection windows',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-26T00:00Z')});
  for(const ids of [['mount-qingcheng','dujiangyan'],['shanghai-disneyland'],['badaling']]){
    const p=places.find(p=>p.id===ids[0])!;
    const original=buildTrip(defaultPreferences(1,[p.city],'2027-04-10'),catalog,ids);
    const trip=makePlan(tripSpec(original)),view=dayTimeline({trip,catalog},0);
    assert.deepEqual(view.conflicts,[]);
    for(const r of schedule(trip.days[0]!,catalog,9)){
      const visits=view.items.filter(v=>v.stop?.id===r.place.id||v.id==='resume:'+r.place.id);
      assert.equal(visits[0]!.start,r.start);
      assert.equal(visits.at(-1)!.end,r.end);
    }
  }
  const late={...defaultPreferences(1,['beijing'],date),startTime:'10:00'};
  assert.deepEqual(resolvePins(late,['badaling'],catalog).missing,['badaling']);
});

test('each review remedy is the exact checked plan, including a night move and a stay that now fits',()=>{
  for(const [n,cities,id,en,zh] of [
    [3,['chengdu'],'jiuzhaigou','Add 2 days','增加 2 天'],
    [2,['chengdu'],'mount-emei','Add 1 day','增加 1 天'],
    [3,['guangzhou'],'chimelong-ocean-kingdom','Add 1 day','增加 1 天'],
    [5,['shanghai','suzhou','hangzhou'],'wuzhen','Move one night from Suzhou to Hangzhou','从苏州移一晚到杭州'],
  ] as const){
    const f=defaultPreferences(n,[...cities],date),fit=resolvePins(f,[id],places);
    assert.deepEqual(fit.missing,[id]);
    for(const chinese of [false,true]){
      const fix=outingReview(f,fit,places,chinese)!;
      assert.equal(fix.label,chinese?zh:en);
      assert.match(fix.reason,chinese?/天/:/day/);
      assert.deepEqual(resolvePins(fix.plan,[id],places).missing,[]);
      assert.ok(buildTrip(fix.plan,places,id).days.some(d=>d.stops.includes(id)));
    }
  }
  const f=defaultPreferences(4,['chengdu'],date),fit=resolvePins(f,['mount-emei'],places);
  assert.deepEqual(fit.missing,[]);
  assert.equal(outingReview(f,fit,places,false),undefined);
});
