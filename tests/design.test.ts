import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {test} from 'node:test';
import {nearbyRegions, regionBox} from '../src/regionShapes';
import {regions} from '../src/regions';
import {radius, size, tokens} from '../src/themeTokens';

const sources = readdirSync('src').filter(name => /\.tsx?$/.test(name)).map(name => ({name, text: readFileSync('src/' + name, 'utf8')}));
sources.push({name: 'App.tsx', text: readFileSync('App.tsx', 'utf8')});
// Drawings keep their own colours in both appearances.
const drawings = ['AtlasSky.tsx', 'SpendingArt.tsx', 'TravelArt.tsx'];
const lineOf = (text: string, index: number) => text.slice(0, index).split('\n').length;

test('floating bars and panels use opaque fills in both appearances', () => {
  for (const name of ['glassSolid', 'bar', 'glass'] as const) {
    for (const color of tokens[name]) assert.match(color, /^#[0-9a-f]{6}$/i, name + ' must fully cover scrolling content');
  }
});

test('styles take every colour from the shared tokens', () => {
  const found: string[] = [];
  for (const {name, text} of sources) {
    if (['theme.ts', 'themeTokens.ts', ...drawings].includes(name)) continue;
    for (const match of text.matchAll(/\b(color|backgroundColor|border\w*Color|shadowColor|textShadowColor|tintColor|placeholderTextColor)\s*[:=]\s*\{?\s*['"](#[0-9a-f]{3,8}|rgba?\(|white|black)/gi))
      found.push(name + ':' + lineOf(text, match.index) + ' ' + match[0]);
  }
  assert.deepEqual(found, []);
});

test('text sizes and corner radii stay on the shared scale', () => {
  const sizes = new Set<number>(Object.values(size)), radii = new Set<number>([0, ...Object.values(radius)]);
  const found: string[] = [];
  for (const {name, text} of sources) {
    for (const match of text.matchAll(/\bfontSize\s*:\s*(\d+(?:\.\d+)?)\b/g)) if (!sizes.has(Number(match[1]))) found.push(name + ':' + lineOf(text, match.index) + ' ' + match[0]);
    for (const match of text.matchAll(/\bborder\w*Radius\s*:\s*(\d+(?:\.\d+)?)\b/g)) if (!radii.has(Number(match[1]))) found.push(name + ':' + lineOf(text, match.index) + ' ' + match[0]);
  }
  assert.deepEqual(found, []);
});

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4);
  return .2126 * r! + .7152 * g! + .0722 * b!;
}
const contrast = (a: string, b: string) => { const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (high! + .05) / (low! + .05); };

test('text keeps a contrast of at least 4.5 in light and dark appearance', () => {
  const pairs: [keyof typeof tokens, keyof typeof tokens][] = [];
  for (const ink of ['ink', 'soft', 'muted', 'accent', 'success', 'warning', 'orange', 'violet', 'teal'] as const) pairs.push([ink, 'paper'], [ink, 'canvas']);
  pairs.push(['accent', 'tint'], ['deep', 'tint'], ['ink', 'track'], ['soft', 'track'], ['accent', 'track'], ['warning', 'warningPale'], ['orange', 'orangePale'], ['violet', 'violetPale'], ['teal', 'tealPale'], ['success', 'successPale'], ['ink', 'thumb']);
  const low = pairs.flatMap(([ink, paper]) => [0, 1].map(i => ({pair: ink + ' on ' + paper + (i ? ' dark' : ' light'), ratio: contrast(tokens[ink][i]!, tokens[paper][i]!)}))).filter(({ratio}) => ratio < 4.5);
  for (const fill of ['accentFill', 'successFill', 'tealFill', 'violetFill', 'orangeFill', 'photoLoading'] as const) for (const i of [0, 1]) {
    const ratio = contrast('#FFFFFF', tokens[fill][i]!);
    if (ratio < 4.5) low.push({pair: 'white on ' + fill + (i ? ' dark' : ' light'), ratio});
  }
  assert.deepEqual(low, []);
});

test('a finger can reach each of the 34 regions on a 390 px phone', () => {
  // The whole country fits the width of the screen, which is the smallest the map gets.
  const boxes = regions.map(region => regionBox(region.id));
  const left = Math.min(...boxes.map(b => b[0])), right = Math.max(...boxes.map(b => b[0] + b[2]));
  const scale = 390 / (right - left);
  for (const region of regions) {
    const [x, y, w, h] = regionBox(region.id);
    if (Math.max(w, h) * scale >= 38) continue;
    // Tap 10 px away from the middle: neighbours may be offered too, but this one must be on the list.
    const offered = nearbyRegions('gd', x + w / 2 + 10 / scale, y + h / 2, scale);
    assert.ok(offered.includes(region.id), region.name + ' was not offered');
  }
});
