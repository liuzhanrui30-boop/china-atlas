import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { cityIds } from '../src/catalogTypes';
import { loadFavorites, toggleFavoriteCity, toggleFavoritePlace } from '../src/favorites';
import { decodeRoute, encodeRoute, routeUrl, type AppRoute } from '../src/router';

test('every page route round-trips with encoded destination keys', () => {
  const routes: [string, AppRoute][] = [
    ['/', { name: 'discover' }],
    ['/trips', { name: 'trips' }],
    ['/assistant', { name: 'assistant' }],
    ['/toolkit', { name: 'toolkit' }],
    ['/region/qh', { name: 'region', id: 'qh' }],
    ['/city/chengdu', { name: 'city', key: 'chengdu' }],
    ['/city/Lhasa', { name: 'city', key: 'Lhasa' }],
    ['/city/Hong%20Kong', { name: 'city', key: 'Hong Kong' }],
    ['/city/%E6%88%90%E9%83%BD', { name: 'city', key: '成都' }],
    ['/place/palace', { name: 'place', id: 'palace' }],
    ['/routes', { name: 'routes' }],
    ['/routes/beijing', { name: 'routes', city: 'beijing' }],
    ['/journals', { name: 'journals' }],
    ['/journals/Chengdu', { name: 'journals', city: 'Chengdu' }],
    ['/plan', { name: 'plan' }],
  ];
  for (const [path, route] of routes) {
    assert.deepEqual(decodeRoute(path), route, path);
    assert.equal(encodeRoute(route), path);
  }
  for (const path of ['', '/unknown', '/place', '/trips/extra', '/city/x/y', '/city/%E0%A4%A', '//city/x']) {
    assert.deepEqual(decodeRoute(path), { name: 'discover' }, path);
  }
  const base = process.env.EXPO_PUBLIC_PAGES_BASE ?? '';
  assert.equal(routeUrl({ name: 'place', id: 'palace' }, '?invite=a%2Bb&ref=ignored'), base + '/place/palace?invite=a%2Bb');
});

test('all 41 city assets are distinct JPEGs within the size budget and have source and license credits', () => {
  const requireAsset = createRequire(import.meta.url);
  const assets: Buffer[] = [];
  const originalLoader = requireAsset.extensions['.jpg'];
  const others = ['.png', '.mp4'].map(ext => [ext, requireAsset.extensions[ext]] as const);
  for (const [ext] of others) requireAsset.extensions[ext] = module => { module.exports = 0; };
  requireAsset.extensions['.jpg'] = (module, filename) => {
    assets.push(readFileSync(filename));
    module.exports = assets.length;
  };
  try {
    const { cityPhotos, photoCredits } = requireAsset('../src/cityPhotos') as typeof import('../src/cityPhotos');
    assert.deepEqual(Object.keys(cityPhotos).sort(), [...cityIds].sort());
    assert.equal(new Set(Object.values(cityPhotos)).size, 41);
    for (const city of cityIds) {
      const image = assets[cityPhotos[city] - 1]!;
      assert.deepEqual([...image.subarray(0, 3)], [0xff, 0xd8, 0xff], city);
      assert.ok(image.length >= 40_000 && image.length <= 350_000, city + ' · ' + image.length);
    }
    assert.deepEqual(photoCredits.map(row => row.city).sort(), [...cityIds].sort());
    for (const credit of photoCredits) {
      assert.match(credit.title, /\.jpe?g$/i);
      assert.ok(credit.author.trim(), credit.city);
      assert.match(credit.original, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      if (credit.license === 'Public domain') continue;
      assert.match(credit.license, /^CC(?:0| BY(?:-SA)? \d\.\d)$/);
      assert.match(credit.terms, /^https:\/\/creativecommons\.org\/(?:licenses\/by|publicdomain\/zero)/);
    }
  } finally {
    if (originalLoader) requireAsset.extensions['.jpg'] = originalLoader;
    else delete requireAsset.extensions['.jpg'];
    for (const [ext, loader] of others) if (loader) requireAsset.extensions[ext] = loader; else delete requireAsset.extensions[ext];
  }
});

test('favorites toggle separately and persist through reloading, with recovery from invalid data', () => {
  const contents = new Map<string, string>();
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => contents.get(key) ?? null,
    setItem: (key: string, value: string) => contents.set(key, value),
  } });
  try {
    assert.deepEqual(loadFavorites(), { cities: [], places: [] });
    toggleFavoriteCity('chengdu');
    toggleFavoriteCity('Lhasa');
    toggleFavoritePlace('palace');
    assert.deepEqual(loadFavorites(), { cities: ['chengdu', 'Lhasa'], places: ['palace'] });
    assert.deepEqual(JSON.parse(contents.get('china-atlas:favorites-v1')!), loadFavorites());
    toggleFavoritePlace('palace');
    toggleFavoriteCity('chengdu');
    assert.deepEqual(loadFavorites(), { cities: ['Lhasa'], places: [] });
    contents.set('china-atlas:favorites-v1', '{"cities":["Lhasa",42,"Lhasa"],"places":null}');
    assert.deepEqual(loadFavorites(), { cities: ['Lhasa'], places: [] });
    contents.set('china-atlas:favorites-v1', '{');
    assert.deepEqual(loadFavorites(), { cities: [], places: [] });
  } finally {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
