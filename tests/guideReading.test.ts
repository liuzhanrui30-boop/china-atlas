import {attractionPoints} from './attractionPoints';
import {displayedMinutes} from './display-duration';
import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';
import {z} from 'zod';
import {cities, cityIds, places} from '../src/catalog';
import {toChinese} from '../src/language';
import {cityForDay,dayModel,type Stop} from '../src/dayModel';
import {visitDetails} from '../src/dayDetails';
import {buildTrip,defaultPreferences} from '../src/planner';
import {hasReading, holidays, loadCityReading, monthOrder, topicKeys, topics} from '../src/cityReading';
import {defaultRegionPlan, regionalDays, regionalGuide, regionalIds, type RegionId} from '../src/regionPlan';
import {guideCity, loadSightGuides} from '../src/sightGuides';

const finalCities = ['urumqi','chengde','datong','pingyao','hohhot','jingdezhen','guiyang','shenyang','yanji','yinchuan','xining','lhasa','kashgar','taipei'] as const;
const scope = ['beijing','xian','shanghai','chengdu','chongqing','guilin','zhangjiajie','hangzhou','suzhou','guangzhou','hongkong','lijiang',
  'shenzhen','nanjing','xiamen','harbin','dunhuang','tianjin','qingdao','luoyang','wuhan','huangshan','changsha','kunming','dali','sanya','macao',
  ...finalCities] as const;
const banned = /hidden gem|must[- ]see|vibrant|nestled|bustling|immerse yourself|whether you are|打卡|宝藏|不容错过|烟火气|[!！]/iu;
const text = (max:number) => z.string().min(2).max(max).refine(s => s === s.trim() && !banned.test(s) && !/[\r\n]/.test(s));
const pair = (en:number,zh:number) => z.tuple([
  text(en).refine(s => /[a-z]/i.test(s)), text(zh).refine(s => /\p{Script=Han}/u.test(s)),
]);
const note = pair(230,110);
const short = pair(100,52);
const named = z.strictObject({name:short,note});
const citySchema = z.strictObject({
  intro:pair(610,240), suits:note, stay:note, areas:z.array(named).min(4).max(6),
  months:z.array(z.strictObject({
    low:z.int().min(-40).max(40), high:z.int().min(-30).max(50), note:pair(175,85),
  }).refine(m => m.low < m.high)).length(12),
  meals:z.array(note).length(4), transport:pair(340,160), trips:z.array(named).length(2),
  customs:pair(320,140), mistakes:z.array(note).length(3),
});
const sightSchema = z.strictObject({
  id:z.string().regex(/^[a-z0-9-]+$/),
  wgs84:z.tuple([z.number().min(73).max(136),z.number().min(18).max(54)]).optional(),
  why:note, entry:note, photo:note, avoid:note, children:note, access:note,
  steps:z.array(z.strictObject({name:short, minutes:z.int().positive()})).min(3).max(6),
  passport:z.boolean().optional(), ahead:z.int().positive().optional(),
  again:z.array(z.strictObject({focus:z.int().nonnegative(),why:note,avoid:note})).optional(),
});
const read = (folder:string, id:string):unknown => JSON.parse(readFileSync('src/'+folder+'/'+id+'.json','utf8'));
const wordCounter = new Intl.Segmenter('zh-CN',{granularity:'word'});

test('every published guide has distinct bilingual copy, a full city year and walks matching the catalogue', async () => {
  for (const folder of ['cityGuides','sightGuides']) {
    assert.deepEqual(readdirSync('src/'+folder).filter(f=>f.endsWith('.json')).sort(),scope.map(id=>id+'.json').sort());
  }
  const seen = new Map<string,string>();
  function unique(id:string, ...pairs:readonly [string,string][]) {
    for (const text of pairs.flat().flatMap(value=>value.split(/[.。?？]/).filter(Boolean))) {
      const key = text.toLowerCase().replace(/[\s\p{P}]/gu,'');
      assert.ok(!seen.has(key), id+' repeats '+seen.get(key)+' — '+text);
      seen.set(key,id);
    }
  }
  for (const id of scope) {
    const city = citySchema.parse(read('cityGuides',id));
    assert.deepEqual(await loadCityReading(id),city);
    const counts = [city.intro[0].split(/\s+/).length,[...wordCounter.segment(city.intro[1])].filter(w=>w.isWordLike).length];
    for (const n of counts) assert.ok(n >= 60 && n <= 90, id+' introduction '+counts);
    for (const field of [city.areas,city.trips]) {
      for (const lang of [0,1]) assert.equal(new Set(field.map(a=>a.name[lang])).size,field.length,id);
    }
    unique(id,city.intro,city.suits,city.stay,city.transport,city.customs,...city.meals,...city.mistakes,
      ...[...city.areas,...city.trips,...city.months].map(row=>row.note));
    const rows = sightSchema.array().parse(read('sightGuides',id));
    const loaded = await loadSightGuides(id);
    const local = places.filter(p=>p.city===id);
    const extras = id==='beijing'?['bj3']:id==='xian'?['sn2']:[];
    assert.deepEqual(rows.map(r=>r.id).sort(),[...local.map(p=>p.id),...extras].sort());
    assert.equal(Object.keys(loaded).length,rows.length);
    for (const r of rows) {
      assert.deepEqual(loaded[r.id],r);
      unique(r.id,r.why,r.entry,r.photo,r.avoid,r.children,r.access);
      for (const alt of r.again??[]) {
        unique(r.id,alt.why,alt.avoid);
        assert.ok(r.steps[alt.focus],r.id);
      }
      for (const lang of [0,1]) assert.equal(new Set(r.steps.map(s=>s.name[lang])).size,r.steps.length,r.id);
      const minutes = r.steps.reduce((sum,s)=>sum+s.minutes,0);
      assert.equal(minutes,local.find(p=>p.id===r.id)?.minutes ?? (r.id==='bj3'?140:390),r.id);
    }
  }
});

test('all 41 catalogue cities publish guides and unknown keys never borrow one',async()=>{
  assert.equal(scope.length,41);
  assert.deepEqual([...scope].sort(),[...cityIds].sort());
  for (const id of cityIds) assert.equal(hasReading(id),true,id);
  assert.equal(hasReading(undefined),false);
  assert.deepEqual(await loadSightGuides(),{});
  for (const id of ['missing','constructor','__proto__']) {
    assert.equal(hasReading(id as never),false);
    assert.equal(await loadCityReading(id as never),undefined);
    assert.deepEqual(await loadSightGuides(id as never),{});
  }
});

test('the R5d closure review lists catalogue IDs and Chinese names under the right city',()=>{
  const review=readFileSync('docs/content-to-check.md','utf8').split('## R5d · indoor venue closure review')[1];
  assert.ok(review);
  const table=review.split(/\r?\n\r?\n/).find(block=>block.startsWith('| City · 城市 |'));
  assert.ok(table);
  const rows=table.trimEnd().split(/\r?\n/).slice(2);
  assert.equal(rows.length,finalCities.length);
  const seen=new Set<string>();
  for (const id of finalCities) {
    const city=cities[id];
    const row=rows.find(line=>line.startsWith('| '+city.name+' '+city.chinese+' |'));
    assert.ok(row,id);
    const columns=row.split('|').slice(2,-1);
    assert.equal(columns.length,2,id);
    for (const column of columns) {
      if (column.trim()==='—') continue;
      for (const entry of column.trim().split('、')) {
        const match=/^`([a-z0-9-]+)` (.+)$/.exec(entry);
        assert.ok(match,entry);
        const place=places.find(p=>p.city===id&&p.id===match[1]);
        assert.ok(place,entry);
        assert.equal(match[2],toChinese(place.name),entry);
        assert.ok(!seen.has(place.id),entry);
        seen.add(place.id);
      }
    }
  }
  for (const place of places) {
    if (finalCities.some(id=>id===place.city) && /博物馆|博物院|非遗馆/.test(toChinese(place.name))) {
      assert.ok(seen.has(place.id),place.id);
    }
  }
});

test('border and permit advice directs travellers to check the current route in both languages',async()=>{
  for (const id of ['urumqi','kashgar','lhasa','xining','yanji','taipei','shenyang'] as const) {
    const guide=(await loadCityReading(id))!;
    const notes=[guide.transport,...guide.mistakes,...guide.trips.map(trip=>trip.note)];
    assert.ok(notes.some(([en,zh])=>/current/i.test(en)&&/entry|permit|access/i.test(en)
      && /最新/.test(zh)&&/入境|通行|许可/.test(zh)),id);
  }
});

test('Taipei guides keep Beitou usable on Mondays and in rain, with indoor tower views and paid museum entry',async()=>{
  const city=(await loadCityReading('taipei'))!;
  const guides=await loadSightGuides('taipei');
  const beitou=guides['tp-beitou']!;
  const outing=city.trips.find(t=>t.name[0]==='Beitou')!.note;
  const walk=beitou.steps.map(s=>s.name);
  const tower=guides['tp-101']!;
  const palace=guides['tp-palace']!;
  assert.doesNotMatch(JSON.stringify([city,beitou]),/swimwear|outdoor (public )?bath|public (outdoor )?bath|泳衣|露天池|公共浴/i);
  assert.doesNotMatch(JSON.stringify(tower),/outdoor deck|\b91\b|户外观景|露天观景/i);
  assert.doesNotMatch(JSON.stringify(palace),/free (?:or timed )?(?:slot|admission|entry)|免费/i);
  for (const i of [0,1] as const) {
    const route=walk.map(name=>name[i]).join(' / ');
    assert.match(route,i?/北投公园.*温泉博物馆外观.*地热谷.*周一.*汤屋/:/Beitou Park.*Hot Spring Museum.*outside.*Thermal Valley.*Monday.*private bath/i);
    assert.match(beitou.avoid[i],i?/地热谷.*周一.*休园/:/Thermal Valley.*closed.*Monday/i);
    assert.match(outing[i],i?/地热谷.*周一.*雨.*天色.*汤屋/:/Thermal Valley.*Monday.*rain.*dark.*private bath/i);
    assert.match(tower.steps.map(s=>s.name[i]).join(' '),i?/88层.*89层.*室内/:/indoor.*88.*89/i);
    assert.match(palace.entry[i],i?/购票|买票|收费/:/charges admission|paid admission/i);
  }
});

test('museum and pavilion walks use the current Hohhot address, Monday exception and seasonal guidance',async()=>{
  const museum=(await loadSightGuides('hohhot'))['hh-museum']!;
  assert.match(museum.entry[0],/76 Xinhua East Street.*Saihan.*Hohhot East/i);
  assert.match(museum.entry[1],/呼和浩特东站.*赛罕区新华东街76号/);
  assert.doesNotMatch(JSON.stringify(museum),/27 Xinhua|新华东街27号|old and new museum|新老馆址/i);
  const pavilion=(await loadSightGuides('guiyang'))['gy-jiaxiu']!;
  assert.match(pavilion.avoid[0],/Monday.*except.*public holidays.*river.*bridge/i);
  assert.match(pavilion.avoid[1],/周一.*节假日除外.*沿河.*桥/);
  const tibet=(await loadSightGuides('lhasa'))['ls-museum']!;
  assert.match(tibet.avoid[0],/shorter winter hours/i);
  assert.match(tibet.avoid[1],/冬季.*时间短/);
  assert.doesNotMatch(JSON.stringify(tibet),/\d{1,2}[:：]\d{2}|\d+\s*(?:点|时|[ap]\.?m\.?)/i);
});

test('regional partner walks resolve to their city guide, including the new cities',async()=>{
  const regions:RegionId[] = ['bj','sn','sh','sc','cq','gx','hn','zj','js','gd','hk','yn'];
  for (const [index,region] of regions.entries()) {
    const id = guideCity(region);
    assert.equal(id,scope[index]);
    const guides = await loadSightGuides(id);
    const partners = regionalGuide(region).stops.filter(s=>s.partner?.city===id);
    assert.ok(partners.length,region);
    for (const stop of partners) assert.ok(guides[stop.partner!.id]?.children,stop.key);
  }
});

function checkDestination(stop:Stop){
  if(stop.id==='nm3'||stop.id==='hh-museum'){
    assert.deepEqual(stop.point,[111.75807222222222,40.84008055555555],stop.id);
    assert.equal(stop.pin,'内蒙古自治区呼和浩特市赛罕区新华东街76号 内蒙古博物院(新馆)');
  }else if(stop.place?.outing){
    assert.deepEqual(stop.point,attractionPoints[stop.id],stop.id);
    assert.equal(stop.pin,stop.place.address);
  }else assert.ok(stop.point,stop.id);
}

test('a regional day loads the city of its stops, including provinces with two guide cities',async()=>{
  for (const id of regionalIds) {
    const base=guideCity(id);
    assert.ok(regionalGuide(id).stops.some(s=>s.partner?.city===base),id);
    const plan=defaultRegionPlan(id,'2030-01-09',[0,1,2,3]);
    const {stops}=regionalGuide(id);
    for (const [i,day] of regionalDays(plan).entries()) {
      const city=cityForDay({plan},i);
      const guides=await loadSightGuides(city);
      for (const pick of day.picks) {
        const {key,partner}=stops[pick]!;
        const stop=dayModel({plan},i,'en',guides).stops.find(s=>s.id===key);
        assert.ok(stop,key);
        checkDestination(stop);
        if (!partner) {
          // Regional-only walks keep their own copy, including the original Xi’an and Beijing extras.
          assert.ok(stop.note,key);
          assert.equal(stop.guide,guides[key==='sn3'?'small-pagoda':key],key);
          continue;
        }
        assert.equal(city,partner.city,partner.id);
        assert.equal(stop.place?.id,partner.id);
        assert.ok(stop.guide?.children,partner.id);
        assert.equal(stop.guide,guides[partner.id],key);
      }
    }
  }
});

test('sheets include both languages and start with an upcoming visit or the present China month',()=>{
  assert.equal(topicKeys.length,6);
  for (const key of topicKeys) short.parse(topics[key][0]);
  note.parse(holidays);
  for (const term of ['Spring Festival','Labour Day','1–5 May','National Day','1–7 October']) assert.ok(holidays[0].includes(term));
  for (const term of ['春节','劳动节','5月1日至5日','国庆节','10月1日至7日']) assert.ok(holidays[1].includes(term));
  assert.deepEqual(monthOrder('2030-06-01','2030-12-03'),[11,0,1,2,3,4,5,6,7,8,9,10]);
  assert.equal(monthOrder('2030-06-01','2029-01-03')[0],5);
  assert.equal(monthOrder('2030-06-01')[0],5);
});

test('each city walk reaches a saved day and keeps its walking order at an edited duration',async()=>{
  for (const id of scope) {
    const guides = await loadSightGuides(id);
    const trip = buildTrip({...defaultPreferences(3,[id]), start:'2030-05-07'});
    for (const place of places.filter(p=>p.city===id)) {
      trip.days[1]!.stops = [place.id];
      const before = JSON.stringify(trip);
      for (const lang of ['en','zh'] as const) {
        const i = lang==='zh'?1:0;
        const day = dayModel({trip,catalog:places},1,lang,guides);
        const stop = day.stops.find(s=>s.id===place.id)!;
        checkDestination(stop);
        assert.ok(stop.guide,place.id);
        assert.equal(stop.guide, guides[place.id]);
        const minutes = Math.floor(place.minutes/2);
        let details = visitDetails(stop,lang,minutes);
        if (place.id==='gy-jiaxiu') {
          // A first visit is the bridge view at night. The interior walk is for a saved daytime visit.
          assert.equal(day.nightSight,stop);
          assert.ok(details.some(row=>(i?/桥边.*外观/:/lit pavilion from the bridge/).test(row.value)));
          assert.ok(!details.some(row=>row.label===(i?'游览顺序':'Walking order')));
          const saved=dayModel({trip:{...trip,firstVisit:false},catalog:places},1,lang,guides);
          const pavilion=saved.stops.find(s=>s.id===place.id)!;
          assert.equal(pavilion.guide,stop.guide);
          details=visitDetails(pavilion,lang,minutes);
        }
        const walk = details.find(row=>row.label===(i?'游览顺序':'Walking order'))!.value.split('\n');
        const guide = stop.guide;
        assert.equal(walk.length,guide.steps.length);
        assert.equal(walk.reduce((sum,line,n)=>{
          assert.ok(line.includes(guide.steps[n]!.name[i]),line);
          return sum + displayedMinutes(line.split(' · ').at(-1)!,lang);
        },0),minutes);
        for (const field of [guide.why,guide.entry,guide.photo,guide.avoid]) {
          assert.ok(details.some(d=>d.value===field[i]),field[i]);
        }
      }
      assert.equal(JSON.stringify(trip),before);
    }
  }
});
