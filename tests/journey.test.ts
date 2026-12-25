import assert from 'node:assert/strict';
import { test } from 'node:test';
import { places } from '../src/catalog';
import { buildTrip, defaultPreferences, addStopToDay, availableStopsForDay, tripTasks } from '../src/planner';
import { daySlots, missingStops, nextStop, tripMoment, tripSummary } from '../src/journey';
import { readSharedTrip, tripCode } from '../src/transfer';
import { requestedSights, validateIntent } from '../src/intent';
import { parseTripPrompt } from '../src/tripPrompt';
import { applyContent } from '../src/updates';
import inventory from '../server/intent.json';

const preference = { ...defaultPreferences(4, ['beijing']), start: '2027-03-01' };
const trip = buildTrip(preference, places, ['palace', 'great-wall']);

test('preparation separates Hong Kong visits from mainland entry checks', () => {
  const only = tripTasks(buildTrip(defaultPreferences(3, ['hongkong'])));
  assert.ok(only.some(task => task.id === 'entry-hongkong'));
  assert.ok(!only.some(task => task.id === 'entry'));
  const mixed = tripTasks(buildTrip(defaultPreferences(6, ['shenzhen', 'hongkong'])));
  assert.equal(mixed.filter(task => task.id.startsWith('entry')).length, 2);
});

test('distinguishes pre-trip, travel, and trip history and selects a valid date', () => {
  assert.deepEqual(tripMoment(trip, '2027-02-28'), { phase: 'before', index: 0 });
  assert.deepEqual(tripMoment(trip, '2027-03-02'), { phase: 'travel', index: 1 });
  assert.deepEqual(tripMoment(trip, '2027-03-04'), { phase: 'travel', index: 3 });
  assert.deepEqual(tripMoment(trip, '2027-03-05'), { phase: 'past', index: 3 });
});

test('preserves multiple required sights and detects unplaced sights instead of silently omitting them', () => {
  assert.deepEqual(missingStops(trip), []);
  assert.equal(trip.days.flatMap(day => day.stops).filter(id => id === 'palace').length, 1);
  const short = buildTrip({ ...preference, days: 1 }, places, ['palace', 'great-wall']);
  assert.deepEqual(missingStops(short), ['palace']);
  const day = trip.days.find(item => item.stops.includes('great-wall'))!;
  assert.equal(daySlots(day, places)[0]?.slot, 'Full day');
  const index = trip.days.indexOf(day);
  const options = availableStopsForDay(trip, index, places);
  assert.ok(options.length && options.every(item => !item.fits));
  assert.equal(addStopToDay(trip, index, options[0]!.id), trip);
});

test('next stop skips visited or closed places and updated content replaces stale display text', () => {
  const day = { ...trip.days[0]!, date: '2027-03-02', stops: ['palace', 'jingshan'] };
  assert.equal(nextStop(trip, day, places)?.id, 'palace');
  assert.equal(nextStop({ ...trip, visited: ['palace'] }, day, places)?.id, 'jingshan');
  const updated = applyContent({ schema: 1, version: '2027-01-10.001', places: {
    palace: { verified: '2027-01-10', closure: 2, price: 'New price', reservation: 'New reservation' },
  } });
  assert.equal(nextStop(trip, day, updated)?.id, 'jingshan');
  const palace = updated.find(item => item.id === 'palace')!;
  assert.equal(palace.ticketCny, 'New price');
  assert.equal(palace.bookingTip, 'New reservation');
  assert.ok(tripTasks(trip, updated).some(item => item.detail.includes('New reservation')));
});

test('trip transfer and summary exclude personal details; invalid and cross-city codes are rejected', () => {
  const personal = { ...trip, checked: ['private'], stays: { beijing: 'private' }, visited: ['private'],
    days: trip.days.map(day => ({ ...day, custom: [{ id: 'id', title: 'private' }] })) };
  for(const lang of ['en','zh'] as const){
    const summary=tripSummary(personal,places,lang);
    assert.match(summary,lang==='zh'?/\d{4}年\d+月\d+日 · /:/[A-Z][a-z]{2} \d+, \d{4} · /);
    assert.ok(!summary.includes(trip.days[0]!.date));
  }
  const code = tripCode(personal);
  assert.ok(!code.includes('private') && !tripSummary(personal, places, 'en').includes('private'));
  const copy = readSharedTrip(code, places)!;
  assert.deepEqual(copy.days.map(day => day.stops), trip.days.map(day => day.stops));
  assert.equal(copy.stays, undefined);
  assert.equal(readSharedTrip(code.replace('palace', 'bund'), places), undefined);
  assert.equal(readSharedTrip('#trip=%', places), undefined);
  assert.equal(readSharedTrip('#trip=' + 'z'.repeat(9000), places), undefined);
});

test('model suggestions cannot introduce unsupported places, arbitrary strings or duplicate cities', () => {
  const sample = { cities: ['beijing'], days: 4, roundTrip: false, pace: 'Balanced', budget: 'Value',
    interests: ['History'], mustSee: ['great-wall'] };
  const result = validateIntent(sample, '2027-04-20', places);
  assert.equal(result.preferences.start, '2027-04-20');
  assert.deepEqual(result.pins, ['great-wall']);
  for (const bad of [{ cities: ['beijing', 'beijing'] }, { mustSee: ['bund'] }, { mustSee: ['fiction'] },
    { cities: ['unknown'] }, { days: 31 }, { price: 'free' }]) {
    assert.throws(() => validateIntent({ ...sample, ...bad }, '', places));
  }
  const prompt = '5 days, Great Wall and Terracotta Army';
  assert.deepEqual(parseTripPrompt(prompt).preferences.cities, ['beijing', 'xian']);
  assert.ok(requestedSights(prompt, places).includes('army'));
  assert.deepEqual(inventory, Object.fromEntries(Object.keys(inventory).map(city => [city,
    Object.fromEntries(places.filter(place => place.city === city).map(place => [place.id, place.name]))])));
  assert.equal(Object.values(inventory).flatMap(group => Object.keys(group)).length, places.length);
});
