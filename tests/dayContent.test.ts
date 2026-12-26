import {attractionPoints} from './attractionPoints';
import {displayedMinutes} from './display-duration';
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cities,cityIds,places,type CityId} from '../src/catalog';
import {mealDetails,min} from '../src/dayDetails';
import {editDay,proposeEdit} from '../src/dayEdits';
import {indoors,nightGuide,rainOptions} from '../src/dayLocal';
import {dishKinds,localMenu} from '../src/dayMeals';
import {dayTimeline} from '../src/dayTimeline';
import {schedule} from '../src/agent';
import {routeSummary} from '../src/compare';
import {daySlots} from '../src/journey';
import {defaultRegionPlan,regionalDays} from '../src/regionPlan';
import {possibleClosure} from '../src/regionAccess';
import {distance,points,ride,taxiCost,terminal} from '../src/dayTravel';
import {loadSightGuides,type Point,type Guides} from '../src/sightGuides';
import {hotelFor,hotelStays,stayKey} from '../src/overnights';
import {isNightSight,rank,signatures} from '../src/signatures';
import {availableStopsForDay,buildTrip,defaultPreferences,openOn,paces,templatePreferences,templates} from '../src/planner';
import {totals} from '../src/dayPrint';
import {money} from '../src/regionBudget';
import {isTrip} from '../src/tripsStore';
import stops from '../src/dayEveningStops.json';

import {build,cases,dayCases,start} from './dayCases';

const guides=async()=>Object.assign({},...await Promise.all((['beijing','xian','shanghai'] as const).map(loadSightGuides)));

test('first visits cover the ranked catalogue at the suggested stay length',async()=>{
  const records=await guides();
  assert.deepEqual(new Set(Object.keys(signatures)),new Set(cityIds));
  const absent:string[]=[];
  for(const city of cityIds){
    const ids=signatures[city];
    assert.ok(ids.length>=3&&ids.length===new Set(ids).size,city);
    for(const id of ids)assert.equal(places.find(p=>p.id===id)?.city,city,id);
    const days=Number(cities[city].stay.match(/\d+/g)!.at(-1));
    const trip=build([[city],days]);
    const views=trip.days.map((_,i)=>dayTimeline({trip,catalog:places},i,'en',records));
    assert.deepEqual(views.flatMap(v=>v.conflicts),[],city);
    for(const view of views.filter(v=>v.day.kind==='full')){
      assert.ok(view.visited.length>=2||view.visited[0]!.minutes>=330,city+' needs a second visit');
    }
    for(const id of ids)if(!views.some(v=>v.visited.some(s=>s.id===id)))absent.push(id);
  }
  // April is outside the ice season. A three-day Datong stay has just
  // one full excursion day. A second one makes room for the Hanging Temple.
  // Luoyang Museum has no announced reopening date.
  assert.deepEqual(absent,['ice-snow-world','dt-hanging','ly-museum']);
  assert.ok(!openOn(places.find(p=>p.id==='ly-museum')!,'2027-04-07'));
  assert.ok(build([['datong'],4]).days.some(d=>d.stops.includes('dt-hanging')));
  assert.ok(buildTrip({...defaultPreferences(4,['harbin']),start:'2027-01-15'}).days.some(d=>d.stops.includes('ice-snow-world')));
});

test('61 itineraries protect first choices, evening slots and short transfers',async()=>{
  const trips=dayCases();
  assert.equal(trips.length,61);
  const records=await guides(),seenNight=new Set<string>();
  let changes=0,longDrives=0;
  const driving=(items:ReturnType<typeof dayTimeline>['items'])=>items.reduce((m,r)=>m+(r.mode==='taxi'?r.end-r.start:0),0);
  for(const trip of trips){
    const views=trip.days.map((_,i)=>dayTimeline({trip,catalog:places},i,'en',records));
    const ids=new Set(views.flatMap(v=>v.visited.map(s=>s.id)));
    const stays=hotelStays(trip);
    assert.equal(stays.reduce((n,b)=>n+b.nights,0),trip.days.length-1);
    for(const [i,d] of trip.days.entries()){
      const {day,visited,items,summary}=views[i]!,city=d.city,ctx=city+' '+d.date;
      const base=stays.find(b=>b.first<=i&&b.last>=i)!;
      assert.equal(day.area,hotelFor(trip,base).area,ctx);
      assert.ok(points[city].hotels[day.area],ctx);
      const changed=i>0&&trip.days[i-1]!.city===city&&views[i-1]!.day.area!==day.area;
      assert.equal(!!day.change,changed,ctx);
      if(changed){
        changes++;
        const flow=items.filter(r=>['pack','bags','checkin'].includes(r.id));
        assert.deepEqual(flow.map(r=>r.id),['pack','bags','checkin'],ctx);
        assert.equal(flow[0]!.context,views[i-1]!.day.area,ctx);
        assert.equal(flow[2]!.context,day.area,ctx);
        assert.ok(flow[1]!.details.some(l=>l.label==='Bags for the next hotel'));
      }
      if(driving(items)>120){
        longDrives++;
        // Compare the same route from every other listed base. A switch
        // on departure morning cannot change where the party slept.
        for(const area of new Set(cities[city].hotels.map(h=>h.area))){
          if(area===day.area)continue;
          const key=stayKey(trip.days,i);
          const alternative={...trip,stays:{[key]:area}};
          const from=day.departure?base.first:i;
          const choices=trip.days.slice(from,i+1).map((_,j)=>dayTimeline({trip:alternative,catalog:places},j+from,'en',records));
          assert.ok(choices.some(v=>driving(v.items)>120),ctx+' avoidable drive from '+area);
        }
      }
      const streets=visited.filter(s=>s.suggested&&(!s.place&&(!s.activity||s.activity==='street')||/\b(streets?|road|alleys?|hutongs?|lanes?)\b/i.test(s.en)));
      assert.ok(streets.length<=1,ctx);
      for(const street of streets){
        assert.ok(street.note&&street.note.length>15,ctx);
        if(!street.place)assert.ok(!summary.includes(street.name),ctx);
      }
      assert.equal(summary,day.leg?day.leg.from+' → '+day.leg.to:[day.base,...visited.filter(s=>s.place).map(s=>s.name)].join(' · '));
      for(const r of items){
        if(r.stop&&isNightSight(r.stop.id)){
          assert.equal(r.kind,'evening',ctx);
          assert.ok(r.start>=19*60,ctx);
          seenNight.add(r.stop.id);
        }
        if(r.kind==='evening'&&r.to){
          assert.ok(!day.walks?.find(s=>s.id===r.to)?.indoor,ctx);
          assert.doesNotMatch(r.title,/mall|shopping cent|Taikoo Li|Yitian West Street/i);
        }
      }
      // Try the missing signature both in free space and in place of any
      // lower-ranked appointment. Daylight, closure and transfer limits apply.
      for(const id of signatures[city].filter(id=>!ids.has(id))){
        if(city==='guilin'&&day.area==='Yangshuo'&&id==='elephant-hill'){
          assert.ok(ride({name:day.area,point:day.point},{name:id,point:points.guilin.sights[id]},day).minutes>90);
          continue;
        }
        for(const remove of [undefined,...d.stops.filter(s=>rank(city,s)>rank(city,id))]){
          const candidate={...trip,days:trip.days.map((a,j)=>j===i?{...d,stops:d.stops.filter(s=>s!==remove)}:a)};
          const choice=availableStopsForDay(candidate,i).find(s=>s.id===id);
          assert.ok(!choice?.fits||choice.closed,ctx+' missed '+id+' before '+remove);
        }
      }
    }
  }
  for(const id of ['hongyadong','tang-city','bund','victoria-harbour','fuzimiao'])assert.ok(seenNight.has(id),id);
  assert.ok(changes>=3);
  console.log('61 trips, '+changes+' same-city hotel changes, '+longDrives+' days with over two hours in taxis.');
});


test('Erhai walking times and directions keep Panxi separate from Longkan',async()=>{
  const plan=defaultRegionPlan('yn',start);
  const trips=dayCases();
  for(const [city,id,pin,minutes] of [['lijiang','erhai','磻溪',190],['dali','dl-erhai','龙龛',200]] as const){
    const records=await loadSightGuides(city);
    const guide=records[id]!;
    assert.equal(guide.steps.reduce((total,s)=>total+s.minutes,0),minutes);
    const trip=trips.find(t=>t.days.some(d=>d.stops.includes(id)))!;
    for(const lang of ['en','zh'] as const){
      const views=[dayTimeline({trip,catalog:places},trip.days.findIndex(d=>d.stops.includes(id)),lang,records)];
      if(id==='erhai')views.push(dayTimeline({plan},regionalDays(plan).findIndex(d=>d.picks.includes(1)),lang,records));
      for(const view of views){
        const visit=view.items.find(r=>r.stop?.place?.id===id)!;
        const move=view.items.find(r=>r.id==='move:'+visit.stop!.id)!;
        assert.equal(visit.stop!.minutes,minutes);
        assert.ok(move.pin?.includes(pin));
        assert.equal(visit.pin,move.pin);
        assert.ok(visit.details.some(d=>d.value===guide.entry[lang==='zh'?1:0]));
        const walk=visit.details.find(d=>d.label===(lang==='zh'?'游览顺序':'Walking order'))!;
        const total=walk.value.split('\n').reduce((sum,step)=>sum+displayedMinutes(step.split(' · ').at(-1)!,lang),0);
        assert.equal(total,visit.end-visit.start);
      }
    }
  }
});

test('the Lintong day keeps the gate check and all pits together before Huaqing Palace',async()=>{
  const records:Guides=await guides();
  const army=places.find(p=>p.id==='army')!;
  assert.equal(army.minutes,210);
  assert.equal(records.army!.steps.reduce((n,s)=>n+s.minutes,0),army.minutes);
  const summary=routeSummary(templates[0]!,places,'2030-05-05');
  assert.equal(summary.visits.find(p=>p.id==='army')!.minutes,210);
  // The pits take 210 minutes, but the outing still fills the day in Lintong.
  const classic=build(cases[0]!);
  const evening=classic.days.find(d=>d.stops.includes('tang-city'))!;
  assert.ok(evening.stops.includes('wall')&&!evening.stops.includes('army'));
  for(const pace of paces){
    for(const profile of [{},{people:3,childAges:[5]},{mobility:'limited' as const}]){
      const trip=build([['xian'],4,{pace,...profile}]);
      const index=trip.days.findIndex(d=>d.stops.includes('army'));
      assert.ok(index>=0);
      assert.equal(daySlots(trip.days[index]!,places).find(s=>s.place.id==='army')!.place.minutes,210);
      assert.equal(schedule(trip.days[index]!,places,9).find(s=>s.place.id==='army')!.place.minutes,210);
      for(const lang of ['en','zh'] as const){
        const {items,conflicts}=dayTimeline({trip,catalog:places},index,lang,records);
        assert.deepEqual(conflicts,[]);
        const pits=items.filter(r=>r.stop?.place?.id===army.id);
        assert.equal(pits.length,1);
        const visit=pits[0]!;
        assert.equal(visit.end-visit.start,210);
        const order=visit.details.find(l=>l.label===(lang==='zh'?'游览顺序':'Walking order'))!.value;
        const steps=order.split('\n').map(step=>displayedMinutes(step.split(' · ').at(-1)!,lang));
        assert.equal(steps.length,records.army!.steps.length);
        assert.equal(steps[0],30);
        assert.deepEqual(steps,records.army!.steps.map(s=>s.minutes));
        assert.ok(steps.every(m=>m>0&&m%5===0));
        assert.equal(steps.reduce((n,m)=>n+m,0),210);
        const palace=items.find(r=>r.stop?.id==='huaqing')!;
        const lunch=items.find(r=>r.id==='lunch')!,transfer=items.find(r=>r.id==='move:huaqing')!;
        assert.ok(lunch.start>=visit.end&&transfer.start>=lunch.end&&palace.start===transfer.end);
        assert.equal(transfer.end-transfer.start,ride(visit.stop!,palace.stop!,{slow:!!profile.people||!!profile.mobility,answers:profile}).minutes);
        assert.equal(palace.end-palace.start,160);
        assert.ok(palace.end<=palace.stop!.close!);
        assert.ok(items.some(r=>r.kind==='return'&&r.start>=palace.end));
      }
    }
    for(const lang of ['en','zh'] as const){
      const late=build([['xian'],4,{pace,startTime:'12:00'}]);
      const i=late.days.findIndex(d=>d.stops.includes('army'));
      const v=dayTimeline({trip:late,catalog:places},i,lang,records);
      assert.deepEqual(v.conflicts,[]);
      const row=v.items.find(r=>r.id==='visit:army')!;
      assert.equal(row.end-row.start,210);
      assert.ok(!v.items.some(r=>r.stop?.id==='huaqing'||r.continuation));
      assert.ok(row.details.some(d=>d.value.includes(lang==='zh'?'留足返回西安':'ride back to Xi’an')));
      assert.ok(v.items.some(r=>r.kind==='return'&&r.start>=row.end));
    }
  }
  const plan=defaultRegionPlan('sn',start);
  const i=regionalDays(plan).findIndex(d=>d.picks.includes(0));
  const outing=dayTimeline({plan},i,'en',records);
  const pits=outing.items.filter(r=>r.stop?.place?.id==='army');
  assert.equal(pits.length,1);
  assert.equal(pits[0]!.end-pits[0]!.start,210);
  assert.ok(outing.visited.some(s=>s.id==='huaqing'));
  const excluded=build([['xian'],4,{excluded:['huaqing']}]);
  assert.ok(!excluded.days.some((_,j)=>dayTimeline({trip:excluded,catalog:places},j,'en',records).visited.some(s=>s.id==='huaqing')));
});

test('time edits keep the paired palace, tea stop and regional museums on the day',async()=>{
  const records=await guides();
  for(const [which,index,id] of [[2,1,'huaqing'],[4,2,'food-chengdu'],[4,3,'sc3'],[6,2,'js3']] as const){
    const trip=build(cases[which]!);
    const src={trip,catalog:places},view=dayTimeline(src,index,'en',records);
    const row=view.items.find(r=>r.stop?.id===id)!;
    const length=row.end-row.start-10;
    const edit=proposeEdit(src,view,{kind:'time',id:row.id,minutes:length},'en',records)!;
    assert.equal(edit.message,undefined);
    const revised=dayTimeline(edit.candidate,index,'zh',records);
    const after=revised.items.find(r=>r.id===row.id)!;
    assert.equal(after.end-after.start,length);
    assert.deepEqual(revised.visited.map(s=>s.id),view.visited.map(s=>s.id));
  }
});

test('Chengdu and Chongqing use short local visits for the four open afternoons',async()=>{
  const records=await guides();
  const trip=build(cases[4]!);
  const expected:[number,string[]][]=[
    [1,['Funan River at Hejiang Pavilion']],[2,['Kuanzhai Alleys']],[3,['Sichuan Museum']],
    [5,['Huguang Guild Hall riverbank','Qiansimen Bridge south bank']],
  ];
  const seen=new Set<string>();
  for(const [i,names] of expected){
    const v=dayTimeline({trip,catalog:places},i,'en',records);
    const zh=dayTimeline({trip,catalog:places},i,'zh',records);
    assert.ok(!v.items.some(r=>r.kind==='free'&&r.end-r.start>=75),v.summary);
    assert.ok(v.items.every(r=>!r.stop?.show&&!r.stop?.en.match(/shopping|mall|department store|Times Square|IFS/i)));
    for(const name of names){
      const j=v.items.findIndex(r=>r.stop?.en===name);
      assert.ok(j>0,name);
      const row=v.items[j]!,move=v.items[j-1]!;
      assert.ok(row.stop!.suggested&&row.stop!.point&&!seen.has(row.stop!.id));
      seen.add(row.stop!.id);
      assert.equal(move.id,'move:'+row.stop!.id);
      assert.ok(move.end===row.start&&move.end-move.start<=25,name);
      assert.ok(row.details.some(l=>l.label==='Visit'&&l.value.length>20));
      assert.ok(zh.items[j]!.details.some(l=>l.label==='看点'&&/[\u3400-\u9fff]/.test(l.value)));
      const next=v.items.slice(j+1).find(m=>m.mode);
      assert.ok(next&&next.end-next.start<=25&&!next.id.startsWith('resume-route:'));
    }
    if(i===2){
      const jinli=v.items.find(r=>r.id==='move:jinli')!;
      assert.equal(jinli.mode,'walk');
      assert.equal(jinli.end-jinli.start,5);
    }
    if(i===5)assert.ok(!v.visited.some(s=>s.id==='three-gorges-museum')); // Monday
  }
  const later=build(cases[4]!);
  later.days[2]!.agent={original:[],hour:11,startTime:'11:00'};
  const revised=dayTimeline({trip:later,catalog:places},2,'en',records);
  assert.ok(!revised.visited.some(s=>s.id==='food-chengdu'));
  assert.ok(revised.visited.some(s=>s.id==='wuhou'));
  const monday=build([['chengdu','chongqing'],7,{start:'2027-04-09'}]);
  assert.equal(new Date(monday.days[3]!.date).getUTCDay(),1);
  assert.ok(!dayTimeline({trip:monday,catalog:places},3,'en',records).visited.some(s=>s.id==='sc3'));
});

test('Guilin sails to the new base, keeps explicit hotels and leaves legacy bookings alone',async()=>{
  const trip=build(cases[5]!);
  const views=trip.days.map((_,i)=>dayTimeline({trip,catalog:places},i));
  assert.deepEqual(hotelStays(trip).map(s=>[s.area,s.nights]),[['Guilin centre',1],['Yangshuo',2]]);
  assert.deepEqual(trip.days.slice(0,3).map(d=>d.stops[0]),['elephant-hill','li-river','yulong-river']);
  const cruise=views[1]!.items;
  assert.ok(cruise.findIndex(r=>r.id==='bags')<cruise.findIndex(r=>r.id==='visit:li-river'));
  assert.ok(cruise.findIndex(r=>r.id==='visit:li-river')<cruise.findIndex(r=>r.id==='checkin'));
  assert.ok(cruise.some(r=>r.id==='hotel'&&r.mode==='check'&&!r.cost));
  assert.equal(views[2]!.items.find(r=>r.id==='lunch')!.start,views[2]!.items.find(r=>r.id==='visit:yulong-river')!.end);
  for(const hotel of cities.guilin.hotels){
    const fixed={...trip,stays:{guilin:hotel.example}};
    assert.ok(isTrip(fixed));
    assert.equal(hotelStays(fixed).length,1);
    for(const i of fixed.days.keys()){
      const {day}=dayTimeline({trip:fixed,catalog:places},i);
      assert.equal(day.area,hotel.area);
      assert.equal(day.hotel,hotel.example);
      assert.equal(day.change,undefined);
    }
  }
  const saved={...trip,firstVisit:undefined};
  const before=JSON.stringify(saved);
  assert.equal(hotelStays(saved).length,1);
  assert.equal(dayTimeline({trip:saved,catalog:places},2).day.change,undefined);
  assert.equal(JSON.stringify(saved),before);
});

test('all existing WGS84 points remain plausible and unsurveyed outings stay unplotted',async()=>{
  const guide=await guides();
  assert.deepEqual(Object.keys(points).sort(),[...cityIds].sort());
  const distinct=new Set<string>();
  const excursions:Record<string,number>={
    'chimelong-ocean-kingdom':120, // A separate stay in Zhuhai, listed under Guangzhou.
    'dali-old-town':140,erhai:140,'yumen-pass':80,'jd-wuyuan':100,'gy-huangguoshu':130,
    'gy-xijiang':155,'yj-changbai':145,'xn-lake':125,'ls-yamdrok':80,'kg-karakul':150,
  };
  for(const city of cityIds){
    const p=points[city];
    function near(point:Point,limit:number,label:string){
      assert.ok(point.length===2&&point[0]>72&&point[0]<136&&point[1]>17&&point[1]<54,label);
      assert.ok(distance(p.center,point)<limit,city+' / '+label);
    }
    near(p.center,1,city);near(p.dining,65,'dining');
    for(const hotel of cities[city].hotels)near(p.hotels[hotel.area]!,city==='yanji'?135:65,hotel.area);
    for(const [code,point] of Object.entries(p.airports))near(point,110,code);
    for(const item of nightGuide[city]){
      near(item.wgs84,70,item.name[0]);
      for(const pair of [item.name,item.area,item.idea]){
        assert.ok(pair[0].trim()&&/[\u3400-\u9fff]/.test(pair[1]));
      }
    }
    for(const w of stops[city]){
      near(w.wgs84 as unknown as Point,70,w.name[0]!);
      if('idea' in w&&w.idea)assert.ok(w.idea[0]!.trim().length>15&&/[\u3400-\u9fff]/.test(w.idea[1]!));
    }
    assert.ok(nightGuide[city].length>=3&&nightGuide[city].length<=6);
    for(const sight of places.filter(s=>s.city===city)){
      const point=p.sights[sight.id]!;
      if(sight.outing){
        assert.deepEqual(point,attractionPoints[sight.id],sight.id);
        const reviewed=guide[sight.id]??(await loadSightGuides(city))[sight.id];
        assert.ok(reviewed,sight.id);
        assert.deepEqual(reviewed.wgs84,guide[sight.id]?attractionPoints[sight.id]:undefined,sight.id);
        if(!point)continue;
      }
      near(point,excursions[sight.id]??70,sight.id);
      if(guide[sight.id])assert.deepEqual(point,guide[sight.id].wgs84);
      assert.ok(!distinct.has(point.join()),sight.id);
      distinct.add(point.join());
    }
    const menu=cities[city].dishes!;
    assert.deepEqual(Object.keys(dishKinds[city]).sort(),menu.map(v=>v.chinese).sort());
    for(const kind of Object.values(dishKinds[city]))assert.ok(['breakfast','main','light','snack','dessert'].includes(kind));
  }
  assert.equal(distinct.size,272);
  assert.equal(distinct.size+places.filter(p=>p.outing&&!attractionPoints[p.id]).length,places.length);
});

test('taxi allowances follow road distance, public alternatives lead and unknown endpoints have no quote',()=>{
  const hill=points.guilin.sights['elephant-hill']!,base=points.guilin.hotels.Yangshuo!;
  const leg=ride({name:'Yangshuo',point:base},{name:'Elephant Trunk Hill',point:hill},true);
  assert.equal(leg.mode,'taxi');assert.ok(leg.km!>55);assert.equal(leg.minutes,100);
  assert.deepEqual(taxiCost(61),[160,300]);
  assert.deepEqual(taxiCost(1),[10,15]);
  const c=points.chengdu.sights;
  const next=ride({name:'Wuhou',point:c.wuhou},{name:'Jinli',point:c.jinli},false);
  assert.equal(next.mode,'walk');assert.ok(next.minutes<=10);
  assert.equal(terminal('beijing',undefined,true).point,undefined);
  assert.ok(terminal('beijing','PEK',true).point);
  const trip=build(cases[1]!);
  trip.preferences.arrivalPoint='Private pickup';
  const inbound=dayTimeline({trip,catalog:places},0).items.find(r=>r.id==='hotel')!;
  assert.equal(inbound.cost,undefined);assert.match(inbound.context,/Check the route in your map app/);
  const wall=dayTimeline({trip,catalog:places},trip.days.findIndex(d=>d.stops.includes('great-wall')));
  const bus=wall.items.find(r=>r.id==='move:great-wall')!;
  assert.equal(bus.mode,'bus');assert.ok(bus.details.some(l=>l.label==='Taxi alternative'));
  assert.equal(wall.items.filter(r=>r.stop?.id==='great-wall').length,1);
  assert.ok(wall.items.find(r=>r.id==='visit:great-wall')!.end<=990);
});

test('short walks stay on foot with a five-year-old and a short taxi explains its purpose',()=>{
  const src={trip:build(cases[5]!),catalog:places};
  // Isolate the same short walk from a fixed Yangshuo hotel. In a new
  // itinerary the second day now starts in Guilin and follows the river.
  src.trip.stays={guilin:'Yangshuo'};
  src.trip.days[1]!.stops=['west-street'];
  src.trip.days[1]!.editedStops=true;
  const run=()=>dayTimeline(src,1).items.find(row=>row.id==='move:west-street')!;
  const walk=run();
  assert.equal(walk.mode,'walk');assert.ok(walk.km!*1.35<=1.2);
  assert.deepEqual(walk.cost,[0,0]);assert.equal(walk.walk,walk.km!*1.25);
  src.trip.preferences.childAges=[2];
  const toddler=run();
  assert.equal(toddler.mode,'taxi');
  assert.ok(toddler.details.some(l=>l.value.includes('under three')));
  src.trip.preferences.childAges=[5];src.trip.preferences.mobility='limited';
  const accessible=run();
  assert.equal(accessible.mode,'taxi');
  assert.ok(accessible.details.some(l=>l.value.includes('limited mobility')));
});

test('a direct ride fits Jingshan at 15:30 and 15:45 and identifies a conflict at 15:15',async()=>{
  const trip=build(cases[1]!),catalog=places,records=await guides();
  delete trip.fillGaps;
  const index=trip.days.findIndex(d=>d.stops.includes('palace'));
  // The saved browser fixture hasn't booked the wall on a different day.
  for(const d of trip.days)d.stops=d.stops.filter(id=>id!=='great-wall');
  trip.days[index]!.stops=['palace','jingshan'];
  for(const at of [945,930,915]){
    trip.days[index]!.timing={'visit:jingshan':{at}};
    const src={trip,catalog},before=JSON.stringify(trip),view=dayTimeline(src,index,'en',records);
    assert.deepEqual(view.conflicts,[]);
    const replacement=proposeEdit(src,view,{kind:'replace',id:'palace',with:'great-wall'},'en',records)!;
    assert.equal(JSON.stringify(trip),before);
    const revised=dayTimeline(replacement.candidate,index,'en',records);
    const times=(id:string)=>revised.items.filter(r=>r.id===id).map(r=>[r.start,r.end])[0];
    assert.deepEqual(times('move:great-wall'),[480,585]);assert.deepEqual(times('visit:great-wall'),[585,750]);
    assert.deepEqual(times('lunch'),[750,800]);assert.deepEqual(times('rest'),[800,820]);
    assert.deepEqual(times('move:jingshan'),[820,925]);
    for(const r of revised.items.filter(r=>r.id==='move:great-wall'||r.id==='move:jingshan'))assert.equal(r.mode,'taxi');
    if(at>=930){
      assert.equal(replacement.message,undefined);assert.deepEqual(times('visit:jingshan'),[at,at+70]);
    }else{
      assert.match(replacement.message!,/15:25/);assert.ok(replacement.fix);
      assert.deepEqual(dayTimeline(replacement.fix,index,'en',records).conflicts,[]);
    }
  }
});

test('ticket review dates use the app date style across a year boundary',async()=>{
  const trip=buildTrip({...defaultPreferences(7,['beijing']),start:'2027-01-12',pace:'Balanced'});
  const records=await guides(),src={trip,catalog:places};
  const i=trip.days.findIndex(d=>d.stops.includes('great-wall'));
  assert.equal(dayTimeline(src,i,'en',records).book[0]!.value,'Check tickets from Thu, Dec 31');
  assert.equal(dayTimeline(src,i,'zh',records).book[0]!.value,'2026年12月31日起查票');
});

test('21 sample routes and 40 generated trips keep every day usable across all 41 cities',async()=>{
  const catalog=places,records=await guides();
  const trips=cases.map(build);
  assert.equal(templates.length,21);assert.equal(trips.length,40);
  assert.deepEqual(new Set(trips.flatMap(t=>t.preferences.cities)),new Set(cityIds));
  assert.deepEqual(new Set(trips.map(t=>t.preferences.pace)),new Set(paces));
  let longest=0,blocks=0,days=0,additions=0,large=0,lintong=0;
  // The two island/mountain routes, a Miao village excursion and the
  // hill town at dusk each have a dedicated excursion day.
  const excursions=new Set(['wulingyuan','gulangyu','gy-xijiang','tp-jiufen']);
  const repeated=new Set<CityId>(),localMeals=new Set<CityId>();
  for(const trip of [...templates.map(t=>buildTrip({...templatePreferences(t),start:'2030-05-05'})),...trips]){
    const before=JSON.stringify(trip),visited=new Set<string>(),menus=new Map<string,number>();
    let stay=0,previousRain:string|undefined;
    const rainHistory=new Map<string,number>(),lastEaten=new Map<string,number>();
    for(const [i,d] of trip.days.entries()){
      const view=dayTimeline({trip,catalog},i,'en',records),ctx=d.city+' '+d.date;
      const zh=dayTimeline({trip,catalog},i,'zh',records);
      const dayDishes=new Set<string>();
      const {items,day,rainStop}=view;
      days++;
      assert.deepEqual(zh.items.map(r=>[r.id,r.start,r.end]),items.map(r=>[r.id,r.start,r.end]),ctx);
      assert.deepEqual(view.conflicts.map(c=>c.message),[],ctx);
      for(const id of d.stops)assert.ok(view.visited.some(s=>s.id===id),ctx+' missing '+id);
      assert.ok(day.rain&&!day.rain.includes('Skip the walk'),ctx);
      assert.ok(rainStop,ctx);
      assert.ok(rainStop.indoor||rainStop.show||rainStop.place&&indoors(rainStop.place),ctx);
      assert.ok(!rainStop.closed&&(!rainStop.place||openOn(rainStop.place,d.date)),ctx);
      assert.ok(!items.some(r=>r.stop?.id===rainStop.id||r.kind==='evening'&&r.to===rainStop.id),ctx);
      if(rainStop.show)assert.match(day.rain,/check performance times/);
      else if(!rainStop.place?.hours)assert.match(day.rain,/check opening times/);
      const indoorsToday=rainOptions(day,view.visited,rainHistory,previousRain)
        .filter(s=>!items.some(r=>r.kind==='evening'&&r.to===s.id));
      if(indoorsToday.length){
        assert.equal(rainStop.id,indoorsToday[0]!.id,ctx);
        if(indoorsToday.length>1)assert.notEqual(rainStop.id,previousRain,ctx);
        if(indoorsToday.some(s=>!rainHistory.has(s.id)))assert.ok(!rainHistory.has(rainStop.id),ctx);
      }
      previousRain=rainStop.id;
      rainHistory.set(rainStop.id,(rainHistory.get(rainStop.id)??0)+1);
      const dayCost=items.reduce(([a,b],r)=>[a+(r.cost?.[0]??0),b+(r.cost?.[1]??0)] as [number,number],[0,0] as [number,number]);
      assert.deepEqual(view.cost,dayCost);
      const walking=Math.round(items.reduce((total,r)=>total+(r.mode==='walk'?1.25*r.km!:r.walk??0),0)*10)/10;
      assert.equal(view.walking,walking,ctx);
      assert.equal(totals(view,'en'),'Est. '+walking+' km on foot · '+money('CNY',dayCost)+' per person');
      assert.equal(totals(zh,'zh'),'预计步行 '+walking+' 公里 · '+money('CNY',dayCost)+' / 人');
      if(d.rail)stay++;
      for(const s of view.visited){
        const parts=items.filter(r=>r.stop?.id===s.id);
        const minutes=parts.reduce((n,r)=>n+r.end-r.start,0);
        if(s.place)assert.ok(minutes<=s.place.minutes,ctx+' '+s.id+' exceeds the catalogue');
        assert.ok(minutes<=300||excursions.has(s.id),ctx+' '+s.id+' exceeds five hours');
        if(parts.length>1){
          assert.equal(parts.length,2);
          assert.ok(parts[1]!.continuation&&items.some(r=>r.id==='lunch'&&
            r.start>=parts[0]!.end&&r.end<=parts[1]!.start));
        }
        if(s.id==='army'){
          lintong++;
          assert.equal(parts.length,1);
          assert.ok(minutes>=180&&minutes<=240);
          const palace=items.find(r=>r.id==='visit:huaqing')!;
          assert.ok(palace&&palace.start>=parts[0]!.end&&palace.end-palace.start===160,ctx);
          assert.ok(items.some(r=>r.id==='lunch'&&r.start>=parts[0]!.end&&r.end<=palace.start));
        }
        if(s.activity==='museum')assert.ok(s.access&&!possibleClosure(s.id,d.date));
        if(s.activity)assert.ok(!s.show&&!s.night?.includes('shopping')&&!/mall|department store/i.test(s.en),s.en);
      }
      for(const [j,r] of items.entries()){
        assert.ok(r.end>r.start&&(!j||r.start>=items[j-1]!.end&&r.start-items[j-1]!.end<45),ctx+' '+r.id);
        if(r.kind==='move'||r.kind==='return'){
          if(r.mode==='check'){
            assert.equal(r.cost,undefined);assert.match(r.context,/Check the route in your map app/);
          }else assert.ok(r.km!==undefined&&r.km>=0);
          if(r.mode==='taxi'){
            const road=r.km!*1.35,extra=Math.max(0,road-3);
            const previous=items.slice(0,j).reverse().find(m=>m.stop||m.mode)?.stop;
            const mountain=[previous?.id,r.id.slice(5)].some(id=>
              ['dt-hanging','xn-lake','ls-yamdrok','kg-karakul','yc-rock'].includes(id??''));
            const time=60*(Math.min(road,40)/(road>15?45:20)+Math.max(0,road-40)/(mountain?55:70));
            assert.ok(road>1.2,ctx+' short taxi '+r.title);
            assert.deepEqual(r.cost,[5*Math.round((10+1.9*extra)/5),5*Math.round((14+3.6*extra)/5)]);
            assert.equal(r.end-r.start,5*Math.ceil((time+(day.slow?10:5))/5),ctx+' '+r.id);
          }
        }
        if(r.kind==='free'){
          if(r.end-r.start>=145)large++;
          blocks++;longest=Math.max(longest,r.end-r.start);
          assert.ok(r.ideas&&r.ideas.length>=2&&r.ideas.length<=3,ctx+' '+r.id);
          for(const o of r.ideas){
            assert.equal(o.returnMinutes,r.onward?0:o.minutes,ctx);
            assert.ok(o.minutes<=30&&o.duration+o.minutes+o.returnMinutes<=r.end-r.start&&!o.stop.closed);
            additions++;
            assert.ok(o.stop.id&&o.stop.point&&o.stop.pin);
            assert.ok(!o.stop.indoor&&o.stop.en!=='Quanyechang',ctx+' shopping suggestion');
            assert.ok(!view.visited.some(s=>s.id===o.stop.id),ctx+' already planned '+o.stop.id);
            const added=editDay({trip,catalog},view,{kind:'outing',id:o.key})!;
            const revised=dayTimeline(added,i,'en',records);
            assert.ok(revised.items.some(m=>m.outing===o.key&&m.start>=r.start&&m.end<=r.end),ctx+' '+o.key);
            assert.equal(revised.visited.length,view.visited.length+1);
            // After an onward stop, travel to the evening, home or bags can
            // change. Every other appointment, including dinner, stays put.
            const stable=(m:typeof r)=>!m.fixed&&!(r.onward&&m.start>=r.end&&
              ['night','evening','return','after-night','bags-return','move:'+day.nightSight?.id,'visit:'+day.nightSight?.id].includes(m.id));
            assert.deepEqual(revised.items.filter(stable).map(m=>[m.id,m.start,m.end]),
              items.filter(stable).map(m=>[m.id,m.start,m.end]),ctx);
            assert.deepEqual(revised.conflicts,[],ctx);
            const n=revised.items.findIndex(m=>m.outing===o.key);
            if(r.onward){
              assert.ok(!revised.items.some(m=>m.id==='resume-route:'+o.stop.id));
              const meal=revised.items.slice(n+1).find(m=>m.kind==='dinner'||m.kind==='lunch');
              assert.equal(meal?.context,o.stop.area,ctx);
              if(day.nightSight){
                const id=day.nightSight.id;
                const leg=revised.items.find(m=>m.id==='move:'+id)!;
                const visit=revised.items.find(m=>m.id==='visit:'+id)!;
                assert.equal(leg.end-leg.start,ride(o.stop,day.nightSight,day,day.nightSight.mode).minutes);
                assert.equal(visit.start,Math.max(19*60,leg.end),ctx);
                assert.equal(visit.end-visit.start,items.find(m=>m.id===visit.id)!.visitMinutes);
              }
            }else assert.equal(revised.items[n+1]?.id,'resume-route:'+o.stop.id);
          }
        }
        if(r.kind==='visit'||r.kind==='evening'&&r.stop){
          const stop=r.stop!;
          assert.ok(!stop.closed&&r.start>=(stop.open??0)&&r.end<=(stop.close??1440),ctx+' '+r.title);
          assert.ok(r.context.endsWith(min(r.end-r.start,false)),ctx+' '+r.title);
          assert.ok(zh.items[j]!.context.endsWith(min(r.end-r.start,true)),ctx);
          if(stop.id==='drum-tower')assert.doesNotMatch(zh.items[j]!.details.find(l=>l.label==='门票')!.value,/西安/);
          if(r.outing&&stop.id==='tang-city')assert.ok(r.start>=1020);
          if(r.continuation)continue;
          if(r.visitMinutes&&r.visitMinutes!==r.end-r.start){
            const second=items.find(m=>m.id==='resume:'+stop.id)!;
            assert.equal(r.visitMinutes,r.end-r.start+second.end-second.start);
            assert.ok(r.details.some(l=>l.label==='Total visit time'&&l.value===min(r.visitMinutes!,false)));
          }
          if(stop.suggested||r.outing){
            for(const [version,label] of [[r,/^(Visit|Why stop here)$/],[zh.items[j]!,/^看点$/]] as const)
              assert.ok(version.details.some(line=>label.test(line.label)&&line.value.trim().length>5),ctx+' bare '+r.title);
          }
          if(r.outing?.startsWith('extra:home:')){
            const back=items[j+1]!;
            assert.equal(back.kind,'return');
            assert.equal(back.start,r.end);
            assert.equal(back.to,day.area);
            assert.ok(items[j-1]!.end-items[j-1]!.start<=20);
          }
          if(stop.id==='food-tianjin')assert.ok(r.start<660,'Xibei Corner is a breakfast stop');
          if(r.outing?.startsWith('extra:dinner:')){
            assert.ok(!items.some(m=>m.id==='resume-route:'+stop.id),ctx);
            const after=items.slice(j+1);
            const next=after.find(m=>m.kind==='visit'||m.kind==='dinner');
            if(next?.kind==='dinner'){
              assert.equal(next.context,stop.area,ctx);
              const free=after.find(m=>m.id==='free:dinner');
              if(free)assert.equal(free.anchor?.id,stop.id,ctx);
            }
            const move=after.find(m=>m.mode);
            assert.ok(move?.details.some(l=>l.value.startsWith(stop.name+' to ')),ctx);
          }
          assert.ok(!visited.has(stop.id),ctx+' repeats '+stop.id);visited.add(stop.id);
          const move=items.find(m=>m.id==='move:'+stop.id)!;
          assert.ok(move&&move.end<=r.start);
          if(r.outing)assert.ok(move.end-move.start<=30&&trip.preferences.pace!=='Relaxed');
          if(stop.minutes>=300&&move.end-move.start>60){
            assert.ok(move.start<=480,ctx+' '+r.title);
            if(stop.close!==undefined)assert.ok(r.end<=stop.close-60);
            assert.ok(!items.some(m=>m.continuation&&m.stop?.id===stop.id));
          }
        }
        if(r.kind==='evening'&&!r.stop){
          if(!r.to){
            assert.equal(r.title,'Rest at the hotel');
            if(day.pace!=='Relaxed'&&items.some(m=>m.kind==='free'&&m.end-m.start>=90)){
              const hotel={name:day.area,point:day.point};
              const dinner=items.findIndex(m=>m.kind==='dinner');
              const prior=items.slice(0,dinner).reverse().find(m=>m.kind==='visit'||m.kind==='return');
              const origin=prior?.stop??hotel;
              const options=day.walks!.filter(s=>s.night&&!s.indoor&&!s.show&&!visited.has(s.id)&&s.id!==rainStop.id);
              for(const s of options){
                const out=ride(origin,s,day).minutes,back=ride(s,hotel,day).minutes;
                const drive=items.slice(0,dinner).filter(m=>m.mode==='taxi').reduce((n,m)=>n+m.end-m.start,0);
                const driving=(ride(origin,s,day).mode==='taxi'?out:0)+(ride(s,hotel,day).mode==='taxi'?back:0);
                const direct=ride(origin,hotel,day);
                const detour=drive+driving>120&&driving>(direct.mode==='taxi'?direct.minutes:0);
                assert.ok(detour||out>45||back>45||items[dinner]!.end+out+back+r.end-r.start>=1350,ctx+' missed '+s.en);
              }
            }
          }
          else{
            if(r.to.startsWith('dusk:')){
              const sight=r.to.slice(5);
              assert.ok(['gy-xijiang','tp-jiufen'].includes(sight)&&visited.has(sight),ctx);
              assert.equal(items[j-1]!.kind,'dinner',ctx);
              assert.equal(items[j+1]!.kind,'return',ctx);
              assert.ok(r.start>=1080&&r.details.some(l=>l.value.includes('last')),ctx);
            }else assert.ok(nightGuide[d.city].some(n=>n.name[0]===r.title));
            assert.ok(!visited.has(r.to));visited.add(r.to);
          }
        }
        if(['breakfast','lunch','dinner'].includes(r.kind)||r.kind==='journey'&&r.waiter){
          assert.ok(r.dishes?.length);
          if(r.kind==='breakfast')assert.ok(r.dishes.every(d=>d.kind==='breakfast'));
          else assert.ok(r.dishes.some(d=>d.kind==='main'),ctx);
        }
        for(const food of r.dishes??[]){
          if(food.kind==='dessert'||food.kind==='snack')assert.equal(r.kind,'rest');
          assert.ok(!dayDishes.has(food.chinese),ctx+' '+food.chinese);dayDishes.add(food.chinese);
          const leaving=d.rail&&(r.kind==='breakfast'||r.kind==='journey');
          const id=(leaving?stay-1:stay)+'/'+food.chinese;
          assert.ok((lastEaten.get(food.chinese)??-2)<i-1,ctx+' consecutive '+food.chinese);
          lastEaten.set(food.chinese,i);
          const city=leaving?d.rail!.from:d.city;
          if(food.common){
            assert.ok(r.details.some(l=>l.label.includes(food.chinese)&&l.value.includes('Common everywhere')),ctx);
            assert.ok(zh.items[j]!.details.some(l=>l.label.includes(food.chinese)&&l.value.includes('各地常见')),ctx);
          }else if(r.kind!=='breakfast'){
            const packed=r.kind==='journey'&&({beijing:'烧饼夹牛肉',xian:'锅盔',shanghai:'葱油饼'} as Record<string,string>)[city]===food.chinese;
            const regional=localMenu(city).some(d=>d.chinese===food.chinese);
            assert.ok(packed||regional||cities[city].dishes!.some(v=>v.chinese===food.chinese),ctx+' wrong region '+food.chinese);
            if(r.kind==='lunch'||r.kind==='dinner')localMeals.add(city);
          }
          menus.set(id,(menus.get(id)??0)+1);
          if(menus.get(id)!>2)repeated.add(city);
        }
      }
      assert.ok(items.filter(r=>r.id==='pickup').length<=1);
      const pickup=items.findIndex(r=>r.id==='pickup');
      if(pickup!==-1){
        const returns=items.slice(0,pickup).filter(r=>r.kind==='return');
        assert.ok(returns.length<=1,ctx+' unnecessary hotel stop');
        if(returns.length)assert.ok(!items.slice(items.indexOf(returns[0]!)+1,pickup).some(r=>r.kind==='move'),ctx);
        assert.equal(items[pickup]!.end,items[pickup+1]!.start);
      }
      for(const b of view.book)assert.doesNotMatch(b.value,/\d{4}-\d{2}-\d{2}| · review/);
      for(const r of items){
        const visit=r.details.find(l=>l.label==='Visit');
        if(visit)assert.ok(!r.details.some(l=>l.label==='Route'&&l.value===visit.value));
      }
    }
    assert.equal(JSON.stringify(trip),before);
  }
  assert.deepEqual(localMeals,new Set(cityIds));
  assert.deepEqual([...repeated],[]);
  console.log(additions+' choices checked. More than twice per stay in '+repeated.size+' of 41 cities: '+[...repeated].sort().join(', '));
  assert.equal(lintong,8);
  assert.ok(large<=15&&longest<=225,'long rests grew beyond the reviewed itineraries');
  console.log(lintong+' Lintong days. '+large+' remaining blocks of 145 minutes or more.');
  console.log(days+' days, '+blocks+' free blocks. Longest free block '+longest+' minutes. All have two or three ideas.');
});

test('a relaxed family departure shows one optional stop before picking up bags in Futian',async()=>{
  const records=await guides();
  const trip=buildTrip({...defaultPreferences(3,['guangzhou','shenzhen'],start),pace:'Relaxed',people:3,childAges:[4]});
  const src={trip,catalog:places},original=JSON.stringify(trip);
  for(const lang of ['en','zh'] as const){
    const view=dayTimeline(src,2,lang,records);
    const gap=view.items.find(r=>r.id==='free:pickup')!;
    assert.deepEqual([gap.start,gap.end],[755,855]);
    assert.ok(gap.context.endsWith(lang==='zh'?'可选 · 莲花山公园':'Optional · Lianhuashan Park'));
    assert.ok(!view.items.some(r=>r.outing));
    const stop=gap.ideas!.find(o=>o.stop.id==='lianhuashan')!;
    assert.deepEqual([stop.minutes,stop.duration,stop.returnMinutes],[20,60,20]);
    const edit={kind:'outing' as const,id:stop.key};
    const chosen=proposeEdit(src,view,edit,lang,records)!;
    assert.ok(!chosen.message);
    const after=dayTimeline(chosen.candidate,2,lang,records);
    assert.equal(after.items.find(r=>r.outing===stop.key)?.title,stop.stop.name);
    assert.equal(after.items.find(r=>r.id==='pickup')?.start,855);
    assert.equal(after.items.at(-1)!.end,view.items.at(-1)!.end);
    assert.deepEqual(after.conflicts,[]);
    const removed=editDay(chosen.candidate,after,{...edit,remove:true})!;
    assert.ok(!dayTimeline(removed,2,lang,records).items.some(r=>r.context.includes(stop.stop.name)));
    const excluded=buildTrip({...trip.preferences,excluded:['lianhuashan']});
    assert.ok(!dayTimeline({trip:excluded,catalog:places},2,lang,records).items.some(r=>r.context.includes(stop.stop.name)));
  }
  assert.equal(JSON.stringify(trip),original);
});

test('late checkouts across all cities keep lunch, luggage and departure when an easy idea is accepted',async()=>{
  const records=await guides();
  for(const [pace,ages,expected] of [['Relaxed',[4],32],['Relaxed',[],8],['Balanced',[4],6]] as const){
    let count=0;
    for(const city of cityIds){
      const trip=buildTrip({...defaultPreferences(3,[city],start),people:3,pace,childAges:[...ages]});
      const src={trip,catalog:places},original=JSON.stringify(trip);
      const view=dayTimeline(src,2,'en',records);
      const rows=view.items.filter(r=>r.context.includes(' · Optional · '));
      if(view.items.some(r=>r.kind==='visit')){
        assert.equal(rows.length,0,city);
        continue;
      }
      count++;
      assert.equal(rows.length,1,city);
      const gap=rows[0]!,idea=gap.ideas!.find(o=>gap.context.endsWith(' · '+o.stop.name))!;
      assert.ok(gap.anchor?.hotel&&idea&&!idea.stop.closed&&!idea.stop.reserve&&!idea.stop.place?.reservation,city);
      assert.ok(idea.minutes<=20&&idea.minutes+idea.duration+idea.returnMinutes<=gap.end-gap.start,city);
      const zh=dayTimeline(src,2,'zh',records).items.find(r=>r.id===gap.id)!;
      assert.ok(zh.context.endsWith(' · 可选 · '+idea.stop.zh),city+' '+zh.context);
      const added=proposeEdit(src,view,{kind:'outing',id:idea.key},'en',records)!;
      assert.ok(!added.message,city);
      const result=dayTimeline(added.candidate,2,'en',records);
      assert.ok(result.items.some(r=>r.outing===idea.key),city);
      assert.deepEqual(result.conflicts,[],city);
      const fixed=(items:typeof view.items)=>items.filter(r=>['lunch','pickup','out'].includes(r.id)).map(r=>[r.id,r.start,r.end]);
      assert.deepEqual(fixed(result.items),fixed(view.items),city);
      assert.equal(result.items.at(-1)!.end,view.items.at(-1)!.end,city);
      assert.equal(JSON.stringify(trip),original);
    }
    assert.equal(count,expected);
  }
});

test('saved plans and relaxed days offer optional outings without moving the departure or changing a stored day',async()=>{
  const records=await guides();
  for(const saved of [false,true]){
    const trip=build(cases[5]!);
    trip.preferences.departureTime='20:30';
    if(saved)delete trip.fillGaps;
    else trip.preferences.pace='Relaxed';
    const src={trip,catalog:places},i=3,snapshot=JSON.stringify(trip);
    const view=dayTimeline(src,i,'en',records);
    assert.ok(!view.items.some(r=>r.outing));
    const gap=view.items.find(r=>r.kind==='free'&&r.ideas?.length)!;
    const choice=gap.ideas![0]!;
    const edit={kind:'outing' as const,id:choice.key};
    const proposed=proposeEdit(src,view,edit,'en',records)!;
    assert.ok(!proposed.message&&'trip' in proposed.candidate&&isTrip(proposed.candidate.trip));
    const reload=JSON.parse(JSON.stringify(proposed.candidate.trip));
    const added=dayTimeline({trip:reload,catalog:places},i,'en',records);
    assert.ok(added.items.some(r=>r.outing===choice.key));
    assert.equal(added.items.at(-1)!.end,view.items.at(-1)!.end);
    const removed=editDay(proposed.candidate,added,{...edit,remove:true})!;
    assert.ok(!dayTimeline(removed,i,'en',records).items.some(r=>r.outing));
    assert.equal(JSON.stringify(trip),snapshot);
  }
  const trip=build(cases[5]!);
  const last=dayTimeline({trip,catalog:places},3,'en',records);
  assert.ok(last.items.some(r=>r.outing));
  const lunch=last.items.find(r=>r.kind==='lunch')!;
  assert.ok(lunch.start>=660&&lunch.end<=last.items.find(r=>r.id==='pickup')!.start);
  assert.ok(!last.items.some(r=>r.kind==='free'&&r.end-r.start>=90));
  assert.equal(last.items.find(r=>r.id==='pickup')!.end,last.items.find(r=>r.id==='out')!.start);
  assert.match(last.items.find(r=>r.id==='bags')!.details.at(-1)!.value,/storage/);
  assert.equal(last.items.find(r=>r.id==='bags')!.title,'Leave bags at the hotel');
  assert.equal(dayTimeline({trip,catalog:places},3,'zh',records).items.find(r=>r.id==='bags')!.title,'寄存行李');
  trip.preferences.foodNeeds=['allergies'];
  const protectedMeal=mealDetails(dayTimeline({trip,catalog:places},1).day,'breakfast','Yangshuo','en');
  assert.deepEqual(protectedMeal.dishes,[]);assert.match(protectedMeal.waiter,/过敏/);
});
