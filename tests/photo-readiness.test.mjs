import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {photosPainted, waitForPhotos} from './photo-readiness.mjs';

// Run the serialized browser predicate against a 53px saved-trip slot. The
// fake Playwright clock advances by frames; Date stays fixed, as in the audits.
function fixture(testid = 'card-photo-city-beijing') {
  const bounds = {left: 16, right: 69, top: 120, bottom: 173};
  const node = (tagName, parentElement, id) => ({
    tagName, parentElement, dataset: {testid: id},
    getBoundingClientRect: () => bounds, getAttribute: () => null,
    closest: () => tagName === 'IMG' ? parentElement : null,
    contains: child => child.parentElement === slot,
    querySelector: () => null,
  });
  const slot = node('DIV', null, testid);
  const img = Object.assign(node('IMG', slot), {
    src: 'beijing.jpg', complete: true, naturalWidth: 640, naturalHeight: 480,
    decode: async () => {},
  });
  const context = {
    window: {}, innerWidth: 390, innerHeight: 844, Date: {now: () => 0},
    getComputedStyle: () => ({opacity: '1', visibility: 'visible', overflowX: 'hidden', overflowY: 'hidden'}),
    document: {querySelectorAll: selector => selector === 'img' ? images :
      selector === '[data-dialog],[data-sheet]' ? [] : slots},
  };
  const slots = [slot], images = [];
  const compile = fn => runInNewContext('(' + fn + ')', context);
  const page = {
    url: () => 'https://example.invalid/china-atlas/trips/',
    evaluate: async fn => compile(fn)(),
    waitForFunction: async (fn, args, options) => {
      assert.equal(fn, photosPainted);
      assert.deepEqual(options, {polling: 'raf', timeout: 10_000});
      const probe = compile(fn);
      for (let frame = 0; frame < 6; frame++) {
        const ready = probe(args);
        // Playwright stops on a truthy Promise, even Promise.resolve(false).
        assert.equal(typeof ready, 'boolean');
        if (ready) return;
        await Promise.resolve();
      }
      throw Object.assign(Error('deadline'), {name: 'TimeoutError'});
    },
  };
  function draw(id) {
    const drawing = node('DIV', slot, 'illustration-' + id);
    const svg = node('svg', drawing);
    drawing.querySelector = selector => selector === 'svg' ? svg : null;
    slot.querySelector = selector => selector.includes('illustration-') ? drawing : null;
  }
  return {page, slot, img, slots, images, draw, bounds, probe: compile(photosPainted)};
}

test('a missing saved-trip thumbnail produces a named 10 s finding, even when its entire slot disappears', async () => {
  const f = fixture();
  const check = () => waitForPhotos(f.page, '17-saved-trips');
  await assert.rejects(check, /17-saved-trips.*\/trips\/.*10 s.*card-photo-city-beijing.*no photo/);
  f.slots.length = 0;
  await assert.rejects(check, /17-saved-trips.*card-photo-city-beijing.*missing visible slot/);
});

test('all visible images must actually decode, including a replacement URL on the same element', async () => {
  const f = fixture('card-photo-route-palace-great-wall');
  f.images.push(f.img);
  const check = () => waitForPhotos(f.page, '08-route');
  f.img.decode = () => new Promise(() => {});
  await assert.rejects(check, /08-route.*great-wall.*decoding/);
  f.img.decode = async () => { throw Error('bad JPEG'); };
  await assert.rejects(check, /08-route.*great-wall.*decode failed/);
  f.img.decode = async () => {};
  await check();
  const sample = () => f.probe({run: 'replacement'});
  assert.equal(sample(), false);
  await Promise.resolve();
  assert.equal(sample(), false);
  assert.equal(sample(), true);
  f.img.src = 'other.jpg';
  assert.equal(sample(), false);
});

test('a matching named drawing is ready, a placeholder or different sight is not, clipped cards do not block', async () => {
  const f = fixture('card-photo-place-hh-museum');
  const check = () => waitForPhotos(f.page, 'museum');
  await assert.rejects(check, /hh-museum.*no photo/);
  f.draw('other');
  await assert.rejects(check, /hh-museum.*no photo/);
  f.draw('hh-museum');
  await check();
  f.slot.querySelector = () => null;
  f.slot.parentElement = {getBoundingClientRect: () => ({left: 80, right: 350, bottom: 500, top: 0})};
  await check();
});

test('the empty planner needs a decoded theme preview even if a city image has loaded', async () => {
  const f = fixture('card-photo-city-chengdu');
  f.images.push(f.img);
  await assert.rejects(() => waitForPhotos(f.page, '14-cities-empty'), /card-photo-theme-.*missing visible slot/);
  f.slot.dataset.testid = 'card-photo-theme-Food';
  await waitForPhotos(f.page, '14-cities-empty');
});

test('an unrelated decoded image cannot supply the missing card on a route or planner screen', async () => {
  for (const name of ['07-routes', '14-cities-empty']) {
    const f = fixture('photo-slot-unrelated');
    f.images.push(f.img);
    await assert.rejects(() => waitForPhotos(f.page, name), /missing visible slot/);
  }
});
