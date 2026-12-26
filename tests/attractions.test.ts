import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places,type Place} from '../src/catalog';
import {searchAtlas} from '../src/discovery';
import {publicPlaces} from '../src/publicPlaces';
import {protectedCityDay} from '../src/rainPlans';
import {signatureAdvice} from '../src/signatureAdvice';
import {sightsInText,sightAliases} from '../src/sightNames';
import {toChinese} from '../src/language';
import {guideHours,visitStatus} from '../src/visitFit';
import {loadSightGuides} from '../src/sightGuides';
import {addStopToDay,buildTrip,defaultPreferences,openOn,resolvePins,tripTasks} from '../src/planner';
import {makePlan,tripSpec} from '../src/agent';
import {dayTimeline} from '../src/dayTimeline';
import {totals,printSection} from '../src/dayPrint';
import {calendarFile} from '../src/tripFiles';
import {taskHeading} from '../src/preparation';
import {estimateTrip,visitBand} from '../src/estimate';
import {hotelKey,hotelStays,staysAt} from '../src/overnights';
import {attractionPoints} from './attractionPoints';
import {areaPoint,outingPins} from '../src/outingMap';
import {projectRegion} from '../src/regionMapLayout';
import {pairing} from '../src/services';
import {needsOwnDay,sideTrip,travelLabel} from '../src/outingPlan';
import {isTrip} from '../src/tripsStore';
import {noticesFor} from '../src/notices';
import {incomingLink} from '../src/guideLinks';
import {config} from '../src/hosting';

// Match guideStart and submit the examples before departure. A saved-trip
// round trip must still exercise real future-date validation next year.
const start='2027-01-13';
const beforeTrip=Date.parse('2026-12-25T12:00:00+08:00');
const ids=[
  'shanghai-disneyland','universal-beijing','hong-kong-disneyland','ocean-park','chimelong-safari',
  'chimelong-paradise','chimelong-ocean-kingdom','tiananmen-square','ming-tombs','badaling',
  'jiuzhaigou','huanglong','dujiangyan','mount-qingcheng','mount-emei','zhangye-danxia',
  'wuzhen','zhouzhuang','zhujiajiao',
];
const catalogue=places.filter(p=>p.outing);
const lookup=(id:string)=>catalogue.find(p=>p.id===id)!;
const plan=(p:Place,n=5)=>buildTrip(defaultPreferences(n,[p.city],start),places,p.id);
test('each requested outing has a dated bilingual record, steps, official sources and a searchable name',async()=>{
  assert.deepEqual(catalogue.map(p=>p.id).sort(),[...ids].sort());
  assert.deepEqual([...publicPlaces].sort(),[...ids].sort());
  for(const p of catalogue){
    for(const name of [p.name,toChinese(p.name)])assert.deepEqual(sightsInText(name,places),[p.id],name);
    assert.equal(p.verified,'2026-12-25');
    assert.match(p.address!,/\p{Script=Han}/u);
    for(const text of [p.name,p.zone,p.ticketCny,p.hours,p.note,p.bestTime,p.insiderTip,p.bookingTip,p.reservation??p.bookingTip]){
      assert.ok(text,p.id);
      assert.match(toChinese(text),/\p{Script=Han}/u,p.id+' '+text);
    }
    assert.equal(searchAtlas(p.name,places).places[0]?.id,p.id);
    assert.equal(searchAtlas(toChinese(p.name),places).places[0]?.id,p.id);
    assert.ok(sightAliases(p.id).includes(toChinese(p.name)),p.id);
    const g=(await loadSightGuides(p.city))[p.id]!;
    // Only Beijing, Xi’an and Shanghai repeat dayPoints in the guide file.
    assert.deepEqual(g.wgs84,['beijing','shanghai'].includes(p.city)?attractionPoints[p.id]:undefined,p.id);
    assert.ok(g.steps.length>=3);
    assert.equal(g.steps.reduce((n,s)=>n+s.minutes,0),p.minutes);
    for(const pair of [g.why,g.entry,g.avoid,g.photo,g.children,g.access,...g.steps.map(s=>s.name)]){
      assert.match(pair[0],/[a-z]/i);
      assert.match(pair[1],/\p{Script=Han}/u);
    }
    const urls=[p.url,...(p.outing!.links??[]).map(l=>l.url)];
    assert.equal(new Set(urls).size,urls.length);
    for(const url of urls){
      const u=new URL(url);
      assert.equal(u.username+u.password+u.hash,'');
      assert.equal(u.protocol,['www.wuzhen.com.cn','www.songpan.gov.cn'].includes(u.hostname)?'http:':'https:');
    }
    for(const base of [config.web,config.oldWeb])for(const suffix of ['/','/zh/']){
      assert.deepEqual(incomingLink(base+'/guides/place/'+p.id+suffix)?.route,{name:'place',id:p.id});
    }
  }
  assert.equal(incomingLink(config.web+'/guides/place/not-in-catalogue/'),undefined);
  for(const [query,id] of [['travel to shangai disneyland','shanghai-disneyland'],['jiuzhaigu','jiuzhaigou'],
    ['wuzhn','wuzhen'],['badalnig','badaling'],['tiananmen','tiananmen-square'],['珠海长隆','chimelong-ocean-kingdom'],
    ['青城山','mount-qingcheng'],['ocean park','ocean-park'],['八达岭','badaling'],['黄龙','huanglong']] as const)
    assert.equal(searchAtlas(query,places).places[0]?.id,id,query);
});

test('the review tracks every missing entrance and keeps pending credits outside the published gallery',()=>{
  const review=readFileSync('docs/attractions-review.md','utf8');
  const credits=JSON.parse(readFileSync('docs/pending-attraction-credits.json','utf8'));
  const published=readFileSync('src/guidePhotos.json','utf8')+readFileSync('src/sightPhotos.ts','utf8');
  for(const p of catalogue){
    const row=review.split('\n').find(line=>line.startsWith('| `'+p.id+'`'));
    assert.ok(row?.includes(p.url),p.id);
    for(const link of p.outing!.links??[])assert.ok(row?.includes(link.url),p.id);
  }
  assert.deepEqual(credits.map((r:{id:string})=>r.id),
    ['jiuzhaigou','huanglong','badaling','tiananmen-square','dujiangyan','tiger-leaping-gorge']);
  for(const r of credits){
    assert.equal(r.license,'Unsplash');
    assert.equal(r.terms,'https://unsplash.com/license');
    assert.equal(new URL(r.original).hostname,'unsplash.com');
    assert.ok(r.author&&r.captionEn&&r.captionZh);
    assert.ok(!published.includes(r.original)&&!published.includes(r.photoId));
  }
});

test('stand-alone visits have a complete day, with distinct area and surveyed door pins and no extra city sights',async()=>{
  for(const p of catalogue){
    const trip=plan(p),i=trip.days.findIndex(d=>d.stops.includes(p.id));
    const standalone=p.id!=='tiananmen-square';
    assert.equal(needsOwnDay(p),standalone,p.id);
    assert.ok(i>=0,p.id);
    if(standalone){
      assert.ok(i>0,p.id);
      assert.deepEqual(trip.days[i]!.stops,[p.id]);
      assert.deepEqual(pairing(p,places),[]);
    }
    assert.ok(isTrip(JSON.parse(JSON.stringify(trip))));
    const guides=await loadSightGuides(p.city);
    for(const lang of ['en','zh'] as const){
      const view=dayTimeline({trip,catalog:places},i,lang,guides);
      assert.deepEqual(view.conflicts,[],p.id);
      if(standalone){
        assert.deepEqual(view.items.filter(r=>r.stop).map(r=>r.id),['visit:'+p.id],p.id);
        assert.deepEqual(view.items.filter(r=>['breakfast','move','lunch','return','dinner','evening'].includes(r.kind)&&!['night','after-night'].includes(r.id)).map(r=>r.kind),
          p.id==='shanghai-disneyland'||p.id==='hong-kong-disneyland'?
            ['breakfast','move','lunch','dinner','evening','return']:['breakfast','move','lunch','return','dinner','evening']);
      }
      const visit=view.items.find(r=>r.id==='visit:'+p.id)!;
      assert.deepEqual(visit.stop?.point,attractionPoints[p.id],p.id);
      const pins=outingPins([p],lang==='zh'),point=attractionPoints[p.id];
      if(point){
        const {x,y}=projectRegion({lon:point[0],lat:point[1]});
        const name=p.id==='ming-tombs'?(lang==='zh'?'明十三陵神路':'Sacred Way · Ming Tombs'):visit.title;
        assert.deepEqual(pins,[{id:'visit-'+p.id,name,rank:1,point:[x,y]}]);
        assert.notDeepEqual(visit.stop?.point,view.day.point);
      }else if(areaPoint(p.id)){
        const {longitude:lon,latitude:lat}=areaPoint(p.id)!;
        const {x,y}=projectRegion({lon,lat});
        assert.deepEqual(pins,[{id:'visit-'+p.id,rank:1,point:[x,y],name:visit.title+(lang==='zh'?' · 大致区域':' · approximate area'),approximate:true}]);
      }else assert.deepEqual(pins,[],p.id);
      assert.equal(visit.km,undefined);
      assert.equal(visit.mode,undefined);
      assert.equal(visit.pin,p.address);
      assert.equal(visit.title,lang==='zh'?toChinese(p.name):p.name);
      assert.equal(visit.end-visit.start+view.items.filter(r=>r.id==='resume:'+p.id).reduce((n,r)=>n+r.end-r.start,0),p.minutes);
      assert.ok(visit.details.some(l=>l.value.includes(guides[p.id]!.why[lang==='zh'?1:0])));
    }
    const alternative=buildTrip(trip.preferences,places,p.id,[],[],(a,date)=>a!==p&&openOn(a,date));
    assert.ok(!alternative.days.some(d=>d.stops.includes(p.id)),p.id);
    assert.ok(!buildTrip(trip.preferences).days.flatMap(d=>d.stops).some(id=>ids.includes(id)));
  }
});

test('the square shares a central Beijing day under normal timing and booking rules',async t=>{
  t.mock.timers.enable({apis:['Date'],now:beforeTrip});
  const square=lookup('tiananmen-square'),museum=places.find(p=>p.id==='palace')!;
  const guides=await loadSightGuides('beijing');
  assert.ok(pairing(square,places).includes(museum));
  assert.ok(pairing(museum,places).includes(square));
  const pins=[museum.id,square.id];
  const base=defaultPreferences(1,['beijing'],start);
  for(const pace of ['Balanced','Relaxed','Full'] as const){
    const pref={...base,pace};
    const trip=buildTrip(pref,places,pins);
    assert.deepEqual(resolvePins(pref,pins,places).missing,[]);
    assert.deepEqual(trip.days[0]!.stops.slice(0,2),pins);
    assert.deepEqual(makePlan(tripSpec(trip)).days[0]!.stops,trip.days[0]!.stops);
    assert.equal(tripTasks(trip,places).find(t=>t.id==='book-'+square.id)?.target,'2027-01-06');
    const snapshot=JSON.stringify(trip);
    for(const lang of ['en','zh'] as const){
      const zh=lang==='zh';
      for(const records of [{},guides]){
        const v=dayTimeline({trip,catalog:places},0,lang,records);
        assert.deepEqual(v.conflicts,[]);
        const row=(id:string)=>v.items.find(r=>r.id===id)!;
        const stop=row('visit:'+square.id),from=row('visit:palace'),leg=row('move:'+square.id);
        assert.equal(stop.end-stop.start,90);
        assert.equal(from.end-from.start,180);
        assert.ok(from.end<=leg.start&&leg.end<=stop.start&&stop.end<=22*60);
        assert.ok(leg.km!>1.24&&leg.km!<1.26);
        if(pace==='Balanced')assert.equal(leg.end-leg.start,15);
        assert.ok(v.walking>0);
        assert.match(totals(v,lang),zh?/预计步行/:/km on foot/);
        assert.match(JSON.stringify(v.book),zh?/1 至 7 天.*中午/:/1–7 days.*noon/);
        assert.match(JSON.stringify(v.book),/天安门广场预约参观服务平台/);
        assert.match(JSON.stringify(stop.details),/天安门广场预约参观服务平台/);
        assert.match(JSON.stringify(stop.details),zh?/免约广场/:/Recheck this exception/);
        assert.match(JSON.stringify(stop.details),zh?/实名预约/:/real-name/);
        assert.equal(stop.pin,'天安门广场');
      }
      const mapped=outingPins([museum,square],zh);
      assert.deepEqual(mapped.map(p=>p.name),zh?['故宫','天安门广场']:['Forbidden City','Tiananmen Square']);
      assert.deepEqual(mapped.map(p=>p.rank),[1,2]);
    }
    assert.equal(JSON.stringify(trip),snapshot);
  }
  const monday=buildTrip({...base,start:'2027-01-18'},places,pins);
  assert.ok(monday.days[0]!.stops.includes(square.id));
  assert.ok(!monday.days[0]!.stops.includes(museum.id));
  assert.ok(!buildTrip({...base,excluded:[square.id]},places,pins).days[0]!.stops.includes(square.id));
  const empty=buildTrip(base,places,[],[0]);
  const first=addStopToDay(empty,0,museum.id);
  assert.deepEqual(addStopToDay(first,0,square.id).days[0]!.stops,pins);
  const reverse=addStopToDay(empty,0,square.id);
  assert.deepEqual(addStopToDay(reverse,0,museum.id).days[0]!.stops,[...pins].reverse());
  assert.deepEqual(first.days[0]!.stops,[museum.id]);
  assert.equal(addStopToDay(first,0,'universal-beijing'),first);
  assert.equal(addStopToDay(first,0,'ming-tombs'),first);
  assert.deepEqual(outingPins([museum,lookup('badaling')],false).map(p=>p.approximate),[undefined,true]);
  assert.deepEqual(outingPins([museum,lookup('wuzhen')],false),[]);
});

test('separate stays protect both travel dates, luggage, hotel addresses and the original itinerary on reload',t=>{
  t.mock.timers.enable({apis:['Date'],now:beforeTrip});
  const away=catalogue.filter(p=>p.outing?.stay);
  assert.deepEqual(away.map(p=>p.id),['chimelong-ocean-kingdom','jiuzhaigou','huanglong','mount-emei','zhangye-danxia']);
  for(const p of away){
    const n=p.outing!.stay==='emei'?3:p.outing!.stay==='zhuhai'?4:5;
    const short=plan(p,n-1);
    assert.deepEqual(resolvePins(short.preferences,[p.id],places),{missing:[p.id],suggestion:n},p.id);
    for(let days=n;days<=5;days++)assert.deepEqual(resolvePins(plan(p,days).preferences,[p.id],places),{missing:[]},p.id);
    const trip=plan(p);
    assert.deepEqual(trip.days.slice(1,4).map(d=>d.stops),[[],[p.id],[]]);
    assert.deepEqual([1,2,3].map(i=>sideTrip(trip.days,i)?.stage),['out','visit','back']);
    assert.deepEqual(hotelStays(trip).map(s=>s.nights),[1,2,1]);
    assert.equal(hotelStays(trip)[1]!.area,p.zone);
    assert.equal(hotelKey(trip,1),hotelKey(trip,2));
    assert.notEqual(hotelKey(trip,1),hotelKey(trip,0));
    const saved={...trip,stays:{[p.city]:'First hotel',[hotelKey(trip,1)]:'Separate stay'}};
    assert.deepEqual([0,1,2,3].map(i=>staysAt(saved,i)),['First hotel','Separate stay','Separate stay','First hotel']);
    assert.ok(isTrip(JSON.parse(JSON.stringify(saved))));
    const budget=estimateTrip(trip,places);
    assert.ok(budget.preliminary&&budget.unpriced.some(s=>s.includes(p.zone)),p.id);
    const target=p.id==='jiuzhaigou'?'Jiuzhaigou':p.id==='huanglong'?'Huanglong':p.zone;
    assert.ok(calendarFile(trip,places,'en').includes('SUMMARY:Day 2 · Travel to '+target+'\r\n'));
    const tasks=tripTasks(trip,places).filter(t=>t.id.startsWith('hotel-'));
    assert.equal(new Set(tasks.map(t=>t.id)).size,3);
    assert.equal(taskHeading(trip,tasks[1]!,true,toChinese),'预订'+toChinese(p.zone)+'住宿');
    for(const i of [1,3]){
      assert.equal(protectedCityDay(trip,i),true);
      const view=dayTimeline({trip,catalog:places},i);
      assert.doesNotMatch(printSection(view,'en'),/00:00|24:00|km on foot/);
      assert.doesNotMatch(totals(view,'zh'),/公里/);
      const row=view.items.find(r=>r.kind==='luggage')!;
      assert.ok(view.items.every(r=>!r.untimed&&r.end>r.start));
      assert.ok(view.items.some(r=>r.mode==='train')&&view.items.some(r=>r.kind==='checkin'));
      assert.match(row.context,/bags/);
      assert.match(travelLabel(trip.days,i,true)!,/\p{Script=Han}/u);
      for(const other of places.filter(other=>other.city===p.city))assert.equal(addStopToDay(trip,i,other.id),trip);
    }
    const snapshot=JSON.stringify(trip);
    assert.deepEqual(makePlan(tripSpec(trip)).days.map(d=>d.stops),trip.days.map(d=>d.stops));
    assert.equal(JSON.stringify(trip),snapshot);
  }
});

test('choosing Badaling meets the Wall goal without adding Mutianyu unless both are requested',()=>{
  const trip=plan(lookup('badaling'),6);
  assert.ok(!trip.days.flatMap(d=>d.stops).includes('great-wall'));
  assert.ok(!signatureAdvice(trip).some(g=>g.place.id==='great-wall'));
  const ids=sightsInText('Badaling Great Wall and Mutianyu',places);
  assert.deepEqual(ids.sort(),['badaling','great-wall']);
  const both=buildTrip(trip.preferences,places,ids).days.flatMap(d=>d.stops);
  assert.ok(ids.every(id=>both.includes(id)));
});

test('paired areas share travel days only with each other and stay out of short or protected plans',t=>{
  t.mock.timers.enable({apis:['Date'],now:beforeTrip});
  const pins=['jiuzhaigou','huanglong'];
  const pref=defaultPreferences(6,['chengdu'],start),trip=buildTrip(pref,places,pins);
  assert.deepEqual(trip.days.slice(1,-1).map(d=>d.stops),[[],['jiuzhaigou'],['huanglong'],[]]);
  assert.deepEqual(hotelStays(trip).map(s=>s.nights),[1,3,1]);
  assert.deepEqual(makePlan(tripSpec(trip)).days.map(d=>d.stops),trip.days.map(d=>d.stops));
  const short=defaultPreferences(5,['chengdu'],start);
  assert.equal(resolvePins(short,pins,places).suggestion,6);
  assert.ok(!buildTrip(short,places,pins,[1]).days.some(d=>d.stops.some(k=>pins.includes(k))));
  const pair=buildTrip(pref,places,['mount-qingcheng','dujiangyan']);
  assert.ok(['mount-qingcheng','dujiangyan'].every(id=>pair.days.some(d=>d.stops.length===1&&d.stops[0]===id)));
  const explicit=tripSpec(plan(lookup('jiuzhaigou')),false);
  explicit.details=[{day:3,stops:['jiuzhaigou']}];
  assert.deepEqual(makePlan(explicit).days.slice(1,4).map(d=>d.stops),[[],['jiuzhaigou'],[]]);
  explicit.details[0]!.startTime='15:30';
  assert.throws(()=>makePlan(explicit),/does not fit/);
  const fixed=tripSpec(trip);
  fixed.details[1]!.stops=['panda-base'];
  assert.throws(()=>makePlan(fixed));
  const longer=buildTrip(defaultPreferences(8,['chengdu'],start),places,['jiuzhaigou','mount-emei']);
  assert.deepEqual(longer.days.slice(1,-1).map(d=>d.stops),[[],['jiuzhaigou'],[],[],['mount-emei'],[]]);
});

test('ticket windows, seasonal closures, dated evidence and unconfirmed prices stay distinct',()=>{
  const range=(id:string,date=start)=>guideHours(lookup(id),date);
  assert.equal(range('tiananmen-square')?.open,300);
  assert.equal(range('badaling','2027-04-01')?.open,390);
  assert.equal(range('badaling','2027-11-01')?.close,960);
  assert.equal(range('jiuzhaigou','2027-03-31')?.entry,840);
  assert.equal(range('jiuzhaigou','2027-04-01'),undefined);
  assert.equal(range('jiuzhaigou','2027-11-15'),undefined);
  assert.equal(range('jiuzhaigou','2027-11-16')?.close,1080);
  assert.equal(range('dujiangyan')?.close,1020);
  assert.equal(range('dujiangyan','2027-03-01')?.entry,1050);
  assert.equal(range('dujiangyan','2028-02-29'),undefined);
  assert.equal(range('chimelong-safari','2026-12-30')?.open,570);
  assert.equal(range('chimelong-ocean-kingdom','2026-12-26')?.open,600);
  assert.equal(range('chimelong-ocean-kingdom','2026-12-27'),undefined);
  assert.equal(range('zhouzhuang')?.close,1260);
  for(const p of catalogue.filter(p=>!['badaling','jiuzhaigou','dujiangyan','zhouzhuang','tiananmen-square'].includes(p.id))){
    assert.equal(range(p.id),undefined,p.id);
    assert.equal(visitStatus(p,start,Date.parse(start)),'unknown');
  }
  for(const id of ['shanghai-disneyland','universal-beijing','hong-kong-disneyland','ocean-park','ming-tombs','mount-emei','mount-qingcheng'])
    assert.equal(visitBand(lookup(id)),undefined,id);
  assert.deepEqual(visitBand(lookup('jiuzhaigou')),[160,280]);
  assert.deepEqual(visitBand(lookup('tiananmen-square')),[0,0]);
  assert.equal(noticesFor('jiuzhaigou','2027-03-31').length,1);
  assert.equal(noticesFor('jiuzhaigou','2027-04-01').length,0);
  assert.equal(noticesFor('mount-emei',start).length,1);
  for(const id of ['jiuzhaigou','mount-emei'])assert.ok(openOn(lookup(id),start));
  const square=lookup('tiananmen-square'),first=plan(square,1);
  assert.match(square.bookingTip!,/1–7 days ahead.*noon/);
  assert.equal(tripTasks(first,places).find(t=>t.id==='book-'+square.id)?.target,'2027-01-06');
  assert.ok(!buildTrip({...first.preferences,startTime:'12:00'},places,'badaling').days[0]!.stops.includes('badaling'));
  first.days[0]!.timing={'visit:tiananmen-square':{at:21*60}};
  assert.equal(dayTimeline({trip:first,catalog:places},0).conflicts[0]?.id,'visit:tiananmen-square');
});
