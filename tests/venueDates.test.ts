import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cities,places} from '../src/catalog';
import {dayTimeline} from '../src/dayTimeline';
import {taxiCost,taxiMinutes} from '../src/dayTravel';
import {estimateTrip,visitBand} from '../src/estimate';
import {toChinese} from '../src/language';
import {buildTrip,defaultPreferences,openOn} from '../src/planner';
import {defaultRegionPlan,regionalDays,regionalGuide} from '../src/regionPlan';
import {destination} from '../src/visit';
import {loadSightGuides} from '../src/sightGuides';
import {dayCases} from './dayCases';
import {guideHours} from '../src/visitFit';

const place=(id:string)=>places.find(p=>p.id===id)!;
const hours=(id:string,date:string)=>{
  const {open,close,entry}=guideHours(place(id),date)!;
  return [open,close,entry];
};

test('translated tariffs and visit notes do not introduce an unrelated city',()=>{
  const drum=place('drum-tower'),[first,second]=drum.ticketCny!.match(/¥\d+/g)!;
  assert.equal(toChinese(drum.ticketCny!),'鼓楼 '+first+' / 钟楼 '+second);
  assert.equal(toChinese(place('drum').name),'西安鼓楼');
  assert.equal(toChinese(place('bell').name),'西安钟楼');
  assert.equal(places.length,283);
  for(const p of places){
    for(const value of [p.ticketCny,p.note,p.insiderTip,p.bookingTip,p.reservation,p.hours,p.bestTime]){
      if(!value)continue;
      const translated=toChinese(value);
      for(const city of Object.values(cities)){
        if(city.id!==p.city&&translated.includes(city.chinese))
          assert.ok(value.includes(city.name),p.id+' '+value+' / '+translated);
      }
    }
  }
  assert.match(toChinese(place('hs-huizhou').ticketCny!),/街巷免费.*宅院另购票/);
  assert.match(toChinese(place('oct-loft').ticketCny!),/展览收费各异/);
  assert.match(toChinese(place('ls-potala').ticketCny!),/冬季优惠视具体安排而定/);
  assert.match(toChinese(place('cd-jinshanling').note),/修复/);
  assert.match(toChinese(place('dt-yingxian').note),/未用铁钉/);
  assert.match(toChinese(place('sy-wuzhizhou').note),/珊瑚礁/);
  assert.match(toChinese(place('kg-id-kah').note),/广场.*免费/);
});

test('museum seasons, last entries and last tickets switch on the advertised dates',()=>{
  for(const d of ['2026-11-01','2027-01-16','2027-04-30'])assert.deepEqual(hours('ls-museum',d),[600,1050,990]);
  for(const d of ['2026-10-31','2027-05-01'])assert.deepEqual(hours('ls-museum',d),[540,1020,undefined]);
  assert.deepEqual(hours('sys-industry','2027-03-31'),[540,990,960]);
  assert.deepEqual(hours('sys-industry','2027-04-01'),[540,1020,undefined]);
  assert.deepEqual(hours('tp-palace','2027-03-31'),[540,1020,990]);
  assert.equal(place('tp-palace').ticketCny,'NT$350');
  assert.match(place('tp-palace').reservation!,/website or at the entrance by 16:30/);
  assert.match(place('dt-hanging').reservation!,/seven days ahead.*2,475/);
  assert.ok(places.filter(p=>/reserve a free or timed slot/i.test([p.bookingTip,p.reservation].join(' '))).every(p=>p.free));
  for(const id of ['tp-palace','dt-hanging','sys-industry','ls-museum','tp-beitou','tp-101','gy-jiaxiu','hh-museum']){
    const p=place(id);
    for(const value of [p.bookingTip,p.hours,p.ticketCny,p.insiderTip,p.zone])if(value)
      assert.match(toChinese(value),/\p{Script=Han}/u,id+' · '+value);
  }
  const baths=place('tp-beitou');
  assert.doesNotMatch(baths.ticketCny!+baths.insiderTip,/NT\$60|public outdoor bath/i);
  assert.match(baths.insiderTip!,/Thermal Valley.*Monday/);
});

test('Beitou never adds an invented bath fee to the Taipei budget',()=>{
  const baths=place('tp-beitou');
  const trip=buildTrip({...defaultPreferences(1,['taipei']),start:'2027-01-13'});
  trip.days[0]!.stops=[];
  const base=estimateTrip(trip,places);
  trip.days[0]!.stops=[baths.id];
  const current=estimateTrip(trip,places);
  assert.deepEqual(current.unpriced,[baths.name]);
  assert.deepEqual(current.total,base.total);
  const park={...baths,ticketCny:'Free park · private baths priced by hotel'};
  assert.deepEqual(visitBand(park),[0,0]);
  const walk=estimateTrip(trip,[park]);
  assert.deepEqual(walk.tickets,[0,0]);
  assert.deepEqual(walk.unpriced,[]);
  assert.deepEqual(walk.total,base.total);
  assert.ok(walk.total.every(n=>Number.isFinite(n)&&n>0));
});

test('Jiaxiu admission observes Monday holidays and the evening route stays on the bridge',()=>{
  const p=place('gy-jiaxiu');
  assert.equal(p.closure,1);
  assert.deepEqual(hours(p.id,'2026-09-02'),[540,1080,undefined]);
  assert.ok(openOn(p,'2026-08-31'));
  assert.ok(!openOn(p,'2026-09-07'));
  assert.ok(openOn(p,'2027-04-05'));
  assert.ok(!openOn(p,'2027-04-12'));
  const trip=buildTrip({...defaultPreferences(3,['guiyang']),start:'2027-04-11'});
  trip.days.forEach((d,i)=>{d.stops=i===1?[p.id]:[]});
  const v=dayTimeline({trip,catalog:places},1);
  const outside=v.items.find(r=>r.stop?.id===p.id)!;
  assert.equal(outside.kind,'evening');
  assert.match(outside.title,/from the bridge/);
  assert.ok(!outside.details.some(l=>l.label==='Booking'||l.label==='Hours'));
  assert.deepEqual(v.conflicts,[]);
});

test('Hohhot uses the verified new building and its address for city and regional visits',()=>{
  const p=place('hh-museum'),address='内蒙古自治区呼和浩特市赛罕区新华东街76号 内蒙古博物院(新馆)';
  const stop=regionalGuide('nm').stops[3]!;
  assert.equal(stop.partner?.id,p.id);
  const point=[111.75807222222222,40.84008055555555];
  assert.equal(stop.pointPending,false);
  assert.deepEqual([stop.location.lon,stop.location.lat],point);
  assert.equal(stop.location.source,'Q13410768');
  assert.equal(stop.pin,address);
  assert.equal(p.address,address);
  assert.equal(destination(p.id,p.address),address);
  const trip=buildTrip({...defaultPreferences(3,[p.city]),start:'2027-01-13'});
  trip.days.forEach((d,i)=>{d.stops=i===1?[p.id]:[]});
  const plan=defaultRegionPlan('nm','2027-01-13',[3]);
  const i=regionalDays(plan).findIndex(d=>d.picks.includes(3));
  for(const v of [dayTimeline({trip,catalog:places},1),dayTimeline({plan},i)]){
    const museum=v.visited.find(s=>s.place?.id===p.id)!;
    assert.equal(museum.pin,address);
    assert.deepEqual(museum.point,point);
    const move=v.items.find(r=>r.id==='move:'+museum.id)!;
    assert.equal(move.mode,'taxi');
    assert.deepEqual(move.cost,taxiCost(move.km!));
    assert.equal(move.end-move.start,taxiMinutes(move.km!,v.day.slow));
  }
});

test('Mogao road legs use the exhibition centre both ways, with the cave visit and both shuttles inside the visit',async()=>{
  const p=place('mogao'),guide=await loadSightGuides(p.city);
  const trip=buildTrip(defaultPreferences(3,[p.city],'2027-01-13'));
  trip.days.forEach((d,i)=>{d.stops=i===1?[p.id]:[]});
  const plan=defaultRegionPlan('gs','2027-01-13',[0]);
  const regionalIndex=regionalDays(plan).findIndex(d=>d.picks.includes(0));
  const address='甘肃省酒泉市敦煌市莫高镇阳关东路 莫高窟数字展示中心';
  assert.equal(p.address,address);
  for(const lang of ['en','zh'] as const){
    const centre=lang==='en'?'Mogao Digital Exhibition Center':'莫高窟数字展示中心';
    for(const v of [dayTimeline({trip,catalog:places},1,lang,guide),dayTimeline({plan},regionalIndex,lang,guide)]){
      const visit=v.items.find(r=>r.stop?.place?.id===p.id)!;
      const inbound=v.items.find(r=>r.id==='move:'+visit.stop!.id)!;
      const onward=v.items.slice(v.items.indexOf(visit)+1).find(r=>r.kind==='move'||r.kind==='return')!;
      assert.equal(inbound.to,centre);
      assert.ok(inbound.title.includes(centre));
      assert.equal(inbound.pin,address);
      assert.equal(onward.from,address);
      assert.ok(onward.details.some(d=>d.value.startsWith(centre)));
      for(const leg of [inbound,onward]){
        assert.equal(leg.mode,'check');
        assert.equal(leg.km,undefined);
        assert.equal(leg.cost,undefined);
        assert.equal(leg.end-leg.start,35);
      }
      assert.deepEqual(visit.stop!.point,[94.804166666667,40.037222222222]);
      assert.equal(visit.start,inbound.end);
      assert.equal(visit.end-visit.start,225);
      assert.deepEqual(visit.stop!.guide!.steps.map(s=>s.minutes),[30,55,30,80,30]);
      assert.deepEqual(v.conflicts,[]);
    }
  }
});

test('the museum transfer leaves time for a river walk before the evening in Qingyun',()=>{
  const trip=dayCases().find(t=>t.preferences.cities.length===1&&t.preferences.cities[0]==='guiyang'&&
    t.days.some(d=>d.stops.includes('gy-museum')&&d.stops.includes('gy-qingyun')))!;
  const i=trip.days.findIndex(d=>d.stops.includes('gy-museum'));
  for(const lang of ['en','zh'] as const){
    const v=dayTimeline({trip,catalog:places},i,lang);
    const times=['visit:gy-museum','dinner-area','visit:walk-guiyang-0','dinner','move:gy-qingyun','visit:gy-qingyun']
      .map(id=>v.items.find(r=>r.id===id)!);
    for(const [j,r] of times.entries())if(j)assert.ok(r.start>=times[j-1]!.end);
    assert.equal(times[1]!.pin,'贵阳青云市集');
    assert.equal(times[1]!.mode,'taxi');
    assert.equal(times[4]!.mode,'walk');
    assert.ok(times[5]!.start>=19*60);
    assert.ok(v.items.every(r=>r.kind!=='free'||r.end-r.start<=135));
    assert.deepEqual(v.conflicts,[]);
  }
});

test('without a river walk, the early ride is the only transfer to Qingyun',()=>{
  const trip=buildTrip({...defaultPreferences(6,['guiyang'],'2027-01-13'),pace:'Full'});
  const v=dayTimeline({trip,catalog:places},3);
  const rides=v.items.filter(r=>r.kind==='move'&&r.pin==='贵阳青云市集');
  assert.equal(rides.length,1);
  assert.equal(rides[0]!.id,'move:gy-qingyun');
  assert.ok(rides[0]!.end<=v.items.find(r=>r.kind==='dinner')!.start);
  assert.ok(v.items.find(r=>r.id==='visit:gy-qingyun')!.start>=19*60);
  assert.deepEqual(v.conflicts,[]);
});
