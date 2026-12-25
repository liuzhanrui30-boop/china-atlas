import {archiveFolder} from '../deploy/archive-folder.mjs';
import {rememberDeletion} from './archive-protection.mjs';
import http from 'node:http';
import {allowedOrigin} from '../src/hosting.js';
import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { rename, unlink } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { preparePreview, previewAccess, previewEnabled, sendFile, servePreview, submitPreview, translatePreview } from './preview.mjs';

const data = path.resolve(process.env.ATLAS_MEDIA_DIR || '.atlas-media');
mkdirSync(data, { recursive: true });
const db = new DatabaseSync(path.join(data, 'media.sqlite'));
db.exec('PRAGMA busy_timeout=3000');
db.exec('CREATE TABLE IF NOT EXISTS media(id TEXT PRIMARY KEY, city TEXT, author TEXT, title TEXT, kind TEXT, mime TEXT, created TEXT)');
preparePreview(db);
const select = db.prepare('SELECT id, city, author, title, kind, created FROM media ORDER BY rowid DESC LIMIT 1000');
const lookup = db.prepare('SELECT mime FROM media WHERE id=?');
const insert = db.prepare('INSERT INTO media(id,city,author,title,kind,mime,created) VALUES (?,?,?,?,?,?,?)');
const adminPort = Number(process.env.ATLAS_ADMIN_PORT || 8788);
const publicPort = Number(process.env.ATLAS_MEDIA_PORT || 8787);
function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control':res.getHeader?.('Cache-Control')??'no-store' });
  res.end(JSON.stringify(obj));
}
async function publicRead(req,res,url) {
  res.setHeader('X-Content-Type-Options','nosniff');
  const origin=req.headers.origin??null;
  const scheme=req.headers['x-forwarded-proto']==='https'?'https':'http';
  const own=new URL(scheme+'://'+req.headers.host);
  if(!allowedOrigin(origin,own,process.env))return json(res,403,{});
  res.setHeader('Vary','Origin');
  if(origin)res.setHeader('Access-Control-Allow-Origin',origin);
  if (url.pathname === '/api/media') return json(res,200,select.all());
  const id = /^\/media\/([a-f0-9-]{36})$/.exec(url.pathname)?.[1];
  const record = id && lookup.get(id);
  if (!record) return json(res,404,{error:'Not found'});
  await sendFile(req,res,path.join(data,id),record.mime);
}
function detect(b) {
  if(b.subarray(0,3).equals(Buffer.from([255,216,255]))) return ['photo','image/jpeg'];
  if(b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return ['photo','image/png'];
  if(b.length>=12 && b.toString('ascii',4,8)==='ftyp' && /^(isom|iso[2-9]|mp4[12]|avc1|M4V )$/.test(b.toString('ascii',8,12))) return ['video','video/mp4'];
}
async function upload(req,res,url) {
  const fields=['city','author','title'].map(k=>url.searchParams.get(k)?.trim());
  if(fields.some(v=>!v || v.length>160) || url.searchParams.get('permission')!=='yes') return json(res,400,{error:'请填写城市、作者、标题并确认展示授权。'});
  const id=randomUUID(), file=path.join(data,id), temp=file+'.partial';
  let size=0, head=Buffer.alloc(0);
  const limit=64*1024*1024;
  if(Number(req.headers['content-length'])>limit) return json(res,413,{error:'文件须小于 64 MB。'});
  try {
    await pipeline(req,new Transform({transform(chunk,_,done){
      size+=chunk.length;
      if(size>limit) return done(new Error('too large'));
      if(head.length<16) head=Buffer.concat([head,chunk.subarray(0,16-head.length)]);
      done(null,chunk);
    }}),createWriteStream(temp,{flags:'wx'}));
    const type=detect(head);
    if(!type) return json(res,415,{error:'请选择 JPEG、PNG 或 MP4 视频。'});
    await rename(temp,file);
    try { insert.run(id,...fields,...type,new Date().toISOString()); }
    catch(error) { await unlink(file); throw error; }
    json(res,201,{id});
  } finally { await unlink(temp).catch(()=>{}); }
}
async function journal(kind,id){
  if(process.env.ATLAS_ARCHIVE_DIR)await rememberDeletion({ARCHIVES:await archiveFolder(process.env.ATLAS_ARCHIVE_DIR),
    ATLAS_ARCHIVE_KEY:process.env.ATLAS_ARCHIVE_KEY,ATLAS_IDENTITY_SECRET:process.env.ATLAS_IDENTITY_SECRET},{kind,id});
}
const adminPage = readFileSync(new URL('./admin.html',import.meta.url));
function handler(admin) {
  return async (req,res) => {
    try {
      const url=new URL(req.url,'http://localhost');
      res.setHeader('X-Content-Type-Options','nosniff');
      const planner=previewEnabled||process.env.ATLAS_ENABLE_PLANNER==='1';
      const push=url.pathname==='/api/membership/apple/notifications'||url.pathname==='/api/membership/play/notifications'||url.pathname==='/api/apple/notifications';
      if(!admin && previewEnabled && !push && !previewAccess(req,res,url))return json(res,404,{error:'Open your China Atlas invitation link.'});
      const accountRoute=url.pathname==='/api/sync'||url.pathname==='/api/backup'||url.pathname==='/api/membership/apple'||url.pathname==='/api/membership/play'||push;
      const reference=planner&&(['/api/weather','/api/rates'].includes(url.pathname)||
        (url.pathname==='/api/guide'&&!(previewEnabled&&process.env.ATLAS_CONTENT_FILE)));
      if(!admin && (reference || ['/api/health','/api/diagnostics','/api/support','/api/support/agency'].includes(url.pathname) || (accountRoute && (planner||process.env.ATLAS_ENABLE_SYNC==='1')) ||
        (planner && ['/api/plan','/api/plan/status','/api/language','/api/sign'].includes(url.pathname)))){
        const {localRequest}=await import('./sync.mjs');
        return await localRequest(req,res,db,json,Object.assign(Object.create(process.env),{ATLAS_MEDIA_DIR:data}));
      }
      if(!admin && previewEnabled) {
        if (req.method==='POST' && url.pathname==='/api/preview-inbox') return await submitPreview(req,res,db,json);
        if (req.method==='POST' && url.pathname==='/api/translate') return await translatePreview(req,res,json);
        if (req.method==='GET' && url.pathname==='/api/guide') {
          const file = process.env.ATLAS_CONTENT_FILE;
          return json(res,200,file ? JSON.parse(readFileSync(file,'utf8')) : {schema:1,version:'2026-12-10.001',places:{}});
        }
        if (await servePreview(req,res,url)) return;
      }
      if(admin) {
        const hosts=['localhost:'+adminPort,'127.0.0.1:'+adminPort];
        if(!hosts.includes(req.headers.host)||!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress)) return json(res,403,{error:'Local access only'});
        res.setHeader('X-Frame-Options','DENY');
        if(req.method==='GET' && url.pathname==='/') {res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});return res.end(adminPage);}
        if(req.method==='GET' && url.pathname==='/manage/overview') {
          const {localOverview}=await import('./sync.mjs');
          return json(res,200,await localOverview(db));
        }
        if(req.method==='GET' && url.pathname==='/api/inbox') return json(res,200,db.prepare('SELECT * FROM inbox ORDER BY rowid DESC LIMIT 500').all());
        if(req.method==='POST') {
          if(req.headers.origin!=='http://'+req.headers.host || req.headers['x-atlas-admin']!=='1') return json(res,403,{error:'Invalid origin'});
          if(url.pathname==='/manage/support'){
            const {localSupport}=await import('./sync.mjs');
            return await localSupport(req,res,db,json);
          }
          if(url.pathname==='/api/media') return await upload(req,res,url);
          const messageId=/^\/inbox\/([a-f0-9-]{36})$/.exec(url.pathname)?.[1];
          if(messageId) {
            await journal('inbox',messageId);
            db.prepare('DELETE FROM inbox WHERE id=?').run(messageId);
            return json(res,200,{removed:true});
          }
          const id=/^\/unpublish\/([a-f0-9-]{36})$/.exec(url.pathname)?.[1];
          if(id && lookup.get(id)) {await journal('media',id);db.prepare('DELETE FROM media WHERE id=?').run(id);await unlink(path.join(data,id));return json(res,200,{removed:true});}
        }
      }
      if(req.method==='GET'||req.method==='HEAD') return await publicRead(req,res,url);
      json(res,405,{error:'Method not allowed'});
    } catch { if(!res.headersSent && !res.destroyed) json(res,500,{error:'请求未完成，请重试。'}); }
  };
}
http.createServer(handler(false)).listen(publicPort,process.env.ATLAS_MEDIA_HOST || '127.0.0.1');
http.createServer(handler(true)).listen(adminPort,process.env.ATLAS_ADMIN_HOST || '127.0.0.1');
console.log('Gallery API on port '+publicPort+'; local editor at http://localhost:'+adminPort);
