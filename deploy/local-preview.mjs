import { existsSync, mkdirSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { createServer } from 'node:http';
import { brotliCompressSync, constants } from 'node:zlib';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';

const folder = resolve(process.argv[2] ?? 'dist/web');
const port = Number(process.argv[3] ?? 8737);
const agentFile = new URL('../server/ai.mjs',import.meta.url);
const localFolder = new URL('../.atlas-media/',import.meta.url);
let db;
async function chat(req,res,path) {
  const json=(response,status,data)=>{
    response.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
    response.end(JSON.stringify(data));
  };
  const host='127.0.0.1:'+port;
  if(req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host)) return json(res,403,{});
  if(path==='/api/sync' && existsSync(agentFile)){
    if(req.headers.origin!=='http://'+host)return json(res,403,{});
    const {syncRequest}=await import('../server/sync.mjs');
    if(!db){mkdirSync(localFolder,{recursive:true});const {DatabaseSync}=await import('node:sqlite');db=new DatabaseSync(new URL('agent.sqlite',localFolder))}
    return syncRequest(req,res,db,json);
  }
  if(!existsSync(agentFile)) return json(res,200,{enabled:false});
  const {agentSettings,planRequest}=await import(agentFile.href);
  const file=new URL('deepseek.env',localFolder);
  const env=existsSync(file) ? parseEnv(readFileSync(file,'utf8')) : {};
  const settings=agentSettings({...env,...process.env});
  if(path==='/api/plan/status' && req.method==='GET')
    return json(res,200,{enabled:settings.enabled,model:settings.model});
  if(path!=='/api/plan' || req.method!=='POST' || req.headers.origin!=='http://'+host) return json(res,403,{});
  if(!db) {
    mkdirSync(localFolder,{recursive:true});
    const {DatabaseSync}=await import('node:sqlite');
    db=new DatabaseSync(new URL('agent.sqlite',localFolder));
  }
  return planRequest(req,res,db,json,settings);
}
const files = new Map();
const types = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4' };
function register(url, body, immutable = false) {
  const raw = Buffer.from(body);
  const type = types[extname(url)];
  const br = type.startsWith('text/') ? brotliCompressSync(raw,
    { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }) : undefined;
  files.set(url, {raw, br, type, immutable});
}
for (const entry of readdirSync(folder, {recursive:true, withFileTypes:true})) {
  const path = join(entry.parentPath, entry.name);
  const url = path.slice(folder.length).replaceAll('\\', '/');
  if (entry.isFile() && types[extname(url)] && /^\/(assets\/|_expo\/|favicon\.ico$)/.test(url)) {
    register(url, readFileSync(path), /[a-f0-9]{24,}/.test(url));
  }
}
const html = readFileSync(join(folder, 'index.html'), 'utf8').replace('</body>',
  '<script>if("serviceWorker" in navigator) navigator.serviceWorker.register("/atlas-worker.js").catch(()=>{});</script></body>');
register('/index.html', html);
const version = 'china-atlas-static-' + createHash('sha256').update(html).digest('hex').slice(0, 16);
const core = [...files.keys()].filter(path => path.endsWith('.js') || path === '/index.html');
const assets = [...files.keys()].filter(path => !path.endsWith('.mp4'));
function offlineWorker(cacheName, shell, publicPaths) {
  self.addEventListener('install', event => {
    event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(shell)));
  });
  self.addEventListener('activate', event => {
    event.waitUntil((async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith('china-atlas-static-') && key !== cacheName) await caches.delete(key);
      }
      await self.clients.claim();
    })());
  });
  self.addEventListener('fetch', event => {
    const req = event.request;
    const url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
    const navigation = req.mode === 'navigate';
    const path = navigation ? '/index.html' : url.pathname;
    if (!publicPaths.includes(path) || (!navigation && url.search)) return;
    event.respondWith((async () => {
      if (navigation) {
        try { return await fetch(req); } catch { /* cold start from the matching static shell */ }
      }
      const cache = await caches.open(cacheName);
      const cached = await cache.match(path);
      if (cached) return cached;
      const response = await fetch(req);
      if (!navigation && response.ok) await cache.put(path, response.clone()).catch(() => {});
      return response;
    })());
  });
}
register('/atlas-worker.js', '(' + offlineWorker.toString() + ')(' +
  [version, core, assets].map(item => JSON.stringify(item)).join(',') + ')');
export const server = createServer((req, res) => {
  const path = req.url.split('?')[0];
  if(path==='/api/sync' || path==='/api/plan' || path==='/api/plan/status') return chat(req,res,path).catch(()=>{
    if(!res.headersSent)res.writeHead(503);
    res.end();
  });
  const file = files.get(path) ?? (!extname(path) && !path.startsWith('/api/') && files.get('/index.html'));
  if (!file || !['GET', 'HEAD'].includes(req.method)) { res.writeHead(404); res.end(); return; }
  const br = file.br && /\bbr\b/.test(req.headers['accept-encoding'] ?? '');
  const body = br ? file.br : file.raw;
  res.writeHead(200, { 'Content-Type': file.type, 'Content-Length': body.length, 'Vary': 'Accept-Encoding',
    ...(br ? { 'Content-Encoding': 'br' } : {}), 'X-Content-Type-Options': 'nosniff',
    'Cache-Control': file.immutable ? 'public,max-age=31536000,immutable' : 'no-cache' });
  res.end(req.method === 'HEAD' ? undefined : body);
});
server.listen(port, '127.0.0.1', () => console.log('China Atlas http://127.0.0.1:' + port));
