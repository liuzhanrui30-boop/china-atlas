import {displayedMinutes} from './display-duration';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cityIds,places} from '../src/catalog';
import {dayTimeline} from '../src/dayTimeline';
import {points,ride,taxiMinutes} from '../src/dayTravel';
import {printSection,publicDay} from '../src/dayPrint';
import {defaultRegionPlan,regionalDays} from '../src/regionPlan';
import {loadSightGuides} from '../src/sightGuides';
import {build,dayCases} from './dayCases';

test('61 trips allow for access and waiting in both directions, admission and the flight home',async()=>{
  const trips=dayCases();
  assert.equal(trips.length,61);
  const guides=Object.assign({},...await Promise.all(cityIds.map(loadSightGuides)));
  const types=new Set<string>();
  let outbound=0,returning=0,direct=0,rail=0;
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
      const previous=items.slice(0,items.indexOf(r)).reverse().find(m=>m.mode||m.stop)?.stop;
      const mountain=[previous?.id,r.id.slice(5)].some(id=>
        ['great-wall','tianchi','hs-mountain','tp-jiufen','gy-huangguoshu','gy-xijiang','yj-changbai'].includes(id??''));
      const road=1.35*r.km;
      const car=5*Math.ceil((Math.min(40,road)*60/45+Math.max(0,road-40)*60/(mountain?55:70)+(day.slow?10:5))/5);
      if(r.mode==='train'){
        assert.ok(r.end-r.start<1.5*car+5,label+' rail must not use the bus floor');
        if(day.kind==='full'){
          rail++;
          const parts=r.details.find(l=>l.label==='Estimated times')!.value;
          const times=parts.split(' · ').map(part=>displayedMinutes(part.slice(part.search(/\d/)),'en'));
          assert.equal(times.length,4);
          assert.equal(times[1],30);
          assert.equal(times.reduce((sum,t)=>sum+t,0),r.end-r.start);
          assert.ok(times[2]!<car,label+' rail portion');
        }
      }else assert.ok(r.end-r.start>=1.5*car+5,label+' '+r.id);
      assert.ok(r.details.some(l=>l.label==='Taxi alternative'&&displayedMinutes(l.value.split(' · ')[1]!,'en')===car),label+' '+r.id);
      if(r.mode==='train'&&day.kind==='full'&&r.kind==='move')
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
  assert.ok(outbound>0&&returning>0);
  assert.equal(rail,12,'all six rail excursions keep both trains');
  assert.equal(direct,0,'the standard itineraries no longer need to replace trains with taxis');
});

test('Bell Tower to the pits includes the last mile both ways, with direct rides for a child or a late start',()=>{
  const bell={name:'Bell Tower',point:points.xian.hotels['Bell Tower']};
  const pits={id:'army',name:'Terracotta Army',point:points.xian.sights.army};
  for(const [a,b] of [[bell,pits],[pits,bell]] as const){
    const bus=ride(a,b,false);
    assert.equal(bus.mode,'bus');assert.equal(bus.minutes,105);assert.equal(bus.taxiMinutes,65);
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
    if(mode==='taxi')assert.ok(leg.details.some(l=>l.value.includes('Allow time for the visit')));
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

test('road estimates change speed only beyond 40 km and keep slower mountain approaches',()=>{
  for(const km of [5,15,25,40,41,80,150,200]){
    const approach=Math.min(km,40)/(km>15?45:20)*60;
    for(const slow of [false,true]){
      const allowance=approach+(slow?10:5);
      const extra=Math.max(0,km-40);
      assert.equal(taxiMinutes(km/1.35,slow),5*Math.ceil((allowance+extra*60/70)/5));
      assert.equal(taxiMinutes(km/1.35,slow,'hs-mountain'),5*Math.ceil((allowance+extra*60/55)/5));
      assert.equal(taxiMinutes(km/1.35,slow,undefined,'hs-mountain'),taxiMinutes(km/1.35,slow,'hs-mountain'));
    }
  }
  for(const [sight,regional] of [['xn-lake','qh0'],['tianchi','xj2'],['cd-jinshanling','he1'],['ls-yamdrok','xz2']]){
    assert.equal(taxiMinutes(120,false,sight),taxiMinutes(120,false,regional));
    assert.ok(taxiMinutes(120,false,regional)>taxiMinutes(120,false));
  }
  for(const [city,area,id,taxi,publicTime] of [
    ['beijing','Wangfujing','great-wall',105,165],['xian','Bell Tower','army',65,105],
    ['huangshan','Tunxi Old Street','hs-mountain',85,135],['qingdao','May Fourth Square','TAO',75,120],
    ['hongkong','Tsim Sha Tsui','HKG',55,65],['xian','Bell Tower','XIY',55,90],
  ] as const){
    const p=points[city],hotel={name:area,point:p.hotels[area]},end={name:id,id,point:p.sights[id]??p.airports[id]};
    for(const trip of [ride(hotel,end,false),ride(end,hotel,false)]){
      assert.equal(trip.taxiMinutes,taxi,id);
      assert.equal(trip.minutes,publicTime,id);
    }
  }
});

test('day trains reverse the connections and include a separate station allowance in each direction',async()=>{
  const trips=dayCases();
  const guides=Object.assign({},...await Promise.all(cityIds.map(loadSightGuides)));
  for(const [i,j,station,zhStation,first,train,last,back] of [
    [54,1,'Changbaishan','长白山站',35,80,50,50],
    [7,3,'Dali','大理站',35,120,40,35],
    [17,1,'Anshun West','安顺西站',30,45,60,60],
    [17,2,'Kaili South','凯里南站',30,65,70,70],
    [49,1,'Anshun West','安顺西站',30,45,60,60],
    [49,2,'Kaili South','凯里南站',30,65,70,70],
  ] as const){
    const trip=trips[i]!,source={trip,catalog:places};
    for(const lang of ['en','zh'] as const){
      const z=lang==='zh';
      const v=dayTimeline(source,j,lang,guides);
      assert.deepEqual(v.conflicts,[]);
      const legs=v.items.filter(r=>r.mode==='train');
      assert.equal(legs.length,2);
      assert.ok(legs[0]!.start>=420&&legs[0]!.start<=480);
      for(const [n,row] of legs.entries()){
        const details=row.details.find(l=>l.label===(z?'分段估算':'Estimated times'))!.value;
        const segments=row.details.find(l=>l.label===(z?'火车区间':'Rail segment'))!.value.split(z?' 至 ':' to ');
        assert.ok(segments[1-n]!.includes(z?zhStation:station));
        assert.deepEqual(details.split(' · ').map(part=>displayedMinutes(part.slice(part.search(/\d/)),lang)),n?[back,30,train,first]:[first,30,train,last]);
        assert.equal(row.end-row.start,first+30+train+(n?back:last));
        assert.match(row.context,z?/估算/:/est\./);
      }
      const label=z?'一日游':'Day trip';
      const notes=v.notes.filter(l=>l.label===label);
      assert.equal(notes.length,1);
      assert.match(notes[0]!.value,z?/往返.*游览.*住一晚/:/round trip takes longer.*night/);
      const bring=v.notes.find(l=>l.label===(z?'随身物品':'Bring'))!.value;
      assert.match(bring,z?/护照.*票/:/passport.*Ticket/);
      if(v.visited.some(s=>s.id==='erhai')){
        const move=v.items.find(r=>r.id==='move:erhai')!;
        assert.match(move.pin!,/磻溪/);
        assert.equal(legs[1]!.from,move.pin);
        assert.ok(!move.details.some(l=>/Longkan|龙龛/.test(l.value)));
      }
      if(v.visited.some(s=>s.id==='gy-xijiang')){
        assert.ok(v.items.filter(r=>r.kind==='lunch'||r.kind==='dinner').every(r=>/Xijiang|西江/.test(r.context)));
        assert.ok(!v.items.flatMap(r=>r.details).some(l=>/Stay over|住一晚/.test(l.value)));
      }
      const html=printSection(publicDay(source,j,lang,guides),lang);
      assert.ok(html.includes(notes[0]!.value)&&html.includes(z?zhStation:station));
      if(i===54)assert.ok(v.items.find(r=>r.id==='visit:yj-changbai')!.visitMinutes!>=240);
    }
  }
});

test('longer round trips and every day ride over 210 minutes have one overnight suggestion',async()=>{
  const guides=Object.assign({},...await Promise.all(cityIds.map(loadSightGuides)));
  let long=0,short=0;
  for(const trip of dayCases())for(const [i,d] of trip.days.entries()){
    const v=dayTimeline({trip,catalog:places},i,'en',guides);
    const warnings=v.notes.filter(l=>l.label==='Day trip');
    assert.ok(warnings.length<=1);
    if(v.day.kind!=='full'){assert.equal(warnings.length,0);continue}
    const rides=v.items.filter(r=>(r.kind==='move'||r.kind==='return')&&r.mode!=='walk'&&r.mode!=='check');
    const lengthy=rides.some(r=>r.end-r.start>210);
    const excursion=rides.filter(r=>r.km!>15||r.end-r.start>60);
    const time=excursion.reduce((n,r)=>n+r.end-r.start,0);
    const visits=v.items.filter(r=>r.stop||r.to?.startsWith('dusk:')).reduce((n,r)=>n+r.end-r.start,0);
    if(lengthy||time>visits&&visits>0){
      assert.equal(warnings.length,1,d.city+' '+d.date);
      assert.match(warnings[0]!.value,/night/);
      if(lengthy)long++;
    }
    if(!excursion.length){assert.equal(warnings.length,0);short++}
  }
  assert.ok(long>0&&short>0);
});

test('the early Jiufen bus leaves time for tea before lunch in both languages',()=>{
  const trip=dayCases().find(t=>t.days.some(d=>d.stops.includes('tp-jiufen')))!;
  const index=trip.days.findIndex(d=>d.stops.includes('tp-jiufen'));
  for(const lang of ['en','zh'] as const){
    const {items}=dayTimeline({trip,catalog:places},index,lang);
    const bus=items.find(r=>r.id==='move:tp-jiufen')!;
    const tea=items.find(r=>r.kind==='rest')!;
    assert.equal(bus.mode,'bus');
    assert.equal(tea.title,lang==='en'?'Tea in Jiufen':'在九份喝茶');
    assert.equal(tea.start,bus.end);
    assert.equal(tea.end-tea.start,60);
    assert.equal(tea.end,items.find(r=>r.kind==='lunch')!.start);
  }
});

test('regional day trains also keep transfers separate from the train ride',()=>{
  for(const [id,station,minutes] of [
    ['sc','Leshan station',170],['sn','Huashan North',155],['gz','Anshun West',165],
  ] as const){
    const plan=defaultRegionPlan(id,'2030-05-05');
    if(id==='sn')plan.order=[1,2,0];
    const index=regionalDays(plan).findIndex(d=>d.picks.includes(id==='gz'?0:2));
    const view=dayTimeline({plan},index);
    const legs=view.items.filter(r=>r.mode==='train');
    assert.equal(legs.length,2);
    assert.deepEqual(view.conflicts,[]);
    for(const r of legs){
      assert.equal(r.end-r.start,minutes);
      assert.ok(r.details.some(l=>l.value.includes(station)));
    }
  }
});
