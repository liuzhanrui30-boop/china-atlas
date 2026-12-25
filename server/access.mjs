const encoder = new TextEncoder();
const hex = bytes => Array.from(bytes, x=>x.toString(16).padStart(2,'0')).join('');
export const randomKey = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export const digest = async text => hex(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text))));
export const valid = value => typeof value==='string' && /^[a-f0-9]{64}$/.test(value);
export const day = 86400000;
export const fail = (status,code) => {throw Object.assign(new Error(code||'Request refused'),{status,code})};
export const statement = (db,sql,...params)=>db.prepare(sql).bind(...params);

export const keyed=(env,...parts)=>signParts(env.ATLAS_IDENTITY_SECRET,...parts);
export async function signParts(secret,...parts) {
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),
    {name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(JSON.stringify(parts)))));
}

export function positive(value,fallback) {
  const number=Number(value??fallback);
  if(!Number.isSafeInteger(number)||number<1)fail(503);
  return number;
}

// Canonicalize compressed forms and IPv4-mapped sockets before grouping IPv6.
// Only the edge or the Node socket supplies this value, never forwarding lists.
export function network(address) {
  if(!address||address==='shared')return 'shared';
  try{
    if(!address.includes(':'))return new URL('http://'+address).hostname;
    const ip=new URL('http://['+address.split('%')[0]+']').hostname.slice(1,-1);
    const [left,right]=ip.split('::');
    const head=left?left.split(':'):[],tail=right?right.split(':'):[];
    const words=[...head,...Array(8-head.length-tail.length).fill('0'),...tail];
    if(words.slice(0,6).join(':')==='0:0:0:0:0:ffff'){
      return words.slice(6).flatMap(word=>[parseInt(word,16)>>8,parseInt(word,16)&255]).join('.');
    }
    return words.slice(0,4).join(':')+'::/64';
  }catch{return 'shared'}
}

export async function addressBucket(env,request) {
  const parts=['network',Math.floor(Date.now()/day),network(request.headers.get('CF-Connecting-IP'))];
  return typeof env.ATLAS_IDENTITY_SECRET==='string'&&env.ATLAS_IDENTITY_SECRET.trim().length>=32?keyed(env,...parts):digest(JSON.stringify(parts));
}

export async function quota(db,bucket,size,limit) {
  const period=Math.floor(Date.now()/size)*size;
  const result=await statement(db,`INSERT INTO atlas_limits VALUES (?, ?, 1)
    ON CONFLICT(bucket) DO UPDATE SET period=excluded.period,
    used=CASE WHEN period=excluded.period THEN used+1 ELSE 1 END
    WHERE period<excluded.period OR (period=excluded.period AND used<?)`,bucket,period,limit).run();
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

export async function limitSignup(env,client,device) {
  const db=env.DB,bucket=await deviceBucket(device,client);
  const limit=positive(env.ATLAS_SIGNUPS_PER_ADDRESS_HOUR,60);
  if(!await quota(db,'new-device:'+bucket,day,4) ||
     !await quota(db,'signup:'+client,3600000,limit) ||
     !await quota(db,'signups',60000,150))fail(429,'signup_limit');
  await statement(db,'DELETE FROM atlas_limits WHERE bucket IN (SELECT bucket FROM atlas_limits WHERE period<? LIMIT 100)',Date.now()-2*day).run();
}

// Optional retry token for metered operations. Claim before the first charge.
// A retry receives 409, never an earlier answer or a second provider call.
export async function claimRequest(db,feature,subject,id){
  if(id===undefined)return;
  if(typeof id!=='string'||!/^[a-f0-9]{32}$/.test(id))fail(400);
  const key='retry:'+await digest(JSON.stringify([feature,subject,id]));
  const result=await statement(db,`INSERT INTO atlas_limits(bucket,period,used) VALUES(?,?,1)
    ON CONFLICT(bucket) DO UPDATE SET period=excluded.period WHERE period<excluded.period-?`,
    key,Date.now(),2*day).run();
  if(!result.meta.changes)fail(409);
}
