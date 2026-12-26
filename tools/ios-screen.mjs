import {readFileSync} from 'node:fs';
import {basename} from 'node:path';
import {pathToFileURL} from 'node:url';
import {crc32, inflateSync} from 'node:zlib';

function paeth(a, b, c) {
  const p = a + b - c;
  const da = Math.abs(p - a), db = Math.abs(p - b), dc = Math.abs(p - c);
  return da <= db && da <= dc ? a : db <= dc ? b : c;
}

// simctl emits non-interlaced truecolour PNGs. Decode the pixels, not the
// compressed bytes, so filters, colour profiles and timestamps can differ.
export function decodeScreen(png) {
  if (png.toString('hex', 0, 8) !== '89504e470d0a1a0a') throw Error('Bad PNG signature');
  const data = [];
  let width, height, depth, stride, ended = false;
  for (let i = 8; i + 12 <= png.length;) {
    const size = png.readUInt32BE(i), end = i + size + 12;
    const type = png.toString('ascii', i + 4, i + 8);
    if (end > png.length || crc32(png.subarray(i + 4, end - 4)) !== png.readUInt32BE(end - 4))
      throw Error('Corrupt PNG chunk');
    if (type === 'IHDR') {
      if (i !== 8 || size !== 13) throw Error('Invalid PNG header');
      width = png.readUInt32BE(i + 8);
      height = png.readUInt32BE(i + 12);
      depth = png[i + 16] / 8;
      const colour = png[i + 17];
      if (!width || !height || width * height > 12_000_000 ||
          ![1, 2].includes(depth) || ![2, 6].includes(colour) ||
          png[i + 18] || png[i + 19] || png[i + 20]) throw Error('Unsupported screenshot format');
      stride = (colour === 2 ? 3 : 4) * depth;
    } else if (type === 'IDAT') data.push(png.subarray(i + 8, end - 4));
    else if (type === 'IEND') {
      ended = size === 0 && end === png.length;
      break;
    }
    i = end;
  }
  if (!ended || !data.length || !stride) throw Error('Incomplete PNG');
  const row = width * stride + 1;
  const bytes = inflateSync(Buffer.concat(data), {maxOutputLength: row * height});
  if (bytes.length !== row * height) throw Error('Wrong PNG scanline length');
  const pixels = Buffer.alloc(width * height * 3);
  let dst = 0;
  for (let y = 0; y < height; y++) {
    const start = y * row, filter = bytes[start];
    if (filter > 4) throw Error('Invalid PNG filter');
    for (let i = start + 1; i < start + row; i++) {
      const left = i > start + stride ? bytes[i - stride] : 0;
      const up = y ? bytes[i - row] : 0;
      const corner = y && i > start + stride ? bytes[i - row - stride] : 0;
      if (filter === 1) bytes[i] += left;
      if (filter === 2) bytes[i] += up;
      if (filter === 3) bytes[i] += (left + up) >> 1;
      if (filter === 4) bytes[i] += paeth(left, up, corner);
    }
    for (let i = start + 1; i < start + row; i += stride) {
      // The simulator display is opaque. A transparent bitmap is not a screen.
      if (stride === 4 * depth && bytes[i + 3 * depth] !== 255) throw Error('Transparent screenshot');
      pixels[dst++] = bytes[i];
      pixels[dst++] = bytes[i + depth];
      pixels[dst++] = bytes[i + 2 * depth];
    }
  }
  return {width, height, pixels};
}

function jumpFraction(row) {
  const rising = row.filter(d => d > 8).length, falling = row.filter(d => d < -8).length;
  return row.length ? Math.max(rising, falling) / row.length : 0;
}

// The simulator tour uses portrait iPhones at the default text size. Work in
// points for the card layout and in physical scanlines for the status edge.
export function photoSamples(name, {width, height, pixels}) {
  const scale = width >= 1000 ? 3 : width >= 640 ? 2 : 1;
  const w = width / scale, h = height / scale;
  function rgb(x, y) {
    const i = (Math.round(y * scale) * width + Math.round(x * scale)) * 3;
    return [pixels[i], pixels[i + 1], pixels[i + 2]];
  }
  const difference = (a, b) => Math.max(...a.map((v, i) => Math.abs(v - b[i])));
  // Find the transition from the page gutter to the photos. Requiring all
  // three rows of the plan grid avoids anchoring on the search field or text.
  function findTop(start, end, points) {
    for (let row = start * scale; row < end * scale; row++) {
      const y = row / scale;
      const hits = points.filter(([x, dy]) =>
        difference(rgb(x, y + dy - 4), rgb(8, y + dy - 4)) <= 5 &&
        difference(rgb(x, y + dy), rgb(8, y + dy)) > 16);
      if (hits.length >= points.length * .8) return y;
    }
    throw Error('Missing photo row on ' + name);
  }
  if (name.endsWith('-plan')) {
    const card = .48 * (w - 32);
    const origins = [0, 114, 228].flatMap(y => [[16, y], [w - 16 - card, y]]);
    const top = findTop(200, 330, origins.map(([x, y]) => [x + card / 2, y]));
    // An exposed placeholder under the gradient changes vertically, but is
    // flat horizontally. Sample inside the corners and below the captions.
    const texture = (xs, ys) => origins.map(([x, y]) => Math.max(...ys.flatMap(dy => {
      const row = xs.map(dx => rgb(x + dx, top + y + dy));
      return row.map(pixel => difference(pixel, row[0]));
    })));
    return {
      right: texture([4, 6, 8, 10, 12].map(d => card - d), [22, 32, 42, 52, 62]),
      bottom: texture([.38, .5, .62, .74, .82].map(f => card * f), [96, 98, 100]),
    };
  }
  function patch(x, y, frameWidth, frameHeight) {
    const sum = [0, 0, 0];
    let count = 0;
    for (let j = Math.round((y + frameHeight * .28) * scale); j < Math.round((y + frameHeight * .32) * scale); j++)
      for (let i = Math.round((x + frameWidth * .5) * scale); i < Math.round((x + frameWidth * .7) * scale); i++) {
        for (let c = 0; c < 3; c++) sum[c] += pixels[(j * width + i) * 3 + c];
        count++;
      }
    return sum.map(v => Math.round(v / count));
  }
  if (/^(en|zh)-(light|dark)$/.test(name)) {
    const card = Math.min(420, w - 56);
    const top = findTop(Math.floor(h * .55), h - 210, [.2, .4, .6, .8].map(f => [16 + f * card, 0]));
    return {classic: patch(16, top, card, 184)};
  }
  const wall = name === 'en-light-badaling', drawing = name === 'zh-dark-disneyland';
  if (!wall && !drawing && !/-(beijing|trip)$/.test(name)) return {};
  // Clock, battery and individual details occupy only part of a row. Look for
  // a simultaneous jump in the same direction across at least 85% of it.
  let edge = [];
  for (let y = 44 * scale; y <= 76 * scale; y++) {
    const row = [];
    for (let x = 12; x < w - 12; x += 6) {
      const i = (y * width + Math.round(x * scale)) * 3;
      let delta = 0;
      for (let c = 0; c < 3; c++) delta += pixels[i + c] - pixels[i + c - width * 3];
      row.push(Math.round(delta / 3));
    }
    if (jumpFraction(row) > jumpFraction(edge)) edge = row;
  }
  if (wall || drawing) {
    // The mountain ridge and the wheel cross this band, below the buttons
    // and above the caption. A bare gradient has no horizontal detail.
    const frame = 360 + 74;
    let detail = 0;
    for (let y = 150; y <= 214; y += 4) {
      const left = rgb(w * .2, y);
      for (let x = w * .2; x < w * .8; x += 4) detail = Math.max(detail, difference(left, rgb(x, y)));
    }
    return wall ? {edge, detail, badaling: patch(0, 0, w, frame)} : {edge, detail};
  }
  const frame = name.endsWith('-beijing') ? 374 : name.startsWith('en-') ? 396 : 384;
  return {hero: patch(0, 0, w, frame), edge};
}

export function checkPhotos({right, bottom, edge, hero, classic, badaling, detail}) {
  const errors = [];
  for (const [side, samples] of Object.entries({right, bottom})) {
    // The six bundled photos have texture in each strip, even under the shade.
    if (samples?.some(value => value < 5))
      errors.push('plan photos missing at the ' + side + ' edge');
  }
  if (detail !== undefined && detail < 16) errors.push('missing sight cover detail');
  if (edge && jumpFraction(edge) >= .85)
    errors.push('straight edge below the status bar');
  // Mean RGB of the same upper-middle patch in the centre-cropped originals
  // beijing-52.jpg, great-wall.jpg and beijing-92.jpg. Allow resampling and the intended fade.
  const sum = rgb => rgb[0] + rgb[1] + rgb[2];
  for (const [seen, source] of [[hero, [102, 97, 97]], [classic, [138, 149, 170]], [badaling, [252, 239, 224]]])
    if (seen && sum(seen) < .72 * sum(source))
      errors.push('upper photo too dark (RGB ' + seen.join('/') + ', source ' + source.join('/') + ')');
  if (errors.length) throw Error(errors.join(' and '));
}

export function checkScreen(image, launch, name = '') {
  const {width, height, pixels} = decodeScreen(image);
  const splash = decodeScreen(launch);
  if (splash.width !== width || splash.height !== height) throw Error('Splash size mismatch');
  // Ignore the changing status bar and home indicator. Find a majority colour
  // in constant space, allowing a small amount of shading and rounding.
  const start = Math.floor(height * 0.08) * width * 3;
  const end = (height - Math.floor(height * 0.05)) * width * 3;
  const near = (i, other, j) => Math.abs(pixels[i] - other[j]) <= 8 &&
    Math.abs(pixels[i + 1] - other[j + 1]) <= 8 && Math.abs(pixels[i + 2] - other[j + 2]) <= 8;
  let candidate = start, votes = 0, matches = 0, solid = 0;
  for (let i = start; i < end; i += 3) {
    if (!votes) candidate = i;
    votes += near(i, pixels, candidate) ? 1 : -1;
    if (near(i, splash.pixels, i)) matches++;
  }
  for (let i = start; i < end; i += 3) if (near(i, pixels, candidate)) solid++;
  const count = (end - start) / 3;
  if (solid >= count * 0.97) throw Error('Blank first screen');
  if (matches >= count * 0.995) throw Error('Still showing the splash screen');
  checkPhotos(photoSamples(name, {width, height, pixels}));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkScreen(readFileSync(process.argv[2]), readFileSync(process.argv[3]), basename(process.argv[2], '.png'));
  console.log('Screen passed the colour, splash and photo checks');
}
