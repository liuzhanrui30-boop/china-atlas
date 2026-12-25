import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {basename} from 'node:path';
import {test} from 'node:test';

const files = ['App.tsx', 'index.ts', ...readdirSync('src', {recursive: true, encoding: 'utf8'})
  .filter(f => /\.(?:[jt]sx?|css)$/.test(f)).map(f => 'src/' + f)];

test('all pages and fixed bars are free of live blur and glass marks', () => {
  for (const file of files) {
    const code = readFileSync(file, 'utf8');
    assert.doesNotMatch(code, /backdrop-?filter|\bBlurView\b|\bblur\(\s*[.\d]|data-glass\b|\bmark\([^)]*['"]glass['"]/i, file);
  }
  assert.match(readFileSync('src/Explore.tsx', 'utf8'), /search: \{[^}]*backgroundColor: palette\.(?:bar|glassSolid)\b/);
  assert.match(readFileSync('src/Shell.tsx', 'utf8'), /tabBar: \{[^}]*backgroundColor: palette\.(?:bar|glassSolid)\b/);
});

test('only the map layer requests promotion and touching a marker cannot animate its size', () => {
  const promoted = files.flatMap(file => [...readFileSync(file, 'utf8').matchAll(/will-?change/gi)].map(() => file));
  assert.deepEqual(promoted, ['src/AtlasMap.tsx']);
  const map = readFileSync('src/AtlasMap.tsx', 'utf8');
  assert.match(map, /data-map-layer[^>]*willChange:\s*['"]transform['"]/);
  assert.match(map, /<button[^>]*data-marker[^>]*data-still/);
  assert.match(readFileSync('src/motion.ts', 'utf8'), /button:active:not\([^)]*\[data-still\]/);
});

test('visible cards use reviewed previews and retain the exact city, sight and regional fallbacks', async t => {
  const loader = createRequire(import.meta.url);
  const extensions = ['.jpg', '.png', '.mp4'];
  const before = extensions.map(ext => loader.extensions[ext]);
  try {
    for (const ext of extensions) loader.extensions[ext] = (module, file) => { module.exports = file; };
    const {coverSource, cardPhoto, whenVisible} = loader('../src/discoverMedia') as typeof import('../src/discoverMedia');
    const {images} = loader('../src/regionMedia') as typeof import('../src/regionMedia');
    const {cityPhotos} = loader('../src/cityPhotos') as typeof import('../src/cityPhotos');
    const {templates} = loader('../src/planner') as typeof import('../src/planner');
    const {routeCover} = loader('../src/routeCover') as typeof import('../src/routeCover');
    for (const route of templates.slice(0, 6)) {
      const photo = coverSource({route});
      assert.ok(photo);
      assert.equal(photo, routeCover(route));
    }
    assert.equal(basename(String(coverSource({route: templates[0]!}))), 'great-wall.jpg');
    assert.equal(coverSource({city: 'beijing'}), cityPhotos.beijing);
    assert.equal(coverSource({region: 'yn'}), images.yn0!.source);
    assert.equal(coverSource({region: 'yn', photo: 2}), images.yn2!.source);

    const base = '/china-atlas';
    const preview = {source: base + '/assets/guide-cards/chengdu-90.abcd.jpg', captionEn: 'Panda', captionZh: '大熊猫', focus: [52, 43]};
    let reads = 0;
    t.mock.method(globalThis, 'fetch', async (url: string) => {
      reads++;
      assert.equal(url, base + '/guide-cards.json');
      return Response.json({'city/chengdu': preview, 'place/panda-base': preview});
    });
    assert.deepEqual(await cardPhoto({region:'yn', photo:2}, base), {source:images.yn2!.source});
    const {places} = loader('../src/catalog') as typeof import('../src/catalog');
    const {localOnly, originalFirst} = loader('../src/guideCovers') as typeof import('../src/guideCovers');
    const credits = loader('../src/guidePhotos.json') as typeof import('../src/guidePhotos.json');
    const reviewed = new Set(Object.values(credits).map(p => 'sightId' in p ? p.sightId : undefined));
    assert.deepEqual(localOnly, new Set(places.filter(p => !reviewed.has(p.id)).map(p => p.id)));
    for (const id of [...localOnly, ...originalFirst]) {
      const cover = {route: templates[0]!, scheduled:id};
      assert.deepEqual(await cardPhoto(cover, base), {source: routeCover(templates[0]!,id)}, id);
      assert.deepEqual(await cardPhoto(cover), {source: routeCover(templates[0]!,id)}, id);
    }
    assert.equal(reads, 0, 'packaged route images need neither the preview index nor the full gallery');
    const route = templates.find(t => t.cover === 'panda-base')!;
    assert.deepEqual(await cardPhoto({city:'chengdu'}, base), preview);
    assert.deepEqual(await cardPhoto({route}, base), preview);
    assert.deepEqual(await cardPhoto({route, scheduled:'great-wall'}, base), {source:routeCover(route,'great-wall')});
    assert.deepEqual(await cardPhoto({route, scheduled:null}, base), preview);
    assert.equal(reads, 1);

    // Drive observer and clock callbacks directly, including leaving the viewport mid-scroll.
    let now = 1000;
    t.mock.method(performance, 'now', () => now);
    let enter: (visible: boolean) => void, count = 0;
    const pending = new Map<number, () => void>(), host = new EventTarget();
    let id = 0;
    const globals = {
      IntersectionObserver: class {
        constructor(fn: (entries: {isIntersecting:boolean}[]) => void) {
          enter = visible => fn([{isIntersecting:visible}]);
        }
        observe() {}
        disconnect() {}
      },
      window: Object.assign(host, {
        setTimeout(fn: () => void) {pending.set(++id,fn);return id;},
        clearTimeout(n: number) {pending.delete(n);},
      }),
    };
    for (const [name,value] of Object.entries(globals)) {
      const original = Object.getOwnPropertyDescriptor(globalThis, name);
      Object.defineProperty(globalThis, name, {configurable:true, value});
      t.after(() => {
        if (original) Object.defineProperty(globalThis, name, original);
        else Reflect.deleteProperty(globalThis, name);
      });
    }
    let immediate = 0;
    const finish = whenVisible({} as HTMLElement, async () => { immediate++; return 'wall'; },
      value => { assert.equal(value, 'wall'); immediate++; });
    enter!(true);
    assert.equal(immediate, 1, 'read on the first visible frame');
    assert.equal(pending.size, 0, 'no settle timer on opening a page');
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(immediate, 2);
    finish();
    const stopLater = whenVisible({} as HTMLElement, async () => 'resized', () => {});
    enter!(false);
    host.dispatchEvent(new Event('scroll'));
    now += 500;
    enter!(true);
    assert.equal(pending.size, 0, 'a resize at rest does not incur a scroll delay');
    stopLater();
    const response = Promise.withResolvers<string>();
    let requests = 0;
    const stop = whenVisible({} as HTMLElement, () => { requests++; return response.promise; },
      value => { assert.equal(value, 'ready'); count++; });
    enter!(false);
    assert.equal(pending.size, 0);
    host.dispatchEvent(new Event('scroll'));
    enter!(true);
    const first = id;
    host.dispatchEvent(new Event('scroll'));
    assert.ok(!pending.has(first));
    assert.equal(pending.size, 1);
    enter!(false);
    assert.equal(pending.size, 0);
    enter!(true);
    assert.equal(count, 0);
    assert.equal(requests, 0);
    pending.get(id)!();
    enter!(false);
    response.resolve('ready');
    await response.promise;
    await Promise.resolve();
    assert.equal(count, 0);
    enter!(true);
    pending.get(id)!();
    await Promise.resolve();
    assert.equal(requests, 1);
    assert.equal(count, 1);
    stop?.();
    host.dispatchEvent(new Event('scroll'));
    assert.equal(pending.size, 0);
  } finally {
    extensions.forEach((ext, i) => {
      if (before[i]) loader.extensions[ext] = before[i]!;
      else delete loader.extensions[ext];
    });
  }
});
