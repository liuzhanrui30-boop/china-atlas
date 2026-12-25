import assert from 'node:assert/strict';
import { test } from 'node:test';
import { places } from '../src/catalog';
import { normalize, searchAtlas, suggestedTools } from '../src/discovery';
import { matchCities } from '../src/cityGroups';
import { matchesRegion } from '../src/regionPlan';
import { buildTrip, defaultPreferences } from '../src/planner';

test('offline search matches Chinese addresses, pinyin, English and updated content', () => {
  assert.equal(normalize('Xi’an'), normalize('XI-AN'));
  assert.equal(normalize('Ürümqi'), 'urumqi');
  assert.ok(searchAtlas('故宫', places).places.some(place => place.id === 'palace'));
  assert.ok(searchAtlas('beijing kaoya', places).food.some(item => item.dish.chinese === '北京烤鸭'));
  assert.ok(searchAtlas('taxi', places).phrases.some(item => item.card[1].includes('出租车')));
  assert.equal(searchAtlas('  ', places).places.length, 0);
  assert.equal(searchAtlas('new gate', [{ ...places[0]!, address: 'New Gate' }]).places.length, 1);
});

test('search forgives one missing, wrong or swapped letter in a long word and ignores travel to', () => {
  for (const query of ['bejing','beijin','beiXing','Beijign',' TRAVEL   TO Beijíng ','travel to bejing']) {
    const results = searchAtlas(query,places);
    assert.equal(results.city?.id,'beijing',query);
    assert.ok(results.places.some(p=>p.id==='palace'));
    assert.ok(results.places.every(p=>p.city==='beijing'));
  }
  assert.equal(searchAtlas('shangai',places).city?.id,'shanghai');
  for (const query of ['terracota','Travel to Terracota Army','Terracotat','terracotxa','terracota army in xian']) {
    assert.equal(searchAtlas(query,places).places[0]?.id,'army',query);
  }
  assert.equal(searchAtlas('travel to 上海',places).city?.id,'shanghai');
  assert.equal(searchAtlas('travel to',places).places.length,0);
  assert.equal(searchAtlas('xain',places).city,undefined);
  assert.equal(searchAtlas('bejinx',places).city,undefined);
  assert.equal(suggestedTools('tranlsate')[0]?.topic,'translate');
  assert.deepEqual(matchCities('Travel to shangai',['xian','shanghai']),['shanghai']);
  assert.ok(matchesRegion('bj','travel to bejing'));
  assert.ok(matchesRegion('sn','terraCota Army'));
});

test('literal names win over partial and approximate hits, even when a city has a similar spelling', () => {
  const catalog=['Candle','Sandles','Sandle'].map((name,i)=>({...places[0]!,id:'fixture'+i,name,address:'',zone:''}));
  assert.deepEqual(searchAtlas('Sandle',catalog).places.map(p=>p.name),['Sandle','Sandles','Candle']);
  const exact=searchAtlas('bejing',[{...places[0]!,name:'Bejing'}]);
  assert.equal(exact.city,undefined);
  assert.equal(exact.places[0]?.name,'Bejing');
});

test('every priority sight fits exactly once in a week in its city', () => {
  for (const place of places) {
    const pref=defaultPreferences(7,[place.city]);
    const affected=place.id==='ly-museum'||place.id==='qd-beer';
    if(affected){
      const january=buildTrip({...pref,start:'2027-01-01'},places,place.id);
      assert.ok(january.days.every(d=>!d.stops.includes(place.id)));
    }
    const trip = buildTrip({ ...pref, start: affected?'2026-09-04':'2027-01-01' }, places, place.id);
    const visits = trip.days.filter(day => day.stops.includes(place.id));
    assert.equal(visits.length, 1, place.name);
    assert.notEqual(new Date(visits[0]!.date).getUTCDay(), place.closure);
  }
});

test('priority cannot override a closure or a removed city', () => {
  for (const city of ['beijing', 'shanghai'] as const) {
    const trip = buildTrip({ ...defaultPreferences(1, [city]), start: '2026-12-14' }, places, 'palace');
    assert.ok(!trip.days[0]!.stops.includes('palace'));
  }
});
