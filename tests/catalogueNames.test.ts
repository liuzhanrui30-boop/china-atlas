import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cities, cityIds, places} from '../src/catalog';
import {dayRail, railDetails} from '../src/dayRail';
import stations from '../src/dayStations.json';
import {dayTimeline} from '../src/dayTimeline';
import {diningGuide} from '../src/diningGuide';
import {findSections, guideIndex} from '../src/guideSearch';
import {hubs} from '../src/guideSections';
import {toChinese} from '../src/language';
import {train} from '../src/rail';
import {arrival, rideNote, routeHubs, transferList} from '../src/regionArrival';
import {defaultRegionPlan, regionalDays, regionalGuide, regionalIds} from '../src/regionPlan';
import {airportLabel, directory, findHubs, hubLabel} from '../src/transport';
import {ticketGates} from '../src/wayfinding';
import {dayCases} from './dayCases';

const region = /华北|华东|华南|华中|西北|西南|东北/;
const splitName = /\p{Script=Han}\s+\p{Script=Han}/u;

function checkLabel(label: string) {
  assert.doesNotMatch(label, splitName);
  // These two are a real neighbourhood and a compass description of Guilin.
  if (label !== '西北角' && label !== '桂林西北部') assert.doesNotMatch(label, region);
}

test('region labels are whole names, never fragments of an unfamiliar place', () => {
  for (const [key, name] of Object.entries({
    North: '华北', East: '华东', South: '华南', Northeast: '东北', Northwest: '西北', Southwest: '西南',
  })) {
    assert.equal(toChinese(key), name);
    for (const suffix of ['Station', 'Airport', 'Gate', 'District', 'Street'])
      assert.doesNotMatch(toChinese('Example ' + key + ' ' + suffix), region);
  }
  assert.equal(toChinese('Drum Tower East Street'), '鼓楼东街');
  assert.equal(toChinese('East and West Alleys'), '东西巷');
  assert.equal(toChinese('Harbin’s Central Street'), '哈尔滨中央大街');
  assert.equal(toChinese('All day'), '全天');
  assert.equal(toChinese('苏州市姑苏区东北街 拙政园'), '苏州市姑苏区东北街 拙政园');
});

test('all city facts use full hub names and lead to the right Chinese transit search result', () => {
  const index = guideIndex(places);
  const expected = {
    qingdao: '青岛北站', chengde: '承德南站', datong: '大同南站', hohhot: '呼和浩特东站',
    huangshan: '黄山北站', jingdezhen: '景德镇北站', changsha: '长沙南站', guiyang: '贵阳北站',
    shenyang: '沈阳北站', luoyang: '洛阳龙门站', shanghai: '上海虹桥站', beijing: '北京首都机场（PEK）',
    sanya: '三亚凤凰机场（SYX）', lhasa: '拉萨贡嘎机场（LXA）', kashgar: '喀什徕宁机场（KHG）',
    taipei: '台北桃园机场（TPE）', macao: '珠海拱北口岸或轮渡',
  };
  assert.equal(cityIds.length, 41);
  for (const id of cityIds) {
    const hub = toChinese(hubs[id]);
    checkLabel(hub);
    if (id in expected) assert.equal(hub, expected[id as keyof typeof expected], id);
    if (id !== 'macao' && !hub.includes('机场')) {
      assert.match(hub, /站$/);
      assert.ok(findHubs(hubs[id], 'rail').some(h => h.zh === hub), hub);
    }
    assert.ok(findSections(index, hub).some(({target}) =>
      'citySection' in target && target.citySection === 'Transit' && target.route.name === 'city' && target.route.key === id), hub);
    for (const value of [cities[id].airport, cities[id].transport, ...cities[id].hotels.map(h => h.area)])
      checkLabel(toChinese(value));
    for (const dish of cities[id].dishes ?? []) checkLabel(dish.chinese);
    checkLabel(diningGuide[id].zh);
  }
  for (const entry of index) {
    checkLabel(toChinese(entry.name));
    checkLabel(entry.chinese ?? toChinese(entry.title));
  }
  for (const place of places) {
    for (const name of [place.name, place.zone, place.hours]) if (name) checkLabel(toChinese(name));
  }
  for (const {list} of Object.values(ticketGates)) for (const gate of list) {
    checkLabel(gate.zh);
    // Map pins may intentionally separate the venue and street address.
    assert.doesNotMatch(gate.pin, region);
  }
});

test('all transport results keep the native name and airport transfers use local brackets', () => {
  for (const hub of directory) {
    assert.ok(findHubs(hub.zh, hub.kind).includes(hub), hub.zh);
    assert.equal(hubLabel(hub), hub.zh);
    checkLabel(hubLabel(hub));
    if (hub.kind === 'air' && hub.code) {
      assert.equal(airportLabel(hub, true), hub.zh + '（' + hub.code + '）');
      assert.equal(airportLabel(hub, false), hub.en + ' (' + hub.code + ')');
    }
  }
  assert.equal(toChinese('Shanghai Hongqiao Airport'), '上海虹桥机场');
});

function stationPair(pair: string) {
  const [en, zh] = pair.split(' · ');
  assert.ok(en && zh, pair);
  assert.match(zh, /\p{Script=Han}/u);
  checkLabel(zh);
  // Bare city names also occur outside the railway context.
  if (/ (North|South|East|West|Hongqiao|Chaoyang|Longmen|Gucheng|station)$/.test(en))
    assert.equal(toChinese(en), zh, pair);
}

test('all city pairs, day trips and regional transfers keep station names intact', () => {
  for (const station of Object.keys(stations)) checkLabel(station);
  for (const from of cityIds) for (const to of cityIds) if (from !== to) {
    const leg = train(from, to);
    stationPair(leg.leaving);
    stationPair(leg.arriving);
  }
  const stops = [...places.map(p => p.id), ...regionalIds.flatMap(id => regionalGuide(id).stops.map(s => s.key))];
  for (const key of stops) for (const back of [false, true]) {
    const leg = back ? dayRail(key, undefined, false) : dayRail(undefined, key, false);
    if (!leg) continue;
    stationPair(leg.from.join(' · '));
    stationPair(leg.to.join(' · '));
    assert.equal(railDetails(leg, true)[0]!.value, leg.from[1] + ' 至 ' + leg.to[1]);
  }
  function checkDay({day, items}: ReturnType<typeof dayTimeline>) {
    for (const stop of [day.leg?.leaving, day.leg?.arriving]) if (stop) stationPair(stop);
    for (const item of items) if (item.kind === 'station' || item.kind === 'journey' || item.mode === 'train') {
      checkLabel(item.title);
      checkLabel(item.context.replaceAll(' 至 ', '→'));
    }
  }
  for (const trip of dayCases()) for (const i of trip.days.keys())
    checkDay(dayTimeline({trip, catalog: places}, i, 'zh'));
  for (const id of regionalIds) {
    const {data} = regionalGuide(id);
    data.gateway.split(' / ').forEach(stationPair);
    data.bases.forEach((base, i) => {
      const a = arrival(id, i, 'zh');
      if (a.hub) stationPair(a.hub);
      [base.areaZh, a.name, a.ride, a.walk].forEach(checkLabel);
    });
    const plan = defaultRegionPlan(id, '2027-04-07');
    transferList(plan, 'zh').forEach(checkLabel);
    regionalDays(plan).forEach((day, i) => {
      routeHubs(plan, day).forEach(stationPair);
      checkLabel(rideNote(plan, 'zh', day));
      checkDay(dayTimeline({plan}, i, 'zh'));
    });
  }
});
