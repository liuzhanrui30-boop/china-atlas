import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cities, cityIds, places} from '../src/catalog';
import {findSections, guideIndex} from '../src/guideSearch';
import {citySections, neighbourhoods, placeSections, regionSections, sectionRows} from '../src/guideSections';
import {knowIndex} from '../src/knowHowIndex';
import {toChinese} from '../src/language';
import {buildTrip, defaultPreferences} from '../src/planner';
import {regionalDays, regionalGuide, recommendedPlan} from '../src/regionPlan';
import {regions} from '../src/regions';
import {stageTools, toolGroups, tools} from '../src/toolDirectory';
import {plannedVisit} from '../src/tripHub';
import {saveTrip} from '../src/tripsStore';
import {visitStatus} from '../src/visitFit';

const index = guideIndex(places);
const first = (query: string) => findSections(index, query)[0]?.target;
const palace = places.find(place => place.id === 'palace')!;

test('city, place and region rows have bilingual labels and matching search destinations', () => {
  for (const [title] of [...Object.values(citySections), ...Object.values(placeSections), ...Object.values(regionSections)]) {
    assert.match(toChinese(title), /[\u3400-\u9fff]/, title);
  }
  const targets = new Set(index.map(row => JSON.stringify(row.target)));
  const check = (target: object) => assert.ok(targets.has(JSON.stringify(target)), JSON.stringify(target));
  for (const key of cityIds) {
    const areas = neighbourhoods(places.filter(place => place.city === key));
    assert.equal(new Set(areas).size, areas.length);
    for (const row of sectionRows(citySections)) {
      if (row.key === 'Photos') check({route: {name: 'journals', city: cities[key].name}});
      else if (row.key !== 'Areas' || areas.length) check({route: {name: 'city', key}, citySection: row.key});
    }
    assert.match(toChinese(cities[key].subtitle), /[\u3400-\u9fff]/, key);
  }
  assert.deepEqual(neighbourhoods([]), []);
  for (const {id} of places) for (const {key} of sectionRows(placeSections)) {
    check({route: {name: 'place', id}, placeSection: key});
  }
  for (const {id, cities: names} of regions) {
    for (const name of names.filter(n => !cityIds.some(id => cities[id].name === n))) {
      for (const {key} of sectionRows(citySections)) {
        if (key !== 'Areas') check({route: {name: 'city', key: name}, citySection: key});
      }
    }
    for (const {key} of sectionRows(regionSections)) check({route: {name: 'region', id}, regionSection: key});
    for (let regionPick = 0; regionPick < 4; regionPick++) check({route: {name: 'region', id}, regionPick});
  }
});

test('search works from section titles, aliases, translated facts and updated venue copy', () => {
  for (const q of ['Beijing food', '北京美食', 'Travel to Bejing food']) assert.deepEqual(first(q), {route: {name: 'city', key: 'beijing'}, citySection: 'Food'});
  for (const q of ['Forbidden City tickets', '故宫门票', 'Forbidden City ticktes']) assert.deepEqual(first(q), {route: {name: 'place', id: 'palace'}, placeSection: 'Tickets'});
  assert.deepEqual(first('Yunnan Local tips'), {route: {name: 'region', id: 'yn'}, regionSection: 'Tips'});
  assert.deepEqual(first('Beijing photos'), {route: {name: 'journals', city: 'Beijing'}});
  for (const q of ['Trip map', 'budget', '预订时间表', '旅行支出']) assert.deepEqual(first(q), {tripOptions: true});
  for (const [query, library] of [['Favorites', 'favorites'], ['Recently viewed', 'recent'],
    ['迁移行程', 'transfer'], ['Privacy and credits', 'credits']]) {
    assert.deepEqual(first(query!), {library});
  }
  assert.equal(first(' '), undefined);
  const custom = guideIndex([{...palace, bookingTip: 'Use the north counter on weekends.'}]);
  assert.deepEqual(findSections(custom, 'north counter')[0]?.target, {route: {name: 'place', id: 'palace'}, placeSection: 'Tickets'});
});

test('each stage offers six distinct tools, with every tool and guide searchable in both languages', () => {
  const all = toolGroups.flatMap(([, ids]) => [...ids]);
  assert.deepEqual(all.sort(), Object.keys(tools).sort());
  for (const stage of Object.values(stageTools)) {
    assert.equal(stage.length, 6);
    assert.equal(new Set(stage).size, stage.length);
    assert.ok(stage.includes('guides'), 'each article must open in two taps');
    for (const id of stage) assert.ok(all.includes(id));
  }
  for (const [title] of toolGroups) assert.notEqual(toChinese(title), title);
  for (const id of all) {
    const [title] = tools[id];
    assert.notEqual(toChinese(title), title);
    for (const q of [title, toChinese(title)]) {
      assert.ok(findSections(index, q).slice(0, 8).some(({target}) => 'tool' in target && target.tool === id), q);
    }
  }
  for (const [id, , , en, zh] of knowIndex) {
    const row = index.find(({target}) => 'article' in target && target.article === id);
    assert.equal(row?.title, en);
    assert.equal(row?.chinese, zh);
    for (const q of [en, zh]) assert.ok(findSections(index, q).includes(row!), q);
  }
});

test('the visit summary respects the chosen China day, closure, last entry and ambiguous hours', () => {
  const at = (time: string) => Date.parse('2030-05-07T' + time + ':00+08:00');
  const day = '2030-05-07';
  assert.equal(visitStatus(palace, '2030-05-06', at('10:00')), 'closed');
  assert.equal(visitStatus(palace, day, at('10:00')), 'open');
  assert.equal(visitStatus(palace, day, at('15:59')), 'late');
  assert.equal(visitStatus(palace, day, at('16:01')), 'ended');
  assert.equal(visitStatus(palace, '2030-05-08', at('20:00')), 'open');
  assert.equal(visitStatus({...palace, hours: 'Times vary by visit.'}, day, at('10:00')), 'unknown');
});

test('Navigate replaces Add only for a stop in the selected city or regional trip', () => {
  const trip = buildTrip({...defaultPreferences(4, ['beijing']), start: '2030-05-06'});
  trip.days.forEach((day, i) => day.stops = i === 1 ? ['palace'] : []);
  const city = saveTrip({activeId: '', items: []}, trip).items[0]!;
  assert.equal(plannedVisit(undefined, 'palace'), undefined);
  assert.equal(plannedVisit({kind: 'city', item: city}, 'palace'), '2030-05-07');
  assert.equal(plannedVisit({kind: 'city', item: city}, 'jingshan'), undefined);
  const i = regionalGuide('bj').stops.findIndex(stop => stop.partner?.id === 'palace');
  assert.ok(i >= 0);
  const plan = recommendedPlan('bj', [i]);
  const item = {plan, done: [], updated: 1};
  const day = regionalDays(plan).find(day => day.picks.includes(i))!;
  assert.equal(plannedVisit({kind: 'region', item}, 'palace'), day.date);
  assert.equal(plannedVisit({kind: 'region', item}, 'gulangyu'), undefined);
});
