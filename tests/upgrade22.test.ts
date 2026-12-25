import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { cityIds, places } from '../src/catalog';
import { addedCityIds } from '../src/catalogTypes';
import { routeSummary } from '../src/compare';
import { fieldNotes } from '../src/fieldNotes';
import { buildTrip, nextDate, templatePreferences, templates } from '../src/planner';

test('all city day guides have bilingual notes and three distinct local sights', () => {
  for (const city of cityIds) {
    const { ids, en, zh } = fieldNotes[city];
    assert.equal(new Set(ids).size, 3);
    assert.match(zh, /[\u4e00-\u9fff]/);
    assert.match(en, /[a-z]/i);
    for (const id of ids) assert.equal(places.find(place => place.id === id)?.city, city, id);
  }
});

test('comparisons match generated routes for each start weekday including return legs', () => {
  for (const template of templates) {
    for (let offset = 0; offset < 7; offset++) {
      const start = nextDate('2027-03-01', offset);
      const summary = routeSummary(template, places, start);
      const { days } = buildTrip({ ...templatePreferences(template), start });
      assert.equal(summary.start, start);
      assert.deepEqual(summary.visits.map(place => place.id), days.flatMap(day => day.stops));
      assert.equal(summary.transfers, summary.route.length - 1);
      assert.equal(summary.fullDays, days.filter(day => day.kind === 'explore').length);
      assert.equal(summary.longTransfers, summary.legs.filter(leg => leg.long).length);
      assert.equal(summary.reservations, summary.visits.filter(place => place.reservation).length);
      if (template.roundTrip) assert.equal(summary.route[0], summary.route.at(-1));
    }
  }
});

test('updated reservations affect comparisons and invalid dates are rejected', () => {
  const noBooking = places.map(place => ({ ...place, reservation: undefined }));
  assert.equal(routeSummary(templates[0]!, noBooking).reservations, 0);
  assert.throws(() => routeSummary(templates[0]!, places, '2027-02-29'));
});

test('photographs are local, distinct, credited and tied to real sight IDs', () => {
  const loader = createRequire(import.meta.url);
  const previous = loader.extensions['.jpg'];
  const others = ['.png', '.mp4'].map(ext => [ext, loader.extensions[ext]] as const);
  for (const ext of ['.jpg', '.png', '.mp4']) loader.extensions[ext] = (module, filename) => { module.exports = filename; };
  try {
    const { sightCredits, sightPhoto, sightAttribution, landmarkPhotos } = loader('../src/sightPhotos') as typeof import('../src/sightPhotos');
    assert.equal(new Set(sightCredits.map(credit => credit.original)).size, 33);
    for (const credit of sightCredits) {
      assert.match(credit.original, /^https:\/\/unsplash\.com\/photos\//);
      assert.ok(credit.author.trim());
    }
    const photos = places.map(sightPhoto).filter(Boolean);
    assert.equal(new Set(templates.map(template => template.cover)).size, templates.length);
    for (const template of templates) {
      const place = places.find(item => item.id === template.cover);
      assert.ok(place && template.cities.includes(place.city) && sightPhoto(place), template.name);
    }
    const { licensedPhotos } = loader('../src/fieldPhotos') as typeof import('../src/fieldPhotos');
    // Added cities reuse photos of the same sight from the regional guides. The rest show drawn art.
    const { addedStops } = loader('../src/moreCities') as typeof import('../src/moreCities');
    const shared = ['dl-erhai', 'dl-town'];
    const partners = places.filter(p => addedStops[p.id]);
    assert.equal(partners.length, Object.keys(addedStops).length);
    const drawn = partners.filter(p => !sightPhoto(p));
    assert.deepEqual(drawn.map(p=>p.id), ['hh-museum']);
    assert.equal(sightAttribution(drawn[0]!), undefined);
    assert.equal(photos.length, landmarkPhotos.size + sightCredits.length + Object.keys(licensedPhotos).length + partners.length - drawn.length + shared.length);
    const added = new Set<string>(addedCityIds);
    for (const place of places) {
      if(place.outing){
        assert.equal(sightPhoto(place),undefined,place.id);
        assert.equal(sightAttribution(place),undefined,place.id);
      }else assert.ok(sightPhoto(place) || added.has(place.city), place.id);
    }
    const originals = new Set<string>();
    for (const [id,item] of Object.entries(licensedPhotos)) {
      assert.ok(places.some(p=>p.id===id),id);
      assert.ok(item.author && item.license && item.title);
      assert.match(item.original,/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      assert.ok(!originals.has(item.original)); originals.add(item.original);
      assert.match(item.terms,/^https:\/\/(creativecommons\.org\/|commons\.wikimedia\.org\/)/);
    }
    assert.equal(new Set(photos).size, photos.length - shared.length);
    for (const source of photos) {
      const data = readFileSync(String(source));
      assert.equal(data.readUInt16BE(), 0xffd8);
      assert.ok(data.length < 350000 && data.length > 10000);
    }
  } finally {
    if (previous) loader.extensions['.jpg'] = previous;
    else delete loader.extensions['.jpg'];
    for (const [ext, value] of others) if (value) loader.extensions[ext] = value; else delete loader.extensions[ext];
  }
});
