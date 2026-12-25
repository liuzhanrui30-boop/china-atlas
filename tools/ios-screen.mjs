import {readFileSync} from 'node:fs';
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

export function checkScreen(image, launch) {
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
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  checkScreen(readFileSync(process.argv[2]), readFileSync(process.argv[3]));
  console.log('First screen passed the colour and splash checks');
}
