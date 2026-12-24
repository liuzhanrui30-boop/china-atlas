import {pathToFileURL} from 'node:url';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import {createRequire} from 'node:module';
const app = resolve(process.argv[4] ?? 'app');
const requireApp = createRequire(resolve(app,'package.json'));
const esbuild = requireApp(requireApp.resolve('esbuild',{paths:[requireApp.resolve('tsx')]}));
// Owner-only maintenance build. No application or write routes run during a snapshot.
if(process.argv[5]==='--export-only'){
  const output=esbuild.buildSync({entryPoints:[resolve(app,'server/export-source.mjs')],bundle:true,
    platform:'browser',target:'es2022',format:'esm',minify:true,write:false});
  mkdirSync('dist/server',{recursive:true});
  writeFileSync('dist/server/index.js',output.outputFiles[0].contents);
  process.exit(0);
}
// After cutover only. Old client APIs use the production database, never a
// second writable copy. Do not enable while addresses are placeholders.
if(process.argv[5]==='--relay'){
  const {production}=JSON.parse(readFileSync(resolve(app,'src/publicConfig.json'),'utf8'));
  for(const address of [production.web,production.cloud]){
    const url=new URL(address);
    if(url.protocol!=='https:'||url.hostname.endsWith('.invalid'))throw Error('Replace the production host placeholders first.');
  }
  const output=esbuild.buildSync({stdin:{contents:"import {legacyService} from './server/legacy-service.mjs';export default legacyService("+JSON.stringify(production)+");",resolveDir:app},
    bundle:true,platform:'browser',target:'es2022',format:'esm',minify:true,write:false});
  mkdirSync('dist/server',{recursive:true});
  writeFileSync('dist/server/index.js',output.outputFiles[0].contents);
  process.exit(0);
}
const tags=JSON.parse(readFileSync(resolve(app,'server/mediaTags.json'),'utf8'));
const gateway = esbuild.buildSync({
  entryPoints:[resolve(app,'server/api.mjs')],bundle:true,platform:'browser',
  target:'es2022',format:'iife',globalName:'AtlasGateway',minify:true,write:false,
  define:{'process.env.EXPO_PUBLIC_ATLAS_HOST':'"sites"','process.env.NODE_ENV':'"production"'}
}).outputFiles[0].text;

const web = resolve(process.argv[2] ?? 'app/dist/invite');
const admin = readFileSync(resolve(process.argv[3] ?? 'app/server/admin.html'), 'utf8');
const types = { '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.ico': 'image/x-icon' };
const files = new Map();
const add = (name, data, type, compress = false) => {
  files.set(name, [(compress ? gzipSync(data, { level: 9 }) : Buffer.from(data)).toString('base64'), type, compress]);
};
for (const dir of ['_expo/static/js/web', 'assets/assets']) {
  for (const entry of readdirSync(resolve(web, dir), { withFileTypes: true })) {
    const ext = extname(entry.name);
    if (entry.isFile() && types[ext] && ext!=='.mp4') add('/' + dir + '/' + entry.name, readFileSync(resolve(web, dir, entry.name)), types[ext], ext === '.js');
  }
}
add('/favicon.ico', readFileSync(resolve(web, 'favicon.ico')), types['.ico']);
const {protectApp}=await import(pathToFileURL(resolve(app,'deploy/sign-in-policy.mjs')).href);
const shell = protectApp(readFileSync(resolve(web, 'index.html'), 'utf8').replace('</body>', '<script src="/offline-register.js" defer></script></body>'));
const cacheName = 'atlas-hosted-' + createHash('sha256').update(shell + JSON.stringify([...files.keys()])).digest('hex').slice(0, 16);
const offline = [...files.keys()].filter(url => !url.endsWith('.mp4'));
add('/', shell, 'text/html; charset=utf-8');
add('/offline-register.js', "if ('serviceWorker' in navigator) navigator.serviceWorker.register('/offline-worker.js').catch(() => {});", types['.js']);
add('/offline-worker.js', `const key = ${JSON.stringify(cacheName)};
const assets = ${JSON.stringify(offline)};
self.addEventListener('install', event => event.waitUntil(caches.open(key).then(cache => cache.addAll(['/', ...assets])).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(name => name.startsWith('atlas-hosted-') && name !== key).map(name => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(fetch(event.request).catch(() => caches.open(key).then(cache => cache.match('/'))));
  } else if (assets.includes(url.pathname)) {
    event.respondWith(caches.open(key).then(async cache => (await cache.match(event.request)) || fetch(event.request)));
  }
});`, types['.js']);

mkdirSync('dist/server', { recursive: true });
writeFileSync('dist/server/index.js', gateway+'\nconst MEDIA_TAGS = '+JSON.stringify(tags)+';\nconst ADMIN_HTML = ' + JSON.stringify(admin) + ';\nconst FILES = new Map(' +
  JSON.stringify([...files]) + ');\n' + readFileSync('worker.mjs', 'utf8'));
