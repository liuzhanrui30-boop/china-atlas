import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog';
import {dayTimeline} from '../src/dayTimeline';
import {estimateTrip,visitBand} from '../src/estimate';
import {toChinese} from '../src/language';
import {buildTrip,defaultPreferences,openOn} from '../src/planner';
import {defaultRegionPlan,regionalDays,regionalGuide} from '../src/regionPlan';
import {destination} from '../src/visit';
import {guideHours} from '../src/visitFit';

const place=(id:string)=>places.find(p=>p.id===id)!;
const hours=(id:string,date:string)=>{
  const {open,close,entry}=guideHours(place(id),date)!;
  return [open,close,entry];
};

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

test('Hohhot uses the new building address without claiming a verified destination point',()=>{
  const p=place('hh-museum'),address='内蒙古自治区呼和浩特市赛罕区新华东街76号 内蒙古博物院(新馆)';
  const stop=regionalGuide('nm').stops[3]!;
  assert.equal(stop.partner?.id,p.id);
  assert.ok(stop.pointPending);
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
    assert.equal(museum.point,undefined);
    const move=v.items.find(r=>r.id==='move:'+museum.id)!;
    assert.equal(move.mode,'check');
    assert.equal(move.cost,undefined);
  }
});
