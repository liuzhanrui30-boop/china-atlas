import { createHash, randomUUID } from 'node:crypto';
import { createReadStream, readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, extname, relative } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { get } from 'node:https';
import { isIPv4 } from 'node:net';

const enabled = Boolean(process.env.ATLAS_PREVIEW_DIR);
const invite = process.env.ATLAS_PREVIEW_INVITE;
if (enabled && !/^[a-f0-9]{32}$/.test(invite ?? '')) {
  throw new Error('Set ATLAS_PREVIEW_INVITE to a random 32-character hex token.');
}
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.ico': 'image/x-icon', '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4',
};
const files = new Map();
const pagePath = /^\/(?:trips|assistant|toolkit|plan|(?:routes|journals)(?:\/[^/]+)?|(?:region|city|place)\/[^/]+)?\/?$/;
let shell, worker;
if (enabled) {
  const root = resolve(process.env.ATLAS_PREVIEW_DIR);
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const register = '<script src="/offline-register.js" defer></script>';
  shell = html.replace('</body>', register + '</body>');
  for (const folder of ['_expo/static/js/web', 'assets/assets']) {
    const dir = resolve(root, folder);
    for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
      if (entry.isFile() && types[extname(entry.name)]) {
        const file = resolve(entry.parentPath, entry.name);
        files.set('/' + relative(root, file).replaceAll('\\', '/'), file);
      }
    }
  }
  files.set('/favicon.ico', resolve(root, 'favicon.ico'));
  const cache = 'atlas-preview-' + createHash('sha256').update(shell + [...files.keys()].join()).digest('hex').slice(0, 16);
  const assets = [...files.keys()].filter(name => !name.endsWith('.mp4'));
  worker = `const cacheName = ${JSON.stringify(cache)};
const assets = ${JSON.stringify(assets)};
const pagePath = ${pagePath};
self.addEventListener('install', e => e.waitUntil(caches.open(cacheName).then(c => c.addAll(['/', ...assets])).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('atlas-preview-') && k !== cacheName).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (e.request.mode === 'navigate' && pagePath.test(url.pathname)) {
    e.respondWith(fetch(e.request).catch(() => caches.open(cacheName).then(c => c.match('/'))));
  } else if (assets.includes(url.pathname)) {
    e.respondWith(caches.open(cacheName).then(async c => (await c.match(e.request)) || fetch(e.request)));
  }
});`;
}

export function preparePreview(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS inbox(
    id TEXT PRIMARY KEY, kind TEXT NOT NULL, details TEXT NOT NULL,
    email TEXT NOT NULL, route TEXT NOT NULL, submitted TEXT NOT NULL
  ); CREATE INDEX IF NOT EXISTS inbox_submitted ON inbox(submitted)`);
}
export function previewAccess(req, res, url) {
  res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.headers.cookie?.split(';').some(cookie => cookie.trim() === 'atlas_invite=' + invite)) return true;
  if (!pagePath.test(url.pathname) || url.searchParams.get('invite') !== invite || req.method !== 'GET') return false;
  const https = req.headers['x-forwarded-proto'] === 'https';
  res.setHeader('Set-Cookie', 'atlas_invite=' + invite + '; Path=/; HttpOnly; SameSite=Lax' + (https ? '; Secure' : ''));
  return true;
}
export async function sendFile(req, res, file, contentType) {
  const { size } = statSync(file);
  let start = 0;
  let end = size - 1;
  const range = req.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (match?.[1]) {
      start = Number(match[1]);
      if (match[2]) end = Math.min(Number(match[2]), end);
    } else if (match?.[2]) start = Math.max(0, size - Number(match[2]));
    if (!match || (!match[1] && !match[2]) || start > end || start >= size) {
      res.writeHead(416, { 'Content-Range': 'bytes */' + size });
      res.end();
      return;
    }
    res.setHeader('Content-Range', 'bytes ' + start + '-' + end + '/' + size);
  }
  res.writeHead(range ? 206 : 200, {
    'Content-Type': contentType, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1,
  });
  if (req.method === 'HEAD') res.end();
  else await pipeline(createReadStream(file, { start, end }), res);
}
export async function servePreview(req, res, url) {
  if (!enabled || !['GET', 'HEAD'].includes(req.method)) return false;
  const spa = pagePath.test(url.pathname);
  const workerPath = url.pathname === '/offline-worker.js';
  const registerPath = url.pathname === '/offline-register.js';
  if (spa || workerPath || registerPath) {
    if (spa) res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Type', spa ? types['.html'] : types['.js']);
    res.end(req.method === 'HEAD' ? undefined : spa ? shell : workerPath ? worker :
      "if ('serviceWorker' in navigator) navigator.serviceWorker.register('/offline-worker.js').catch(() => {});");
    return true;
  }
  const file = files.get(url.pathname);
  if (!file) return false;
  await sendFile(req, res, file, types[extname(file)]);
  return true;
}

async function previewBody(req) {
  const type = req.headers['content-type']?.split(';')[0];
  const site = req.headers['sec-fetch-site'];
  if (type !== 'application/json' || req.headers['x-atlas-preview'] !== '1' || (site && site !== 'same-origin')) {
    return { status: 403 };
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > 12_000) {
      req.resume();
      return { status: 413 };
    }
    chunks.push(chunk);
  }
  try { return { data: JSON.parse(Buffer.concat(chunks).toString('utf8')) }; }
  catch { return { status: 400 }; }
}

export async function submitPreview(req, res, db, json) {
  const latest = new Date(Date.now() - 60_000).toISOString();
  if (db.prepare('SELECT count(*) AS count FROM inbox WHERE submitted >= ?').get(latest).count >= 30) {
    return json(res, 429, { error: 'Please try again in a minute.' });
  }
  const { status, data } = await previewBody(req);
  if (status) return json(res, status, { error: 'Invalid message' });
  const clean = key => typeof data?.[key] === 'string' ? data[key].trim() : '';
  const kind = clean('kind'), details = clean('details'), email = clean('email'), route = clean('route');
  if (!['feedback', 'planning'].includes(kind) || details.length < 5 || details.length > 2000 ||
      email.length > 160 || ((email || kind === 'planning') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) || route.length > 240) {
    return json(res, 400, { error: 'Check the message and email.' });
  }
  const id = randomUUID();
  db.prepare('INSERT INTO inbox VALUES (?,?,?,?,?,?)').run(id, kind, details, email, route, new Date().toISOString());
  return json(res, 201, { id });
}

const translationHost = 'api.mymemory.translated.net';
let translationAddress;
async function resolveTranslationAddress(signal) {
  if (translationAddress?.expires > Date.now()) return translationAddress.address;
  const response = await fetch('https://dns.google/resolve?name=' + translationHost + '&type=A', { signal });
  if (!response.ok) throw new Error('DNS lookup failed');
  const answer = (await response.json()).Answer?.find(item => item.type === 1 && isIPv4(item.data));
  if (!answer) throw new Error('Translation host unavailable');
  translationAddress = { address: answer.data, expires: Date.now() + Math.min(Number(answer.TTL) || 5, 60) * 1000 };
  return answer.data;
}
async function translateWithMyMemory(url, signal) {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Translation unavailable');
    return await response.json();
  } catch (error) {
    if (error.cause?.code !== 'ENOTFOUND' && error.cause?.code !== 'EAI_AGAIN') throw error;
    const address = await resolveTranslationAddress(signal);
    return await new Promise((resolve, reject) => {
      const lookup = (_, options, callback) => options.all ? callback(null, [{ address, family: 4 }]) : callback(null, address, 4);
      const request = get(url, { lookup, signal }, async response => {
        try {
          if (response.statusCode !== 200) throw new Error('Translation unavailable');
          const chunks = [];
          let size = 0;
          for await (const chunk of response) {
            size += chunk.length;
            if (size > 256_000) throw new Error('Translation response too large');
            chunks.push(chunk);
          }
          resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
        } catch (failure) { reject(failure); }
      });
      request.on('error', reject);
    });
  }
}

let translationWindow = 0;
let translationCount = 0;
export async function translatePreview(req, res, json) {
  const { status, data } = await previewBody(req);
  if (status) return json(res, status, { error: 'Invalid message' });
  const query = typeof data?.query === 'string' ? data.query.trim() : '';
  if (!query || Buffer.byteLength(query) > 500 || typeof data?.reverse !== 'boolean') {
    return json(res, 400, { error: 'Invalid translation request' });
  }
  if (Date.now() - translationWindow >= 60_000) {
    translationWindow = Date.now();
    translationCount = 0;
  }
  if (++translationCount > 25) return json(res, 429, { error: 'Try again in a minute.' });
  const url = new URL('https://' + translationHost + '/get');
  url.search = new URLSearchParams({ q: query, langpair: data.reverse ? 'zh-CN|en' : 'en|zh-CN' }).toString();
  try {
    const result = await translateWithMyMemory(url, AbortSignal.timeout(8300));
    const translation = result.responseData?.translatedText;
    if (Number(result.responseStatus) !== 200 || result.quotaFinished || typeof translation !== 'string' || !translation.trim()) {
      throw new Error('Translation unavailable');
    }
    return json(res, 200, { responseStatus: 200, responseData: { translatedText: translation } });
  } catch {
    return json(res, 503, { error: 'Online translation is unavailable' });
  }
}

export const previewEnabled = enabled;
