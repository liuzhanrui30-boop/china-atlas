import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cityIds,places} from '../src/catalog';
import {dayTimeline} from '../src/dayTimeline';
import {points,ride} from '../src/dayTravel';
import {loadSightGuides} from '../src/sightGuides';
import {build,dayCases} from './dayCases';

test('61 trips allow for access and waiting in both directions, admission and the flight home',async()=>{
  const trips=dayCases();
  assert.equal(trips.length,61);
  const guides=Object.assign({},...await Promise.all(cityIds.map(loadSightGuides)));
  const types=new Set<string>();
  let outbound=0,returning=0,direct=0;
  for(const trip of trips)for(const [i,d] of trip.days.entries()){
    const {items,day,conflicts}=dayTimeline({trip,catalog:places},i,'en',guides);
    const label=d.city+' '+d.date;
    assert.deepEqual(conflicts,[],label);
    for(const r of items){
      if(r.stop){
        if(!r.continuation)assert.ok(r.start<=(r.stop.entry??1440),label+' last admission '+r.id);
        assert.ok(r.start>=(r.stop.open??0)&&r.end<=(r.stop.close??1440),label+' hours '+r.id);
      }
      if((r.kind!=='move'&&r.kind!=='return')||r.km===undefined||r.km<=15)continue;
      if(r.mode==='taxi'&&r.details.some(l=>l.value.includes('Allow time for the visit')))direct++;
      if(r.mode!=='metro'&&r.mode!=='train'&&r.mode!=='bus')continue;
      const car=5*Math.ceil((1.35*r.km*60/45+(day.slow?10:5))/5);
      assert.ok(r.end-r.start>=1.5*car+5,label+' '+r.id);
      assert.ok(r.details.some(l=>l.label==='Taxi alternative'&&l.value.includes(car+' min')),label+' '+r.id);
      if(r.mode==='train'&&r.end-r.start>=300&&r.kind==='move')
        assert.ok(r.details.some(l=>l.label==='Return train'&&l.value.includes('last train')));
      types.add(r.mode);
      if(r.kind==='return'||r.id==='out')returning++;
      else outbound++;
    }
    if(day.departure&&!d.rail){
      const out=items.find(r=>r.id==='out')!;
      assert.equal(out.end,items.at(-1)!.start,label);
      assert.ok(items.at(-1)!.end-out.end>=120,label);
    }
  }
  assert.deepEqual(types,new Set(['bus','metro','train']));
  assert.ok(outbound>0&&returning>0&&direct>0);
});

test('Bell Tower to the pits includes the last mile both ways, with direct rides for a child or a late start',()=>{
  const bell={name:'Bell Tower',point:points.xian.hotels['Bell Tower']};
  const pits={id:'army',name:'Terracotta Army',point:points.xian.sights.army};
  for(const [a,b] of [[bell,pits],[pits,bell]] as const){
    const bus=ride(a,b,false);
    assert.equal(bus.mode,'bus');assert.equal(bus.minutes,110);assert.equal(bus.taxiMinutes,70);
    assert.equal(ride(a,b,{slow:true,answers:{childAges:[5]}}).mode,'taxi');
  }
  for(const [startTime,mode] of [['07:30','bus'],['09:00','taxi'],['15:00','taxi']] as const){
    const trip=build([['xian'],4,{startTime:startTime==='15:00'?'12:00':startTime}]);
    const index=trip.days.findIndex(d=>d.stops.includes('army'));
    if(startTime==='15:00')trip.days[index]!.timing={leave:{at:895}};
    const {items,conflicts,day}=dayTimeline({trip,catalog:places},index);
    assert.deepEqual(conflicts,[]);
    const visit=items.find(r=>r.id==='visit:army')!;
    const leg=items.find(r=>r.id==='move:army')!;
    assert.equal(leg.mode,mode);
    if(mode==='bus'){
      assert.match(leg.context,/Metro and bus/);
      assert.deepEqual(leg.cost,day.costs!.local.map(n=>Math.round(n*55/75)),'waiting does not increase the fare');
    }
    assert.ok(visit.start<=visit.stop!.entry!);
    if(startTime==='15:00')assert.equal(items.find(r=>r.kind==='return')?.mode,'taxi');
    else assert.ok(items.find(r=>r.id==='visit:huaqing')!.end<=1080);
  }
});

test('a fixed flight keeps a full museum slot, luggage pickup and security time',async()=>{
  const trip=build([['xian'],4,{pace:'Full'}]);
  const guides=await loadSightGuides('xian');
  trip.preferences.arrivalTime='13:00';
  trip.preferences.departureTime='16:00';
  const first=dayTimeline({trip,catalog:places},0,'en',guides);
  const last=dayTimeline({trip,catalog:places},3,'en',guides);
  assert.deepEqual([...first.conflicts,...last.conflicts],[]);
  assert.equal(first.items.find(r=>r.id==='hotel')?.mode,'taxi');
  assert.equal(first.items.find(r=>r.id==='visit:pagoda')?.visitMinutes,110);
  assert.equal(last.items.find(r=>r.id==='visit:shaanxi-museum')?.visitMinutes,150);
  assert.ok(last.items.some(r=>r.id==='pickup'));
  assert.equal(last.items.find(r=>r.id==='out')?.mode,'taxi');
  assert.equal(last.items.at(-1)?.start,810);
  assert.equal(last.items.at(-1)?.end,960);
});
