import assert from 'node:assert/strict';
import test from 'node:test';
import map from '../assets/map.json';
import { phrases } from '../src/phrases';
import {
  addCustomItemToDay, addStopToDay, availableStopsForDay, buildTrip, defaultPreferences,
  preferencesError, removeCustomItemFromDay, tripRoute, tripTasks,
} from '../src/planner';
import { regions } from '../src/regions';
import { checkEntryOption, convertCurrency, currencyRates, type Currency } from '../src/survival';
import { parseTripPrompt } from '../src/tripPrompt';
import { deleteTrip, loadTrips, persistTrips, saveTrip } from '../src/tripsStore';
import translations from '../src/zh.json';

test('round trips return to the origin by rail on departure day', () => {
  const preferences = defaultPreferences(6, ['shanghai', 'suzhou', 'hangzhou']);
  preferences.departure = 'shanghai';
  const trip = buildTrip(preferences);
  assert.deepEqual(tripRoute(preferences), ['shanghai', 'suzhou', 'hangzhou', 'shanghai']);
  assert.deepEqual(trip.days.flatMap(day => day.rail ? [[day.rail.from, day.rail.to]] : []), [
    ['shanghai', 'suzhou'], ['suzhou', 'hangzhou'], ['hangzhou', 'shanghai'],
  ]);
  assert.equal(trip.days.length, 6);
  assert.equal(trip.days.at(-1)?.kind, 'departure');
  assert.equal(trip.days.at(-1)?.city, 'shanghai');
  assert.equal(trip.days.at(-1)?.rail?.to, 'shanghai');
  assert.equal(tripTasks(trip).filter(task => task.id.startsWith('rail-')).length, 3);
  for(const days of [4,5]){
    const shorter=buildTrip({...preferences,days});
    assert.equal(shorter.days.length,days);
    assert.equal(shorter.days.at(-1)?.rail?.to,'shanghai');
    assert.equal(shorter.days.filter(d=>d.rail).length,3);
  }
  assert.ok(preferencesError({ ...preferences, days: 3 }));
});

test('builds single-day and long trips and assigns every task to a stage', () => {
  const single = buildTrip(defaultPreferences(1, ['beijing']));
  assert.equal(single.days.length, 1);
  assert.equal(single.days[0]?.city, 'beijing');
  assert.ok(single.days[0]?.stops.length);
  assert.equal(buildTrip(defaultPreferences(30, ['beijing'])).days.length, 30);
  const long = buildTrip(defaultPreferences(20));
  assert.equal(long.days.length, 20);
  assert.equal(long.days.at(-1)?.city, 'shanghai');
  assert.deepEqual([...new Set(tripTasks(long).map(task => task.stage))].sort(), ['30d', '7d', 'arrival', 'before_flight']);
  assert.ok(preferencesError(defaultPreferences(31)));
});

test('day editing lists closures and mutates only the selected day', () => {
  const trip = buildTrip({ ...defaultPreferences(1, ['beijing']), start: '2026-12-14' });
  const options = availableStopsForDay(trip, 0);
  assert.equal(options.find(stop => stop.id === 'palace')?.closed, true);
  assert.ok(options.every(stop => stop.city === 'beijing' && !trip.days[0]?.stops.includes(stop.id)));
  assert.equal(addStopToDay(trip, 0, 'palace'), trip);
  const openDay = { ...trip, days: [{ ...trip.days[0]!, stops: [], date: '2026-12-15' }] };
  const added = addStopToDay(openDay, 0, 'palace');
  assert.ok(added.days[0]?.stops.includes('palace'));
  assert.ok(!trip.days[0]?.stops.includes('palace'));
  assert.deepEqual(openDay.days[0]?.stops, []);
  assert.equal(addStopToDay(added, 0, 'palace'), added);
  assert.equal(addStopToDay(trip, 0, 'bund'), trip);
  assert.equal(addCustomItemToDay(added, 0, '  '), added);
  const noted = addCustomItemToDay(added, 0, '  Flight CA900 ', '  Terminal 3 ');
  const item = noted.days[0]?.custom?.[0];
  assert.equal(item?.title, 'Flight CA900');
  assert.equal(item?.note, 'Terminal 3');
  assert.equal(added.days[0]?.custom, undefined);
  assert.deepEqual(removeCustomItemFromDay(noted, 0, item!.id).days[0]?.custom, []);
});

test('migrates a legacy trip once and stores independent editable itineraries', () => {
  const data = new Map<string, string>();
  const originalStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  } });
  try {
    const legacy = buildTrip(defaultPreferences());
    data.set('china-atlas:trip-v1', JSON.stringify(legacy));
    const first = loadTrips();
    assert.equal(first.items.length, 1);
    assert.ok(data.has('china-atlas:trips-v2'));
    const second = saveTrip(first, buildTrip(defaultPreferences(1, ['beijing'])));
    persistTrips(second);
    assert.equal(loadTrips().items.length, 2);
    assert.notEqual(loadTrips().activeId, first.activeId);
    const edited = saveTrip(second, addCustomItemToDay(second.items[1]!.trip, 0, 'Lunch'), second.activeId);
    assert.deepEqual(edited.items[0], first.items[0]);
    assert.equal(edited.items[1]?.trip.days[0]?.custom?.[0]?.title, 'Lunch');
    persistTrips(deleteTrip(deleteTrip(edited, edited.activeId), first.activeId));
    assert.deepEqual(loadTrips(), { activeId: '', items: [] });
  } finally {
    if (originalStorage) Object.defineProperty(globalThis, 'localStorage', originalStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});

test('checks entry options at the stay limits and requires onward transit', () => {
  assert.equal(checkEntryOption('visa-free', 30, false), '30-day-visa-free');
  assert.equal(checkEntryOption('visa-free', 31, true), 'tourist-visa');
  assert.equal(checkEntryOption('transit', 10, true), '240-hour-transit');
  assert.equal(checkEntryOption('transit', 10, false), 'tourist-visa');
  assert.equal(checkEntryOption('transit', 11, true), 'tourist-visa');
  assert.equal(checkEntryOption('other', 3, true), 'tourist-visa');
  assert.equal(checkEntryOption('visa-free', 0, false), 'tourist-visa');
});

test('converts all supported currencies in both directions', () => {
  assert.ok(Object.keys(currencyRates).length>=30);
  assert.equal(currencyRates.CNY,1);
  assert.ok(currencyRates.USD>0&&currencyRates.EUR>0&&currencyRates.HKD>0);
  for (const currency of Object.keys(currencyRates) as Currency[]) {
    const cny = convertCurrency(100, currency, 'CNY');
    assert.equal(cny, 100 * currencyRates[currency]);
    assert.ok(Math.abs(convertCurrency(cny, 'CNY', currency) - 100) < 1e-10);
  }
});

test('parses English and Chinese prompts into buildable preferences', () => {
  const english = parseTripPrompt('10 days Beijing Shanghai round trip relaxed food, value budget');
  assert.deepEqual(tripRoute(english.preferences), ['beijing', 'shanghai', 'beijing']);
  assert.equal(english.preferences.days, 10);
  assert.equal(english.preferences.pace, 'Relaxed');
  assert.equal(english.preferences.budget, 'Value');
  assert.deepEqual(english.preferences.interests, ['Food']);
  const chinese = parseTripPrompt('北京西安上海８天轻松美食 2027-04-16');
  assert.equal(chinese.summary, 'Beijing → Xi’an → Shanghai');
  assert.equal(chinese.preferences.start, '2027-04-16');
  assert.equal(chinese.preferences.days, 8);
  assert.equal(chinese.preferences.pace, 'Relaxed');
  assert.deepEqual(chinese.preferences.interests, ['Food']);
  assert.equal(buildTrip(chinese.preferences).days.length, 8);
  assert.equal(parseTripPrompt('6-day Shanghai round trip via Suzhou & Hangzhou').preferences.days, 6);
  const tooShort = parseTripPrompt('3-day Beijing Xi’an Shanghai');
  assert.equal(tooShort.preferences.days, 7);
  assert.ok(tooShort.notes.length);
});

test('offline phrases have eight translated groups and complete bilingual text and pinyin', () => {
  const dictionary: Record<string, string> = translations;
  const all = Object.values(phrases).flat();
  assert.equal(Object.keys(phrases).length, 8);
  assert.ok(all.length >= 60);
  assert.equal(new Set(all.map(([english]) => english)).size, all.length);
  for (const [english, chinese, pinyin] of all) {
    assert.equal(dictionary[english], chinese);
    assert.ok(chinese.trim() && /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/i.test(pinyin));
  }
});

test('new city markers fit the map and have matching province-level guides', () => {
  const added = {
    nanjing: 'Nanjing', shenzhen: 'Shenzhen', 'hong-kong': 'Hong Kong', guilin: 'Guilin', zhangjiajie: 'Zhangjiajie',
    dali: 'Dali', lijiang: 'Lijiang', xiamen: 'Xiamen', sanya: 'Sanya', dunhuang: 'Dunhuang', kashgar: 'Kashgar', qingdao: 'Qingdao',
  } as const;
  assert.equal(Object.keys(map.markers).length, 41);
  for (const [id, point] of Object.entries(map.markers)) {
    assert.ok(point[0]! > 0 && point[0]! < map.width);
    assert.ok(point[1]! > 0 && point[1]! < map.height);
    const city = added[id as keyof typeof added];
    if (city) assert.ok(regions.some(region => region.cities.includes(city)));
  }
});
