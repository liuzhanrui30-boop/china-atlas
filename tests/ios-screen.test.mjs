import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crc32, deflateSync} from 'node:zlib';
import {createRequire} from 'node:module';
import {all, host, load} from './ios-host.mjs';
import {themePhotos} from '../src/guideCovers.ts';
import {themes} from '../src/planFlow.ts';
import {illustratedCover} from '../deploy/guide-assets.mjs';
import credits from '../src/guidePhotos.json' with {type: 'json'};
import samples from './ios-photo-samples.json' with {type: 'json'};
import {checkPhotos, checkScreen, decodeScreen, photoSamples} from '../tools/ios-screen.mjs';

function chunk(name, data) {
  const result = Buffer.alloc(data.length + 12);
  result.writeUInt32BE(data.length);
  result.write(name, 4);
  data.copy(result, 8);
  result.writeUInt32BE(crc32(result.subarray(4, -4)), result.length - 4);
  return result;
}

// Encode synthetic images independently of the decoder. Each fifth scanline
// uses the same predictor, including the first pixel with no left neighbour.
function png(pixel, {width = 60, height = 100, alpha = false, depth = 8, filter} = {}) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = depth;
  header[9] = alpha ? 6 : 2;
  const bytes = (alpha ? 4 : 3) * depth / 8;
  const rows = [];
  let previous = [];
  for (let y = 0; y < height; y++) {
    const row = [], mode = filter ?? y % 5;
    for (let x = 0; x < width; x++) {
      const channels = pixel(x, y);
      if (alpha) channels.push(255);
      for (const value of channels) {
        row.push(value);
        if (depth === 16) row.push(value);
      }
    }
    rows.push(mode);
    for (let i = 0; i < row.length; i++) {
      const left = row[i - bytes] ?? 0, up = previous[i] ?? 0, corner = previous[i - bytes] ?? 0;
      const p = left + up - corner;
      const best = [left, up, corner].reduce((a, b) => Math.abs(p - a) <= Math.abs(p - b) ? a : b);
      rows.push(row[i] - [0, left, up, Math.floor((left + up) / 2), best][mode]);
    }
    previous = row;
  }
  const z = deflateSync(Buffer.from(rows));
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header),
    chunk('IDAT', z.subarray(0, 8)), chunk('IDAT', z.subarray(8)), chunk('IEND', Buffer.alloc(0))]);
}

const map = (x, y) => [(x * 13) % 256, (y * 21) % 256, (x * y) % 256];
const launch = (x, y) => x >= 15 && x < 45 && y >= 35 && y < 65 ? [16, 99, 221] : [245, 245, 245];
const splash = png(launch, {filter: 0});

test('simulator RGB and RGBA scanlines decode with every PNG filter and split IDAT', () => {
  const expected = Buffer.from(Array.from({length: 6000}, (_, i) => map(i % 60, Math.floor(i / 60))).flat());
  for (const depth of [8, 16]) for (const alpha of [false, true]) {
    const screen = png(map, {depth, alpha});
    assert.deepEqual(decodeScreen(screen).pixels, expected);
    checkScreen(screen, splash);
  }
});

test('one colour, a status bar alone and a nearly solid screen fail in either appearance', () => {
  for (const grey of [0, 245]) {
    assert.throws(() => checkScreen(png(() => [grey, grey, grey]), splash), /Blank/);
    const mostlyBlank = png((x, y) => y < 8 || x === 12 ? map(x, y) : [grey, grey + y % 4, grey]);
    assert.throws(() => checkScreen(mostlyBlank, splash), /Blank/);
  }
});

test('a splash fails even with different encoding, changed clock and slight colour variation', () => {
  assert.throws(() => checkScreen(splash, splash), /splash/);
  const changed = png((x, y) => y < 7 ? map(x, y) : launch(x, y).map(v => v + 1), {alpha: true});
  assert.throws(() => checkScreen(changed, splash), /splash/);
});

test('corrupt captures and mismatched splash dimensions cannot pass', () => {
  const bad = png(map);
  bad[bad.length - 20] ^= 1;
  assert.throws(() => checkScreen(bad, splash), /Corrupt/);
  assert.throws(() => checkScreen(splash.subarray(0, -12), splash), /Incomplete/);
  assert.throws(() => checkScreen(png(map, {width: 61}), splash), /size mismatch/);
});

// photoSamples on the twelve iPhone 17 captures of 389757a (ios-shots
// 094a65c). Keep only the RGB means, scanline jumps and six edge ranges.
// The account sheets have no photo test. No simulator PNGs are needed in Git.
test('the real iPhone samples fail for the affected areas independently', () => {
  assert.equal(Object.keys(samples).length, 10);
  for (const [name, sample] of Object.entries(samples)) {
    if (name.endsWith('-plan')) {
      assert.throws(() => checkPhotos({right: sample.right}), /right edge/);
      assert.throws(() => checkPhotos({bottom: sample.bottom}), /bottom edge/);
    } else {
      const {edge, ...photo} = sample;
      assert.throws(() => checkPhotos(photo), /too dark/);
      if (/-(trip|beijing)$/.test(name)) assert.throws(() => checkPhotos({edge}), /straight edge/);
    }
  }
});

// Positive controls use the bundled JPEGs with centre cover, and interpolate
// the actual stops emitted by the app. These are not new simulator results.
const expo = createRequire(createRequire(import.meta.url).resolve('expo/package.json'));
const Jimp = createRequire(expo.resolve('@expo/image-utils'))('jimp-compact');
function surface(width = 402, height = 874) {
  return {width, height, pixels: Buffer.alloc(width * height * 3, 245)};
}
function gradients(platform = 'ios') {
  const {bindings, mount, native} = host();
  native.Platform.OS = platform;
  const ui = load('ui.tsx', {...bindings, 'react-native-svg': {Stop: 'Stop', Svg: 'Svg', Defs: 'Defs', LinearGradient: 'LinearGradient', Rect: 'Rect'}});
  function shade(component, props) {
    const root = mount(component)(props);
    const hero = all(root).find(node => node.props.id === 'hero-fade');
    const stops = all(hero ?? root).filter(node => node.type === 'Stop').map(({props}) =>
      [+props.offset, props.stopOpacity, ...props.stopColor.slice(1).match(/../g).map(hex => parseInt(hex, 16))]);
    return position => {
      if (position >= 1) return [0, 0, 0, 0];
      const i = stops.findIndex(stop => stop[0] > position);
      const a = stops[i-1], b = stops[i], t = (position - a[0]) / (b[0] - a[0]);
      return a.slice(1).map((v, j) => v + (b[j+1] - v) * t);
    };
  }
  return {city: shade(ui.HeroHeader, {image: 1, title: 'Beijing'}),
    outing: shade(ui.HeroHeader, {artwork: 'Sight', illustrated: true, title: 'Sight'}), status: shade(ui.PhotoStatusShade, {top: 62}),
    card: shade(ui.PhotoShade, {id: 'route'}), strong: shade(ui.PhotoShade, {id: 'theme', strong: true})};
}

function cover(screen, {bitmap}, left, top, width, height, fade, status) {
  const scale = Math.max(width / bitmap.width, height / bitmap.height);
  for (let y = 0; y < height; y++) {
    const sy = Math.floor(bitmap.height / 2 + (y + .5 - height / 2) / scale);
    const overlays = [fade?.(y / height), status?.(y / 86)].filter(Boolean);
    for (let x = 0; x < width; x++) {
      const sx = Math.floor(bitmap.width / 2 + (x + .5 - width / 2) / scale);
      for (let c = 0; c < 3; c++) {
        let n = bitmap.data[(sy * bitmap.width + sx) * 4 + c];
        for (const layer of overlays) n += (layer[c+1] - n) * layer[0];
        screen.pixels[((top + y) * screen.width + left + x) * 3 + c] = Math.round(n);
      }
    }
  }
}

test('correct full-bleed plan cards pass before and after the spacing change', async () => {
  const {strong} = gradients();
  const photos = [];
  for (const theme of themes) photos.push(await Jimp.read('assets/guides/' + themePhotos[theme[0]] + '.jpg'));
  for (const top of [268, 276]) {
    const screen = surface();
    photos.forEach((photo, index) => cover(screen, photo, index % 2 ? 208 : 16,
      top + 114 * Math.floor(index / 2), 178, 104, strong));
    checkPhotos(photoSamples('zh-dark-plan', screen));
    // A missing strip on just one axis must fail even with the other axis intact.
    for (const side of ['right', 'bottom']) {
      const broken = {...screen, pixels: Buffer.from(screen.pixels)};
      // Only the sixth card is damaged.
      for (let row = side === 'bottom' ? 80 : 0; row < 104; row++) {
        const start = ((top + 228 + row) * screen.width + 208) * 3;
        broken.pixels.fill(42, start + (side === 'right' ? 154 : 0) * 3, start + 178 * 3);
      }
      assert.throws(() => checkPhotos(photoSamples('en-light-plan', broken)), new RegExp(side + ' edge'));
    }
  }
});

test('source photos with a soft status shade and a clear upper middle pass', async () => {
  const {city, status, strong} = gradients();
  const beijing = await Jimp.read('assets/guides/beijing-52.jpg');
  const wall = await Jimp.read('assets/sights/great-wall.jpg');
  for (const name of ['en-light-beijing', 'zh-dark-beijing', 'en-light-trip', 'zh-dark-trip']) {
    const screen = surface(), trip = name.endsWith('trip');
    const height = !trip ? 374 : name.startsWith('en') ? 396 : 384;
    cover(screen, beijing, 0, 0, screen.width, height, trip ? strong : city, status);
    checkPhotos(photoSamples(name, screen));
    // The pinned bar is intentionally opaque after a scroll.
    screen.pixels.fill(250, 0, screen.width * 3 * 62);
    assert.throws(() => checkPhotos(photoSamples(name, screen)), /straight edge/);
    checkPhotos(photoSamples('en-light-beijing-scrolled', screen));
  }
  const home = surface();
  cover(home, wall, 16, 562, 346, 184, strong);
  checkPhotos(photoSamples('en-light', home));
});

test('the two sight screens require visible artwork and a soft status edge, with the Badaling sky checked against its source', async () => {
  const {outing, status} = gradients();
  const id = Object.keys(credits).find(key => credits[key].sightId === 'badaling');
  for (const [name, source] of [
    ['en-light-badaling', await Jimp.read('assets/guides/' + id + '.jpg')],
    ['zh-dark-disneyland', await Jimp.read(await illustratedCover('shanghai-disneyland'))],
  ]) {
    const screen = surface();
    assert.throws(() => checkPhotos(photoSamples(name, screen)), /missing sight cover/);
    cover(screen, source, 0, 0, 402, 434);
    const raw = photoSamples(name, screen);
    if (name.endsWith('-badaling')) {
      assert.deepEqual(raw.badaling, [252, 239, 224]);
      assert.throws(() => checkPhotos({...raw, badaling: raw.badaling.map(v => v * .71)}), /too dark/);
    } else assert.deepEqual(Object.keys(raw).sort(), ['detail', 'edge']);
    cover(screen, source, 0, 0, 402, 434, outing, status);
    checkPhotos(photoSamples(name, screen));
    screen.pixels.fill(0, 0, screen.width * 3 * 62);
    assert.throws(() => checkPhotos(photoSamples(name, screen)), /straight edge/);
  }
});

test('strong native shades keep white captions at 4.5:1 even over white, with the upper third clear', () => {
  for (const os of ['ios', 'android']) {
    const {strong, city, card} = gradients(os);
    assert.equal(strong(.3)[0], .01);
    assert.equal(city(.3)[0], 0);
    assert.equal(card(.28)[0], .01);
    for (let percent = 55; percent < 100; percent++) {
      const [opacity, ...rgb] = strong(percent / 100);
      const [r, g, b] = rgb.map(value => {
        const v = 1 - opacity * (1 - value / 255);
        return ((v + .055) / 1.055) ** 2.4;
      });
      assert.ok(1.05 / (.05 + .2126*r + .7152*g + .0722*b) >= 4.5, os + ' at ' + percent + '%');
    }
  }
  const web = gradients('web');
  assert.equal(web.strong(.18)[0], .01);
  assert.equal(web.strong(.8)[0], .57);
  assert.equal(web.card(.8)[0], .43);
});

test('the named PNG check rejects a status seam only on the resting hero', () => {
  const size = {width: 402, height: 400};
  const screen = png((x,y) => y < 62 ? [20, 30, 40] : [120, x % 255, 175], size);
  const launch = png(() => [255, 255, 255], size);
  assert.throws(() => checkScreen(screen, launch, 'en-light-beijing'), /straight edge/);
  checkScreen(screen, launch, 'en-light-beijing-scrolled');
});
