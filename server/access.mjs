const encoder = new TextEncoder();
const hex = bytes => Array.from(bytes, x=>x.toString(16).padStart(2,'0')).join('');
export const randomKey = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text))));
export const valid = value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
export const day = 86400000;
export const fail = (status,code) => {throw Object.assign(new Error(code||'Request refused'),{status,code})};
export const statement = (db,sql,...params)=>db.prepare(sql).bind(...params);

export async function keyed(env,...parts) {
  const key=await crypto.subtle.importKey('raw',encoder.encode(env.ATLAS_IDENTITY_SECRET),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(JSON.stringify(parts)))));
}

export async function quota(db,bucket,size,limit) {
  const period=Math.floor(Date.now()/size)*size;
  const result=await statement(db,`INSERT INTO atlas_limits VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET period=excluded.period,
    used=CASE WHEN period=excluded.period THEN used+1 ELSE 1 END
    WHERE period<>excluded.period OR used<?`,bucket,period,limit).run();
  return result.meta.changes===1;
}

export async function authenticate(db,token) {
  if(!valid(token))fail(401);
  const id=await digest(token);
  const row=await statement(db,`SELECT home,room,0 AS temporary FROM atlas_travelers WHERE digest=?
    UNION ALL SELECT t.home,t.room,1 AS temporary FROM atlas_sessions s JOIN atlas_travelers t ON s.home=t.home
    WHERE s.digest=? AND s.expires>?`,id,id,Date.now()).first();
  if(!row)fail(401);
  return row;
}

// Installation identifiers are a secondary abuse signal, never a credential.
// Older key clients share a tighter bucket at their address when they omit it.
export const validDevice=value=>typeof value==='string'&&/^[-a-zA-Z0-9_]{16,128}$/.test(value);
export async function deviceBucket(device,client) {
  if(device===undefined)return 'legacy:'+client;
  if(!validDevice(device))fail(400);
  return digest('device|'+Math.floor(Date.now()/day)+'|'+device);
}

export async function limitSignup(db,client,device) {
  const bucket=await deviceBucket(device,client);
  if(!await quota(db,'signup:'+client,3600000,10) ||
     !await quota(db,'new-device:'+bucket,day,4) ||
     !await quota(db,'signups',60000,150))fail(429,'signup_limit');
  await statement(db,'DELETE FROM atlas_limits WHERE bucket IN (SELECT bucket FROM atlas_limits WHERE period<? LIMIT 100)',Date.now()-2*day).run();
}
