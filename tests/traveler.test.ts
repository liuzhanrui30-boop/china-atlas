import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cities, cityIds, places } from '../src/catalog';
import { searchAtlas } from '../src/discovery';
import { buildTrip, chinaDate, defaultPreferences, nextDate, resolvePins, availableStopsForDay, templates, templatePreferences, openOn } from '../src/planner';
import { parseTripPrompt } from '../src/tripPrompt';
import { requestedSights } from '../src/intent';
import { tripCode, readSharedTrip } from '../src/transfer';
import { isTrip } from '../src/tripsStore';

test('exact bilingual city matches win over incidental substrings', () => {
  for (const id of cityIds) for (const name of [cities[id].name, cities[id].chinese]) {
    const result = searchAtlas(name, places);
    assert.equal(result.city?.id, id);
    assert.ok(result.places.length && result.places.every(place => place.city === id));
    assert.equal(result.food.length + result.phrases.length, 0);
  }
  assert.equal(searchAtlas('HK', places).city?.id, 'hongkong');
});

test('tourist names find catalog sights in search and the assistant', () => {
  for (const [q, id] of Object.entries({'Terracotta Warriors':'army','Forbidden City':'palace',
    'the great wall of China':'great-wall', 'pandas':'panda-base', '西湖':'west-lake', '紫禁城':'palace'})) {
    assert.ok(searchAtlas(q, places).places.some(place => place.id === id));
    assert.ok(requestedSights(q, places).includes(id));
  }
});

test('spoken duration and China-local dates are preserved, impossible dates and unsupported cities need correction', () => {
  assert.equal(parseTripPrompt('two weeks in Chengdu').preferences.days, 14);
  assert.equal(parseTripPrompt('Chengdu for two days').preferences.days, 2);
  assert.equal(parseTripPrompt('明天去北京三天').preferences.start, nextDate(chinaDate(), 1));
  for (const text of ['3 days in Yichang', 'Tainan', '3 days in Beijing 2027-02-29', 'Yangzhou', '2020-01-01 in Shanghai', '北京不去博物馆', '3 days in Mars']) {
    assert.ok(parseTripPrompt(text).issue, text);
  }
});

test('negative requests survive rebuilding and transfer without reappearing as suggestions', () => {
  for (const [text, id] of [['Four days in Beijing, skip the Great Wall','great-wall'],
    ['北京四天不去长城','great-wall'],['four days in Chengdu, no pandas','panda-base']] as const) {
    const {preferences, issue} = parseTripPrompt(text);
    assert.equal(issue, undefined);
    assert.equal(preferences.days,4);
    assert.deepEqual(preferences.excluded,[id]);
    const trip = buildTrip(preferences);
    const copy = readSharedTrip(tripCode(trip),places)!;
    for (const item of [trip, copy, buildTrip({...copy.preferences,days:10})]) {
      assert.ok(!item.days.flatMap(day => day.stops).includes(id));
      assert.ok(!availableStopsForDay(item,0).some(place => place.id === id));
    }
  }
});

test('one-tap extension resolves the entire must-see list and transfer preserves the list', () => {
  const pref = {...defaultPreferences(2,['beijing']),start:'2028-01-01'};
  const pins = ['great-wall','palace'];
  const {missing, suggestion} = resolvePins(pref,pins,places);
  assert.ok(missing.length && suggestion && suggestion > 2);
  const changed = {...pref,days:suggestion};
  assert.equal(resolvePins(changed,pins,places).missing.length,0);
  assert.deepEqual(readSharedTrip(tripCode(buildTrip(changed,places,pins)),places)?.mustSee,pins);
});

test('malformed stored trip fields cannot reach interactive views', () => {
  const trip=buildTrip(defaultPreferences());
  assert.ok(isTrip(trip));
  for (const patch of [{date:'bad'}, {city:'unknown'}, {stops:[null]}, {kind:'other'}, {custom:[null]}, {rail:{}}]) {
    assert.ok(!isTrip({...trip,days:trip.days.map((day,i)=> i === 1 ? {...day,...patch} : day)}));
  }
});

test('all curated routes across 365 starts preserve dates, city, weekday and seasonal constraints after transfer', () => {
  const byId = new Map(places.map(p=>[p.id,p]));
  for (const template of templates) {
    const pref=templatePreferences(template);
    for (let offset=0;offset<365;offset++) {
      const start=nextDate('2027-01-01',offset);
      const trip=buildTrip({...pref,start});
      assert.ok(isTrip(trip));
      for (const day of trip.days) {
        if(day.rail?.long) assert.equal(day.stops.length,0);
        for (const id of day.stops) {
          assert.ok(openOn(byId.get(id)!,day.date));
          if (id==='ice-snow-world') assert.ok(['12','01','02'].includes(day.date.slice(5,7)));
        }
      }
      const restored=readSharedTrip(tripCode(trip),places);
      assert.deepEqual(restored?.days,trip.days);
    }
  }
});
