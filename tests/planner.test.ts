import assert from 'node:assert/strict';
import test from 'node:test';
import map from '../assets/map.json';
import { places } from '../src/catalog';
import { buildTrip, chinaDate, defaultPreferences, moveStop, preferencesError, replacements, setCities, tripTasks } from '../src/planner';
import { regions } from '../src/regions';
import { applyContent, decodePackage } from '../src/updates';

test('the map and all province-level guides use matching IDs', () => {
  assert.equal(regions.length, 34);
  assert.deepEqual(regions.map(region => region.id).sort(), Object.keys(map.regions).sort());
  assert.ok(Object.values(map.regions).every(shape => shape.startsWith('M')));
});

test('builds continuous dates and respects closures for all templates and arrival weekdays', () => {
  for (const days of [7, 9, 10]) {
    for (let weekday = 10; weekday <= 16; weekday++) {
      const trip = buildTrip({ ...defaultPreferences(days), start: '2026-12-' + weekday });
      assert.equal(trip.days.length, days);
      assert.equal(trip.days[0]!.kind, 'arrival');
      assert.equal(trip.days.at(-1)!.kind, 'departure');
      assert.deepEqual(trip.days.filter(day => day.rail).map(day => day.rail!.to), ['xian', 'shanghai']);
      const used = new Set();
      for (const day of trip.days) {
        if (day.rail?.long) assert.equal(day.stops.length, 0);
        for (const id of day.stops) {
          const place = places.find(item => item.id === id)!;
          assert.ok(!used.has(id));
          used.add(id);
          assert.equal(place.city, day.city);
          assert.notEqual(place.closure, new Date(day.date).getUTCDay());
        }
      }
      const tasks = tripTasks(trip);
      assert.equal(tasks.filter(task => task.id.startsWith('rail-')).length, 2);
      assert.equal(tasks.filter(task => task.id.startsWith('hotel-')).length, 3);
      assert.equal(new Set(tasks.map(task => task.id)).size, tasks.length);
    }
  }
});

test('validates impossible dates and short trips and supports all three single-city routes', () => {
  assert.ok(preferencesError({ ...defaultPreferences(), start: '2026-02-29' }));
  assert.ok(preferencesError(defaultPreferences(3)));
  assert.equal(chinaDate(new Date('2026-12-31T16:01:00Z')), '2027-01-01');
  for (const city of ['beijing', 'xian', 'shanghai'] as const) {
    const trip = buildTrip(setCities(defaultPreferences(3), [city]));
    assert.ok(trip.days.every(day => day.city === city && !day.rail));
    assert.equal(tripTasks(trip).filter(task => task.id.startsWith('hotel-')).length, 1);
  }
});

test('reverses the route and limits replacements to unused, open stops in the same city', () => {
  const trip = buildTrip({ ...defaultPreferences(), start: '2026-12-10', arrival: 'shanghai', departure: 'beijing' });
  assert.equal(trip.days[0]!.city, 'shanghai');
  assert.equal(trip.days.at(-1)!.city, 'beijing');
  const used = trip.days.flatMap(day => day.stops);
  const index = trip.days.findIndex(day => day.stops.length > 1);
  assert.ok(index >= 0);
  const day = trip.days[index]!;
  const first = day.stops[0]!;
  for (const replacement of replacements(trip, index, first)) {
    assert.ok(!used.includes(replacement.id));
    assert.equal(replacement.city, day.city);
    assert.notEqual(replacement.closure, new Date(day.date).getUTCDay());
  }
  assert.equal(moveStop(trip, index, first, 1).days[index]!.stops[1], first);
});

test('validated content updates preserve IDs and cannot replace the bundled catalog with malformed data', () => {
  const data = decodePackage({ schema: 1, version: '2026-12-11.001', places: { palace: { closure: null, verified: '2026-12-11', url: 'https://intl.dpm.org.cn/visit.html' } } });
  const next = applyContent(data);
  assert.deepEqual(next.map(place => place.id), places.map(place => place.id));
  assert.equal(next.find(place => place.id === 'palace')?.closure, undefined);
  assert.throws(() => decodePackage({ ...data, places: { unknown: { verified: '2026-12-11' } } }));
  assert.throws(() => decodePackage({ ...data, places: { palace: { verified: '2026-12-11', url: 'http://example.com' } } }));
  assert.equal(applyContent(undefined), places);
});
