import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { cities, places } from '../src/catalog.ts';
import { browseCities, regions } from '../src/regions.ts';
import { encodeRoute } from '../src/router.ts';

const base = process.env.EXPO_PUBLIC_PAGES_BASE;
if (!base || !/^\/[a-zA-Z0-9._-]+$/.test(base)) throw new Error('Set EXPO_PUBLIC_PAGES_BASE to /your-repository.');
const output = resolve('dist/github-pages');
const title = resolve(output, 'index.html');
const index = await readFile(title, 'utf8');
if (!index.includes('src="' + base + '/_expo/')) throw new Error('Expo export is missing the GitHub Pages path prefix.');
const shell = index.replace('</head>', '<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"></head>')
  .replace('</body>', '<script src="' + base + '/offline-register.js" defer></script></body>');
const regionCities = [...Object.keys(browseCities), ...regions.flatMap(region => region.cities)];
const routes = [
  ...Object.values(cities).map(city => ({ name: 'routes', city: city.id })),
  ...['trips', 'assistant', 'toolkit', 'routes', 'plan', 'journals'].map(name => ({ name })),
  ...Object.values(cities).flatMap(city => [{ name: 'city', key: city.id }, { name: 'journals', city: city.name }]),
  ...regionCities.map(key => ({ name: 'city', key })),
  ...regions.map(region => ({ name: 'region', id: region.id })),
  ...places.map(place => ({ name: 'place', id: place.id })),
];
const pageDirectories = new Map();
for (const route of routes) {
  const parts = encodeRoute(route).slice(1).split('/').map(decodeURIComponent);
  if (!parts.every(part => part && !/[/\\:*?"<>|]/.test(part) && !part.startsWith('.'))) continue;
  const directory = resolve(output, ...parts);
  const key = directory.toLowerCase();
  if (!pageDirectories.has(key)) pageDirectories.set(key, directory);
}
const paths = await readdir(output, { recursive: true, withFileTypes: true });
const assets = paths.filter(p => p.isFile() && /\.(js|ico|jpe?g|png|webp)$/i.test(p.name) && !p.name.startsWith('offline-'))
  .map(p => base + '/' + resolve(p.parentPath, p.name).slice(output.length + 1).replaceAll('\\', '/')).sort();
const prefix = 'china-atlas-pages-' + base.slice(1) + '-';
const version = createHash('sha256').update(shell + assets.join()).digest('hex').slice(0, 16);
const worker = `const root = ${JSON.stringify(base + '/')};
const prefix = ${JSON.stringify(prefix)};
const key = prefix + ${JSON.stringify(version)};
const assets = new Set(${JSON.stringify(assets)});
self.addEventListener('install', event => event.waitUntil(caches.open(key).then(cache => cache.addAll([root, ...assets])).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => name.startsWith(prefix) && name !== key).map(name => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && url.pathname.startsWith(root)) {
    event.respondWith(fetch(event.request).catch(() => caches.open(key).then(cache => cache.match(root))));
  } else if (assets.has(url.pathname)) {
    event.respondWith(caches.open(key).then(async cache => (await cache.match(event.request)) ?? fetch(event.request)));
  }
});`;
await Promise.all([
  writeFile(title, shell),
  writeFile(resolve(output, '404.html'), shell),
  writeFile(resolve(output, '.nojekyll'), ''),
  writeFile(resolve(output, 'offline-worker.js'), worker),
  writeFile(resolve(output, 'offline-register.js'),
    "if ('serviceWorker' in navigator) navigator.serviceWorker.register(" + JSON.stringify(base + '/offline-worker.js') + ").catch(() => {});"),
]);
await Promise.all([...pageDirectories.values()].map(async directory => {
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, 'index.html'), shell);
}));
