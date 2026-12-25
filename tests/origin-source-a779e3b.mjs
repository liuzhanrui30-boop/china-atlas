// origin/source a779e3b (0.9.0), server/cloud.mjs and server/support.mjs.
// Retain the old SQL, authentication and response shapes for migration tests
// without requiring a remote ref. Only the validators use the shared modules.
import {canonicalTeamCode} from '../src/teamRoute.ts';
import {places} from '../src/catalog.ts';

const hex = bytes => Array.from(bytes, x=>x.toString(16).padStart(2,'0')).join('');
const randomKey = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))));
const valid = value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
const day = 86400000;
const fail = status => {throw Object.assign(new Error('Request refused'),{status})};
const statement = (db,sql,...params)=>db.prepare(sql).bind(...params);
async function quota(db,bucket,size,limit) {
  const period=Math.floor(Date.now()/size)*size;
  const result=await statement(db,`INSERT INTO atlas_limits VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET period=excluded.period,
    used=CASE WHEN period=excluded.period THEN used+1 ELSE 1 END
    WHERE period<>excluded.period OR used<?`,bucket,period,limit).run();
  return result.meta.changes===1;
}
async function authenticate(db,token) {
  if(!valid(token))fail(401);
  const id=await digest(token);
  const row=await statement(db,'SELECT home,room FROM atlas_travelers WHERE digest=?',id).first();
  if(!row)fail(401);
  return row;
}
export async function sync(db,data,client) {
  const {action,token,invite,revision,code}=data;
  const sql=(query,...params)=>statement(db,query,...params);
  if(action==='create'){
    if(!await quota(db,'signup:'+client,3600000,25) || !await quota(db,'signups',60000,150))fail(429);
    const key=randomKey(),home=crypto.randomUUID();
    await db.batch([
      sql('DELETE FROM atlas_limits WHERE bucket IN (SELECT bucket FROM atlas_limits WHERE period<? LIMIT 100)',Date.now()-2*day),
      sql('INSERT INTO atlas_travelers(digest,home,room) VALUES(?,?,?)',await digest(key),home,home)
    ]);
    return {token:key,room:home,owner:true,revision:0,code:null};
  }
  const {home,room}=await authenticate(db,token);
  switch(action){
    case 'read': break;
    case 'invite': {
      const fresh=randomKey();
      const result=await sql('UPDATE atlas_travelers SET invitation=?,expires=? WHERE home=? AND room=home',await digest(fresh),Date.now()+day,home).run();
      if(!result.meta.changes)fail(403);
      return {invite:fresh};
    }
    case 'join': {
      if(!valid(invite))fail(400);
      const hash=await digest(invite);
      // Both statements run in one D1 transaction. Only the winning member consumes the invitation.
      const [joined]=await db.batch([
        sql(`UPDATE atlas_travelers SET room=(SELECT home FROM atlas_travelers WHERE invitation=?),
             invitation=NULL,expires=NULL WHERE home=? AND room=home AND EXISTS
             (SELECT 1 FROM atlas_travelers WHERE invitation=? AND expires>? AND room=home AND home<>?)`,
             hash,home,hash,Date.now(),home),
        sql('UPDATE atlas_travelers SET invitation=NULL,expires=NULL WHERE invitation=? AND home=(SELECT room FROM atlas_travelers WHERE home=?) AND home<>?',hash,home,home)
      ]);
      if(!joined.meta.changes)fail(400);
      break;
    }
    case 'push': {
      const payload=canonicalTeamCode(code,places);
      if(!payload||!Number.isSafeInteger(revision)||revision<0)fail(400);
      if(data.room!==room)fail(409);
      const updated=await sql(`UPDATE atlas_travelers SET code=?,revision=revision+1 WHERE home=? AND revision=?
        AND EXISTS(SELECT 1 FROM atlas_travelers WHERE home=? AND room=?)`,payload,room,revision,home,room).run();
      if(!updated.meta.changes)fail(409);
      break;
    }
    default:fail(400);
  }
  const snapshot=await sql(`SELECT t.home AS room,t.code,t.revision,
    (SELECT COUNT(*) FROM atlas_travelers p WHERE p.room=t.home) AS members FROM atlas_travelers m
    JOIN atlas_travelers t ON t.home=m.room WHERE m.home=?`,home).first();
  if(!snapshot)fail(401);
  return {...snapshot,owner:snapshot.room===home};
}

const retention = 30 * 86400000;
const categories = new Set(['help','correction','privacy','suggestion','trip-review','group','offline']);
const clean = value => typeof value === 'string' ? value.trim() : '';
import {looksPrivate as sensitive} from '../src/privacy.ts';

export async function purge(db) {
  return db.prepare('DELETE FROM atlas_feedback WHERE id IN (SELECT id FROM atlas_feedback WHERE created<=? LIMIT 200)')
    .bind(Date.now()-retention).run();
}

export async function feedback(db, data, client) {
  const {action,category,receipt}=data;
  const message=clean(data.message);
  await purge(db);
  if (action==='create') {
    if (!categories.has(category) || message.length<5 || message.length>1500 || sensitive(message) || data.consent!==true) fail(400);
    if (!await quota(db,'feedback:'+client,3600000,6) || !await quota(db,'inbox',60000,30)) fail(429);
    const ticket=randomKey(),created=Date.now();
    await db.prepare('INSERT INTO atlas_feedback(id,receipt_hash,category,message,created) VALUES(?,?,?,?,?)')
      .bind(crypto.randomUUID(),await digest(ticket),category,message,created).run();
    return {receipt:ticket,expires:created+retention};
  }
  fail(400);
}
