import {rememberDeletion} from './archive-protection.mjs';
// The receipt is the only capability for public read/delete. Never send it in the URL.
const retention = 30 * 86400000;
const categories = new Set(['help','correction','privacy','suggestion','trip-review','group','offline']);
const clean = value => typeof value === 'string' ? value.trim() : '';
import {reasons} from '../src/reports.ts';
import {looksPrivate as sensitive} from '../src/privacy.ts';

export async function purge(db) {
  return db.prepare('DELETE FROM atlas_feedback WHERE id IN (SELECT id FROM atlas_feedback WHERE created<=? LIMIT 200)')
    .bind(Date.now()-retention).run();
}

export async function feedback(db, data, client, { randomKey, valid, digest, quota, fail, env }) {
  const {action,receipt,reason}=data;
  let category=data.category, message=clean(data.message);
  await purge(db);
  const reporting='reason' in data||'answer' in data||'media' in data;
  if (reporting || action==='create') {
    if (reporting) {
      // A separate two-field contract keeps transcripts and credentials out of the inbox.
      if (Object.keys(data).length!==2 || !reasons.includes(reason)) fail(400);
      if ('answer' in data) {
        if (!clean(data.answer) || data.answer.length>4800 || sensitive(data.answer)) fail(400);
        category='answer';
        message=reason+'\n'+data.answer;
      } else {
        if (typeof data.media!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(data.media)) fail(400);
        category='media';
        message=reason+'\n'+data.media;
      }
    } else if (!categories.has(category) || message.length<5 || message.length>1500 || sensitive(message) || data.consent!==true) fail(400);
    if (!await quota(db,'feedback:'+client,3600000,6) || !await quota(db,'inbox',60000,30)) fail(429);
    const ticket=randomKey(),created=Date.now();
    const saved=await db.prepare('INSERT INTO atlas_feedback(id,receipt_hash,category,message,created) VALUES(?,?,?,?,?)')
      .bind(crypto.randomUUID(),await digest(ticket),category,message,created).run();
    if(!(saved.meta.changes>0))fail(503);
    return {receipt:ticket,expires:created+retention};
  }
  if (!valid(receipt)) fail(400);
  const key=await digest(receipt);
  if (action==='read') {
    const row=await db.prepare('SELECT category,message,created,reply,answered FROM atlas_feedback WHERE receipt_hash=? AND created>?')
      .bind(key,Date.now()-retention).first();
    if (!row) fail(404);
    return {...row,expires:row.created+retention};
  }
  if (action==='delete') {
    const row=await db.prepare('SELECT id FROM atlas_feedback WHERE receipt_hash=?').bind(key).first();
    if(row)await rememberDeletion(env,{kind:'feedback',id:row.id});
    const result=await db.prepare('DELETE FROM atlas_feedback WHERE receipt_hash=?').bind(key).run();
    if (!result.meta.changes) fail(404);
    return {deleted:true};
  }
  fail(400);
}

// Only called after the worker's owner check, origin and custom-header checks.
export async function manageFeedback(db, data, env) {
  await purge(db);
  if (data?.action==='list') {
    const filter=data.pending===true?' AND answered IS NULL':'';
    const cursor=typeof data.before==='number' && Number.isSafeInteger(data.before) ? data.before : Number.MAX_SAFE_INTEGER;
    const afterId=clean(data.afterId).slice(0,36);
    const rows=await db.prepare('SELECT id,category,created,message,reply,answered FROM atlas_feedback WHERE created>? AND (created<? OR (created=? AND id>?))'+filter+' ORDER BY created DESC,id LIMIT 51')
      .bind(Date.now()-retention,cursor,cursor,afterId).all();
    const counts=await db.prepare('SELECT category,COUNT(*) AS total,COUNT(*)-COUNT(answered) AS pending FROM atlas_feedback WHERE created>? GROUP BY category')
      .bind(Date.now()-retention).all();
    return {rows:rows.results.slice(0,50),more:rows.results.length>50,counts:counts.results};
  }
  if (typeof data?.id!=='string'|| !/^[a-f\d-]{36}$/.test(data.id)) return;
  if (data.action==='delete') {
    await rememberDeletion(env,{kind:'feedback',id:data.id});
    const change=await db.prepare('DELETE FROM atlas_feedback WHERE id=?').bind(data.id).run();
    return change.meta.changes ? {deleted:true} : undefined;
  }
  if (data.action==='reply') {
    const reply=clean(data.reply);
    if (!reply || reply.length>1500 || sensitive(reply)) return;
    const change=await db.prepare('UPDATE atlas_feedback SET reply=?,answered=? WHERE id=? AND created>?')
      .bind(reply,Date.now(),data.id,Date.now()-retention).run();
    return change.meta.changes ? {answered:true} : undefined;
  }
}
