import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import geography from '../assets/map.json';
import { cities, cityIds, hotelSearch, places, type CityId } from '../src/catalog';
import { cityPoint, markerKey } from '../src/mapCities';
import { buildTrip, defaultPreferences, formatDayTitle, preferencesError, templatePreferences, templates, tripRoute, tripTasks } from '../src/planner';
import { browseCities, regions } from '../src/regions';
import { parseTripPrompt } from '../src/tripPrompt';
import chinese from '../src/zh.json';

const classicIds = [
  'humble-garden', 'pingjiang', 'lion-grove', 'lingering', 'shantang', 'jinji',
  'west-lake', 'bai', 'hefang', 'imperial-street', 'longjing', 'gongchen',
  'palace', 'jingshan', 'beihai', 'great-wall', 'temple-heaven', 'qianmen', 'summer-palace', 'old-summer-palace',
  'shichahai', 'drum-tower', '798', 'olympic',
  'army', 'wall', 'bell', 'muslim-quarter', 'drum', 'shaanxi-museum', 'pagoda', 'tang-city', 'qujiang-park', 'huaqing', 'calligraphy', 'small-pagoda',
  'bund', 'yuyuan', 'sh-museum', 'nanjing-road', 'xintiandi', 'fuxing', 'wukang', 'west-bund', 'lujiazui', 'tower', 'postal', 'jingan',
];

test('41 destination guides have visit details, ordering cards and all three hotel tiers', () => {
  assert.equal(Object.keys(cities).length, 41);
  assert.equal(places.length, 264);
  const ids = new Set(places.map(place => place.id));
  assert.equal(ids.size, places.length);
  assert.equal(classicIds.length, 48);
  assert.ok(classicIds.every(id => ids.has(id)));
  for (const id of cityIds) {
    const city = cities[id];
    assert.ok(city.bestSeason && city.vibe?.length && city.insiderTips?.length, id);
    assert.ok(places.filter(place => place.city === id).length >= 6, id);
    assert.ok(city.dishes && city.dishes.length >= 3, id);
    for (const dish of city.dishes) {
      assert.match(dish.chinese, /\p{Script=Han}/u, dish.name);
      assert.match(dish.pinyin, /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/u, dish.name);
      assert.ok(dish.description && dish.spice, dish.name);
    }
    assert.deepEqual(city.hotels.map(hotel => hotel.tier), ['Value', 'Comfort', 'Premium'], id);
    const links = hotelSearch(id, city.name);
    assert.match(new URL(links.trip).pathname, /-hotels-list-\d+\/$/u);
    assert.equal(new URL(links.booking).searchParams.get('ss'), city.name);
  }
  for (const id of cityIds) for (const url of [cities[id].source, ...places.filter(place => place.city === id).map(place => place.url)])
    assert.match(new URL(url).protocol, /^https?:$/, id + ' ' + url);
  for (const place of places) {
    assert.match(place.address, /\p{Script=Han}/u, place.id);
    assert.ok([place.ticketCny, place.hours, place.bestTime, place.bookingTip, place.insiderTip].every(value => value?.trim()), place.id);
  }
  for (const file of ['extraPlaces.ts', 'extraCities.ts', 'cityGuide.ts']) {
    const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(readFileSync('src/' + file));
    assert.doesNotMatch(text, /[\uFFFD\uFEFF]|锟斤拷/u, file);
  }
});

test('41 map markers and sample cross-country itineraries work, with unique task IDs', () => {
  const markerKeys = new Set(cityIds.map(markerKey));
  assert.equal(markerKeys.size, 41);
  assert.equal(markerKey('hongkong'), 'hong-kong');
  for (const id of cityIds) {
    const point = cityPoint(id);
    assert.deepEqual(point, geography.markers[markerKey(id)]);
    assert.ok(point.every(Number.isFinite), id);
    assert.ok(point[0] >= 95 && point[0] <= 590 && point[1] >= 8 && point[1] <= 399, id);
  }
  const routes: CityId[][] = [
    ['chengdu', 'chongqing'], ['guilin', 'zhangjiajie'], ['guangzhou', 'shenzhen', 'hongkong'],
    ['xian', 'dunhuang', 'urumqi'], ['harbin', 'beijing', 'xiamen'], ['lijiang', 'shanghai', 'nanjing'],
    ['beijing', 'datong', 'pingyao'], ['kunming', 'dali', 'lijiang'], ['xining', 'lhasa'], ['hongkong', 'macao'], ['shanghai', 'taipei'],
  ];
  for (const route of routes) {
    const preferences = defaultPreferences(10, route);
    assert.equal(preferencesError(preferences), undefined);
    const trip = buildTrip(preferences);
    assert.equal(trip.days.length, 10);
    assert.deepEqual([...new Set(trip.days.map(day => day.city))], route);
    const tasks = tripTasks(trip).map(task => task.id);
    assert.equal(new Set(tasks).size, tasks.length, route.join(' → '));
  }
});

test('34 regional guides include seasonal advice, highlights and representative cities', () => {
  assert.equal(regions.length, 34);
  assert.equal(new Set(regions.map(region => region.id)).size, 34);
  const focused = new Set(Object.values(cities).map(city => city.name));
  for (const region of regions) {
    assert.ok(region.bestSeason.trim() && region.travelTip.trim(), region.id);
    assert.ok(new Set(region.highlights).size >= 3, region.id);
    assert.match(region.signatureFood, /\p{Script=Han}/u, region.id);
    for (const name of region.cities) {
      if (!focused.has(name)) assert.ok(browseCities[name]?.trim(), name);
    }
  }
});

test('all 12 templates produce valid trips, preserve their selections and have Chinese titles', () => {
  assert.equal(templates.length, 12);
  assert.equal(new Set(templates.map(template => template.name)).size, 12);
  assert.ok(templates.some(template => template.roundTrip));
  const dictionary: Record<string, string> = chinese;
  assert.equal(dictionary.Trains, '火车');
  for (const template of templates) {
    const preferences = templatePreferences(template);
    assert.equal(preferencesError(preferences), undefined, template.name);
    assert.deepEqual(preferences.cities, [...template.cities]);
    if (template.roundTrip) assert.equal(tripRoute(preferences).at(-1), preferences.arrival);
    assert.equal(buildTrip(preferences).days.length, template.days, template.name);
    for (const label of [template.name, template.description, template.category]) assert.match(dictionary[label] ?? '', /\p{Script=Han}/u, label);
  }
  assert.equal(formatDayTitle(0, '2026-12-11', 'zh'), '第 1 天 · 12月11日（星期五）');
});

test('national prompts recognize both city names and common aliases', () => {
  for (const id of cityIds) {
    const { name, chinese } = cities[id];
    for (const prompt of [`3 days in ${name}`, `3天去${chinese}`]) {
      const { preferences } = parseTripPrompt(prompt);
      assert.deepEqual(preferences.cities, [id], prompt);
      assert.equal(preferences.days, 3);
    }
  }
  for (const [prompt, expected] of [
    ['pandas and Chungking', ['chengdu', 'chongqing']], ['Yangshuo and Avatar', ['guilin', 'zhangjiajie']],
    ['Dali, Canton, Shenzhen and HK', ['dali', 'guangzhou', 'shenzhen', 'hongkong']],
    ['Nanking, Amoy, Haerbin', ['nanjing', 'xiamen', 'harbin']], ['Mogao, Xinjiang and Kashgar', ['dunhuang', 'kashgar']],
    ['阳朔、阿凡达、大理，最后回桂林', ['guilin', 'zhangjiajie', 'dali']],
  ] as const) {
    const { preferences } = parseTripPrompt(prompt);
    assert.deepEqual(preferences.cities, [...expected], prompt);
    assert.equal(preferencesError(preferences), undefined, prompt);
    buildTrip(preferences);
  }
  const { preferences } = parseTripPrompt('2030-06-21日出发，八天：广州、深圳、香港，回到深圳');
  assert.equal(preferences.days, 8);
  assert.equal(preferences.start, '2030-06-21');
  assert.equal(preferences.arrival, 'shenzhen');
  assert.equal(preferences.departure, 'shenzhen');
});
