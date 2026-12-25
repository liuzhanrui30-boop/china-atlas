import assert from 'node:assert/strict';
import {test} from 'node:test';
import {crc32, deflateSync} from 'node:zlib';
import {checkScreen, decodeScreen} from '../tools/ios-screen.mjs';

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
