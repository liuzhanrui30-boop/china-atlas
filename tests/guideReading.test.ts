import assert from 'node:assert/strict';
import {readFileSync, readdirSync} from 'node:fs';
import {test} from 'node:test';
import {z} from 'zod';
import {cityIds, places} from '../src/catalog';
import {cityForDay,dayModel} from '../src/dayModel';
import {visitDetails} from '../src/dayDetails';
import {buildTrip,defaultPreferences} from '../src/planner';
import {hasReading, holidays, loadCityReading, monthOrder, topicKeys, topics} from '../src/cityReading';
import {defaultRegionPlan, regionalDays, regionalGuide, type RegionId} from '../src/regionPlan';
import {guideCity, loadSightGuides} from '../src/sightGuides';

const scope = ['beijing','xian','shanghai','chengdu','chongqing','guilin','zhangjiajie','hangzhou','suzhou','guangzhou','hongkong','lijiang',
  'shenzhen','nanjing','xiamen','harbin','dunhuang','tianjin','qingdao','luoyang','wuhan','huangshan','changsha','kunming','dali','sanya','macao'] as const;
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

test('catalogue cities outside this release keep their original pages and never borrow another guide',async()=>{
  for (const id of cityIds) {
    const included = scope.some(key=>key===id);
    assert.equal(hasReading(id),included);
    if (included) continue;
    assert.equal(await loadCityReading(id),undefined);
    assert.deepEqual(await loadSightGuides(id),{});
  }
  assert.equal(await loadCityReading('constructor' as never),undefined);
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

test('a regional day loads the city of its stops, including provinces with two guide cities',async()=>{
  for (const id of ['gd','hn','js','yn','fj','hl','gs','tj','sd','ha','hb','ah','hi','mo'] as const) {
    const plan=defaultRegionPlan(id,'2030-01-09',[0,1,2,3]);
    const {stops}=regionalGuide(id);
    for (const [i,day] of regionalDays(plan).entries()) {
      const city=cityForDay({plan},i);
      const guides=await loadSightGuides(city);
      for (const pick of day.picks) {
        const partner=stops[pick]!.partner;
        if (!partner || !hasReading(partner.city)) continue;
        assert.equal(city,partner.city,partner.id);
        const stop=dayModel({plan},i,'en',guides).stops.find(s=>s.place?.id===partner.id);
        assert.ok(stop?.guide?.children,partner.id);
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
        assert.ok(stop.point,place.id);
        assert.ok(stop.guide,place.id);
        assert.equal(stop.guide, guides[place.id]);
        const minutes = Math.floor(place.minutes/2);
        const details = visitDetails(stop,lang,minutes);
        const walk = details.find(row=>row.label===(i?'游览顺序':'Walking order'))!.value.split('\n');
        const guide = stop.guide;
        assert.equal(walk.length,guide.steps.length);
        assert.equal(walk.reduce((sum,line,n)=>{
          assert.ok(line.includes(guide.steps[n]!.name[i]),line);
          return sum + Number.parseInt(line.split(' · ').at(-1)!,10);
        },0),minutes);
        for (const field of [guide.why,guide.entry,guide.photo,guide.avoid]) {
          assert.ok(details.some(d=>d.value===field[i]),field[i]);
        }
      }
      assert.equal(JSON.stringify(trip),before);
    }
  }
});
