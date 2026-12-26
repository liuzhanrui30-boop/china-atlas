import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {basename, dirname, resolve} from 'node:path';
import {test} from 'node:test';
import {cityIds, places} from '../src/catalog';
import {guidePhotos} from '../src/guidePhotoAssets';
import {galleryAssets, galleryFor, photoFrame, themePhoto} from '../src/galleryModel';
import {themes} from '../src/planFlow';
import {byteLabel, bytesOf, photoPack} from '../src/offlinePack';
import manifestHashes from './guide-photo-hashes.json';

const approved: Record<string, string> = manifestHashes;
const cropped = ['chengdu-91','nanjing-03','urumqi-08','tianjin-21','qingdao-91','qingdao-02',
  'chengde-60','datong-17','yinchuan-47','taipei-60'];

const outings: Record<string, [string, string, string]> = {
  'chengdu-92': ['jiuzhaigou', 'Filipe Freitas', 'VI2EoTH80Uc'],
  'chengdu-93': ['huanglong', 'Xuedi Liu', 'RDGrwAcjMug'],
  'beijing-92': ['badaling', 'Damir', 'zULTkD1xHlc'],
  'beijing-93': ['tiananmen-square', 'Sheila C', 'TAxF01y4ywg'],
};
const additions = Object.keys(outings).length;
const folder = 'assets/guides';
const licenses = new Map([
  ['CC BY 2.0', 'licenses/by/2.0/'], ['CC BY 2.5', 'licenses/by/2.5/'],
  ['CC BY 3.0', 'licenses/by/3.0/'], ['CC BY 4.0', 'licenses/by/4.0/'],
  ['CC BY 3.0 PL', 'licenses/by/3.0/pl/'],
  ['CC BY-SA 2.0', 'licenses/by-sa/2.0/'], ['CC BY-SA 3.0', 'licenses/by-sa/3.0/'],
  ['CC BY-SA 3.0 DE', 'licenses/by-sa/3.0/de/'], ['CC BY-SA 4.0', 'licenses/by-sa/4.0/'],
  ['CC0', 'publicdomain/zero/1.0/'],
]);

test('theme art follows the subject even when a city changes its lead photo', () => {
  const pictures = Object.fromEntries(themes.map(([name]) => [name, themePhoto(name)?.id]));
  assert.deepEqual(pictures, {
    'First visit': 'beijing-52', Food: 'chengdu-91', Nature: 'guilin-47',
    History: 'xian-53', Beaches: 'sanya-01', Winter: 'harbin-08',
  });
  assert.equal(themePhoto('Food & City')?.id, 'chongqing-09');
  assert.equal(themePhoto('Culture')?.id, 'suzhou-09');
  assert.equal(themePhoto('Trips')?.id, 'guilin-16');
  assert.equal(themePhoto('Food')?.captionEn, 'A split hotpot with two broths in Chengdu');
  assert.equal(themePhoto('Food')?.captionZh, '成都的鸳鸯火锅');
  assert.equal(galleryFor('chengdu')[0]?.id, 'chengdu-90');
});

function dimensions(data: Buffer) {
  assert.equal(data.readUInt16BE(), 0xffd8);
  for (let i = 2; i + 9 < data.length; i += 2 + data.readUInt16BE(i + 2)) {
    const marker = data.readUInt16BE(i);
    if ([0xffc0, 0xffc1, 0xffc2].includes(marker)) return [data.readUInt16BE(i + 7), data.readUInt16BE(i + 5)];
  }
  throw Error('Missing JPEG frame');
}

test('only the approved JPEGs ship, byte for byte, each with a caption, credit and reachable guide', () => {
  const files = readdirSync(folder).sort(), digest = createHash('sha256');
  const docs = readFileSync('PHOTO-SOURCES.md', 'utf8');
  const visible = cityIds.flatMap(city => galleryFor(city));
  assert.equal(files.length, 217 + additions);
  assert.equal(Object.keys(approved).length, 136 + additions);
  assert.equal(docs.match(/\(<assets\/guides\//g)?.length, files.length);
  assert.deepEqual(visible.filter(p => p.creditEn || p.creditZh).map(p => p.id).sort(), [...cropped].sort());
  assert.deepEqual(files, visible.map(p => p.id + '.jpg').sort());
  assert.equal(new Set(visible.map(p => p.original)).size, files.length);
  const loader = createRequire(import.meta.url), previous = loader.extensions['.jpg'];
  const base = '/china-atlas';
  try {
    loader.extensions['.jpg'] = (m, file) => {
      assert.equal(dirname(file), resolve(folder));
      m.exports = {uri: base + '/assets/' + folder + '/' + basename(file)};
    };
    for (const name of files) {
      const bytes = readFileSync(folder + '/' + name);
      const p = visible.find(photo => photo.id + '.jpg' === name)!;
      if (Object.hasOwn(approved, p.id)) {
        assert.equal(createHash('sha256').update(bytes).digest('hex'), approved[p.id], name);
        assert.ok(bytes.length <= 168_947, name);
      } else {
        digest.update(name).update(bytes);
        assert.ok(bytes.length <= 405_188, name);
      }
      assert.equal(p.id.slice(0, -3), p.city);
      assert.match(p.placeId, /^[a-z0-9-]+$/);
      assert.match(p.captionEn, /[a-z]/i);
      assert.match(p.captionZh, /\p{Script=Han}/u);
      const subject = outings[p.id];
      if (subject) {
        const [sight, author, slug] = subject;
        assert.deepEqual([p.placeId, p.sightId, p.author, p.license, p.terms],
          [sight, sight, author, 'Unsplash', 'https://unsplash.com/license']);
        assert.match(p.original, /^https:\/\/unsplash\.com\/photos\/[a-z0-9-]+-[\w-]+$/);
        assert.ok(p.original.endsWith('-' + slug));
        assert.ok(bytes.includes(Buffer.from([0xff, 0xc2])), name + ' progressive');
        for (const tag of ['Exif', 'ICC_PROFILE', 'http://ns.adobe.com/', 'Photoshop 3.0'])
          assert.ok(!bytes.includes(tag), name + ' ' + tag);
      } else {
        assert.ok(p.author.trim() && licenses.has(p.license), p.id);
        assert.equal(p.terms, 'https://creativecommons.org/' + licenses.get(p.license));
        assert.match(p.original, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:\S+$/);
      }
      const row = docs.split('\n').find(line => line.includes('(<'+folder+'/'+name+'>)'));
      assert.ok(row, name);
      assert.ok(row.includes('|'+p.author+'|') && row.includes('(<'+p.original+'>)') &&
        row.includes('['+p.license+'](<'+p.terms+'>)') && row.includes('['+p.captionEn+']'), name);
      if (cropped.includes(p.id)) {
        assert.equal(p.creditEn, p.author + ' · ' + p.license + ' · cropped', name);
        assert.equal(p.creditZh, p.author + ' · ' + p.license + ' · 已裁剪', name);
        assert.ok(row.includes('|' + p.creditEn + '|' + p.creditZh + '|'), name);
      }
      assert.deepEqual(p.image(), {uri: base + '/assets/' + folder + '/' + name});
      assert.equal(bytes.length, p.bytes);
      assert.deepEqual(dimensions(bytes), [p.width, p.height]);
      assert.equal(Math.max(p.width, p.height), Object.hasOwn(approved, p.id) ? 1600 : 1280);
    }
    // Independent of untracked review inputs. A rejected substitution, rename
    // or recompression changes this digest of approved basenames and bytes.
    assert.equal(digest.digest('hex'), 'd5cc2fe445bcc0f5da3e1618011142e82d072c21dbdd2f0f04aa47a23a6808a0');
    const added = visible.filter(p => Object.hasOwn(approved, p.id) && !outings[p.id]);
    const extra = visible.filter(p => outings[p.id]);
    assert.deepEqual(extra.map(p => p.id).sort(), Object.keys(outings).sort());
    const extraBytes = extra.reduce((n, p) => n + p.bytes, 0);
    assert.equal(extraBytes, 617_787);
    assert.equal(added.length, 136);
    assert.equal(added.reduce((n, p) => n + p.bytes, 0), 13_999_964);
    assert.equal(visible.filter(p => !Object.hasOwn(approved, p.id)).reduce((n, p) => n + p.bytes, 0), 16_190_344);
    const pack = photoPack(galleryAssets(), base);
    assert.equal(pack.length, files.length);
    assert.equal(bytesOf(pack), 30_190_308 + extraBytes);
    assert.equal(byteLabel(bytesOf(pack)), '30.8 MB');
    for (const city of cityIds) {
      const local = photoPack(pack, base, {days: [{city, stops: []}]});
      assert.deepEqual(local.map(a => basename(a.path)), galleryFor(city).map(p => p.id + '.jpg'), city);
      assert.equal(bytesOf(local), galleryFor(city).reduce((n, p) => n + p.bytes, 0));
    }
    const trip = photoPack(pack, base, {days: [{city: 'beijing', stops: ['palace', 'great-wall']}]});
    assert.equal(trip.length, 10);
    assert.equal(trip.filter(x => x.guides?.includes('place/palace')).length, 1);
    assert.ok(trip.every(x => !x.guides?.includes('place/great-wall')));
  } finally {
    if (previous) loader.extensions['.jpg'] = previous;
    else delete loader.extensions['.jpg'];
  }
});

test('city covers lead each gallery and catalogue aliases only target the right sights', () => {
  const covers = ['beijing-52','shanghai-11','xian-67','chengdu-90','chongqing-62','guilin-47',
    'hongkong-01','hangzhou-07','suzhou-20','zhangjiajie-30','lijiang-54','guangzhou-12',
    'shenzhen-46','nanjing-03','xiamen-03','harbin-09','dunhuang-43','urumqi-04','tianjin-12',
    'qingdao-91','chengde-01','datong-07','pingyao-01','hohhot-01','luoyang-06','wuhan-90',
    'huangshan-01','jingdezhen-11','changsha-16','guiyang-09','kunming-90','dali-15','sanya-09',
    'shenyang-15','yanji-60','yinchuan-07','xining-09','lhasa-05','kashgar-10','macao-03','taipei-16'];
  assert.equal(cityIds.length, 41);
  // SHA-256 of the reviewer's combined order, one ID per line.
  assert.equal(createHash('sha256').update(guidePhotos.map(p => p.id).join('\n')).digest('hex'),
    '7f945d036a60d0b402ddc752fa3aca2e6a6a46f3964f1980b2835660f6f09c9e');
  assert.equal(galleryFor('qingdao').at(-1)?.id, 'qingdao-90');
  const hotpot = galleryFor('chengdu').find(p => p.id === 'chengdu-91')!;
  assert.equal(hotpot.captionEn, 'A split hotpot with two broths in Chengdu');
  assert.equal(hotpot.captionZh, '成都的鸳鸯火锅');
  assert.deepEqual(cityIds.flatMap(city => galleryFor(city).slice(0, 1).map(p => p.id)).sort(), covers.sort());
  const matches = places.flatMap(place => galleryFor(place.city, place.id));
  assert.deepEqual(matches.map(p => p.id).sort(), guidePhotos.filter(p => p.sightId).map(p => p.id).sort());
  assert.equal(matches.length, 163 + additions);
  assert.equal(new Set(matches.map(p => p.sightId)).size, 128 + additions);
  assert.equal(new Set(matches.filter(p => !Object.hasOwn(approved, p.id)).map(p => p.sightId)).size, 43);
  assert.equal(galleryFor('chengdu', 'panda-base')[0]?.id, 'chengdu-90');
  assert.equal(galleryFor('taipei', 'tp-beitou')[0]?.id, 'taipei-60');
  assert.equal(galleryFor('beijing', 'palace')[0]?.id, 'beijing-07');
  assert.equal(galleryFor('shanghai', 'yuyuan')[0]?.id, 'shanghai-05');
  assert.equal(galleryFor('hongkong', 'victoria-peak')[0]?.id, 'hongkong-53');
  assert.deepEqual(galleryFor('beijing', 'great-wall'), []); // Badaling is not Mutianyu.
  assert.deepEqual(galleryFor('hohhot', 'hh-museum'), []);
  const towerPhotos = galleryFor('guangzhou', 'canton-tower');
  assert.deepEqual(towerPhotos.map(p => p.id), ['guangzhou-01', 'guangzhou-79']);
  const tower = towerPhotos[1]!;
  assert.equal(tower.author, 'Man21');
  assert.equal(tower.terms, 'https://creativecommons.org/licenses/by-sa/3.0/de/');
});

test('every guide photo covers the header with its focus visible at 360, 390, 768 and 1366 px', () => {
  const boxes = [
    [250, 340], [320, 250], [360, 300], [360, 312], [360, 316],
    [390, 300], [390, 312], [390, 316], [430, 300],
    [768, 300], [768, 312], [768, 316], [820, 329], // Constrained header on the 1366 px desktop.
    [1050, 340], [1366, 340],
  ] as const;
  for (const photo of guidePhotos) {
    for (const pair of [photo.focus, photo.keep]) {
      assert.equal(pair.length, 2);
      assert.ok(pair.every(n => n > 0 && n <= 100));
    }
    for (const [w, h] of boxes) {
      const label = photo.id + ' at ' + w + 'x' + h;
      const frame = photoFrame(photo, w, h);
      const scale = Math.max(w / photo.width, h / photo.height);
      assert.ok(Math.abs(frame.width / photo.width - scale) < 1e-9, label);
      assert.ok(Math.abs(frame.height / photo.height - scale) < 1e-9, label);
      for (const [i, size, edge, length] of [[0, frame.width, frame.left, w], [1, frame.height, frame.top, h]] as const) {
        const focus = photo.focus[i]! / 100, half = photo.keep[i]! / 200;
        assert.ok(edge <= 0 && edge + size >= length - .001, label + ' gap');
        const point = edge + focus * size;
        assert.ok(point >= -.001 && point <= length + .001, label + ' focus');
        const start = Math.max(0, focus - half) * size, end = Math.min(1, focus + half) * size;
        if (end - start <= length) {
          assert.ok(edge + start >= -.001 && edge + end <= length + .001, label + ' keep');
        }
      }
    }
  }
});

test('the Jiuzhaigou portrait keeps the deck and water in the header and the 16:9 web preview', () => {
  const portrait = galleryFor('chengdu', 'jiuzhaigou')[0]!;
  for (const [w, h] of [[320, 360], [390, 360], [402, 422], [820, 400], [640, 360], [62, 68]] as const) {
    const {left, top, width, height} = photoFrame(portrait, w, h);
    // Bounds in the approved original, with water below the platform.
    assert.ok(left + width * .74 >= 0 && left + width * .97 <= w);
    assert.ok(top + height * .58 >= 0 && top + height * .76 <= h);
    if (w === 320) assert.ok(top + height * .67 <= 230, 'platform clear of the narrow title');
    assert.ok(Math.abs(width / height - 2052 / 2565) < 1e-8);
  }
  const gate = galleryFor('beijing', 'tiananmen-square')[0]!;
  assert.deepEqual([gate.captionEn, gate.captionZh],
    ['Tiananmen Gate at the north end of the square', '广场北端的天安门城楼']);
});

test('keep can move the crop but never change the cover scale', () => {
  const source = {width: 1200, height: 600, focus: [30, 50]};
  const narrow = photoFrame({...source, keep: [10, 20]}, 600, 600);
  const wide = photoFrame({...source, keep: [100, 100]}, 600, 600);
  assert.deepEqual([narrow.width, narrow.height, narrow.left], [1200, 600, -300]);
  assert.deepEqual([wide.width, wide.height, wide.left], [1200, 600, -60]);
});

test('the entry and Discover import graphs cannot load the guide gallery or its JPEGs', () => {
  const seen = new Set<string>();
  function visit(file: string) {
    if (seen.has(file)) return;
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    assert.doesNotMatch(source, /assets\/guides\/|\.\/(GuideGallery|guidePhotoAssets|guidePhotos\.json)['"]/, file);
    // Static relative imports and literal requires, excluding type-only and lazy imports.
    for (const [, target] of source.matchAll(/(?:\b(?:import|export)\s+(?!type\b)(?:[^'";()]*?\bfrom\s*)?|\brequire\(\s*)['"](\.[^'"]+)['"]/g)) {
      const path = resolve(dirname(file), target!);
      const child = ['.web.tsx', '.web.ts', '.tsx', '.ts'].map(ext => path + ext).find(name => existsSync(name));
      if (child) visit(child);
    }
  }
  visit(resolve('index.ts'));
  assert.ok(seen.has(resolve('src/initialApp.web.tsx')) && seen.has(resolve('src/DiscoverPhoto.tsx')));
  for (const deferred of ['App.tsx','src/planner.ts','src/catalog.ts','src/regionPlan.ts','src/regionStore.ts'])
    assert.ok(!seen.has(resolve(deferred)), deferred + ' belongs to the full app');
  // The native entry and the deferred app must still exclude the gallery.
  visit(resolve('src/initialApp.tsx'));
  visit(resolve('src/discoverMedia.ts'));
  assert.ok(seen.has(resolve('App.tsx')) && seen.has(resolve('src/DiscoverPhoto.tsx')));
  assert.ok(readFileSync('src/GuideHeader.tsx', 'utf8').includes("chunk(() => import('./GuideGallery'), 'city')"));
});
