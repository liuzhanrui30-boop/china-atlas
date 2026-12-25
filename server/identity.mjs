import {day,deviceBucket,digest,fail,keyed,positive,quota,randomKey,statement,valid} from './access.mjs';

const issuers={
  google:{names:['accounts.google.com','https://accounts.google.com'],keys:'https://www.googleapis.com/oauth2/v3/certs'},
  apple:{names:['https://appleid.apple.com'],keys:'https://appleid.apple.com/auth/keys'}
};
const clients=(env,provider)=>String(env[provider==='google'?'ATLAS_GOOGLE_CLIENT_ID':'ATLAS_APPLE_CLIENT_ID']||'')
  .split(',').map(value=>value.trim()).filter(Boolean);
export function iosGoogle(env){
  const id=env.ATLAS_GOOGLE_IOS_CLIENT_ID?.trim();
  return id&&/^[a-z0-9-]+\.apps\.googleusercontent\.com$/.test(id)?id:'';
}
const challengeKind=data=>data.provider==='google'&&data.platform==='ios'?'google-ios':data.provider;
export function signInMethods(env) {
  const ready=typeof env.ATLAS_IDENTITY_SECRET==='string'&&env.ATLAS_IDENTITY_SECRET.trim().length>=32;
  return {
    google:ready&&(clients(env,'google').length>0||!!iosGoogle(env)),
    apple:ready&&clients(env,'apple').length>0,
    email:ready&&env.ATLAS_EMAIL_SIGN_IN==='1'&&typeof env.ATLAS_MAILER?.send==='function'
  };
}

// The web page needs one public web audience, never the server's other settings.
export function deletionMethods(env) {
  const methods=signInMethods(env);
  const ids=clients(env,'google');
  const web=env.ATLAS_GOOGLE_WEB_CLIENT_ID?.trim()||ids[0];
  return {email:methods.email,googleClientId:methods.google&&ids.includes(web)?web:null};
}

// Only a server-selected issuer can supply signing keys. Never use a token's
// jku, x5u or embedded key, or follow a redirect. Bound refreshes on unknown kid.
const caches=new WeakMap();
async function signingKey(provider,kid,request) {
  let cache=caches.get(request);
  if(!cache){cache=new Map();caches.set(request,cache)}
  const now=Date.now();
  let entry=cache.get(provider);
  if(!entry||entry.expires<=now||(!entry.keys?.some(k=>k.kid===kid)&&now-entry.fetched>=60000)){
    entry={fetched:now,expires:now+3600000};
    cache.set(provider,entry);
    entry.loading=(async()=>{
      const response=await request(issuers[provider].keys,{redirect:'error',signal:AbortSignal.timeout(5000)});
      if(!response.ok)throw Error('Keys unavailable');
      const {keys}=await response.json();
      if(!Array.isArray(keys)||!keys.length||keys.length>64)throw Error('Invalid key set');
      entry.keys=keys.filter(k=>k?.kty==='RSA'&&(!k.use||k.use==='sig')&&(!k.alg||k.alg==='RS256'));
    })();
  }
  try{await entry.loading}catch{entry.expires=entry.fetched+10000;fail(503)}
  const key=entry.keys.find(k=>k.kid===kid);
  if(!key)fail(401);
  return crypto.subtle.importKey('jwk',key,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['verify']);
}

function bytes(segment) {
  if(!/^[a-zA-Z0-9_-]+$/.test(segment))fail(401);
  const raw=atob(segment.replaceAll('-','+').replaceAll('_','/'));
  return Uint8Array.from(raw,ch=>ch.charCodeAt(0));
}
const decode=part=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes(part)));
async function signedClaims(provider,idToken,request,notification=false) {
  try{
    if(typeof idToken!=='string'||idToken.length>12000)fail(401);
    const parts=idToken.split('.');
    if(parts.length!==3)fail(401);
    const [header,payload,signature]=parts;
    const {alg,kid,crit}=decode(header);
    if(alg!=='RS256'||crit!==undefined||typeof kid!=='string'||!kid||kid.length>256)fail(401);
    const key=await signingKey(provider,kid,request);
    const signed=new TextEncoder().encode(header+'.'+payload);
    if(!await crypto.subtle.verify('RSASSA-PKCS1-v1_5',key,bytes(signature),signed))fail(401);
    const claims=decode(payload);
    const {iss,exp,nbf,iat,sub}=claims;
    const now=Date.now()/1000;
    if(!issuers[provider].names.includes(iss)||
       ((!notification||exp!==undefined)&&(!Number.isSafeInteger(exp)||exp<=now))||
       (nbf!==undefined&&(!Number.isSafeInteger(nbf)||nbf>now))||
       (iat!==undefined&&(!Number.isSafeInteger(iat)||iat>now+(provider==='apple'?300:60)||iat>=exp))||
       (!notification&&(typeof sub!=='string'||!sub.trim()||sub.length>255)))fail(401);
    return claims;
  }catch(error){fail(error.status===503?503:401)}
}

export async function appleEvent(env,payload,request){
  const {aud,iat,jti,events}=await signedClaims('apple',payload,request,true);
  if(!clients(env,'apple').includes(aud)||!Number.isSafeInteger(iat)||iat<=0||
    typeof jti!=='string'||!jti.trim()||jti.length>256)fail(401);
  let event=events;
  if(typeof events==='string')try{event=JSON.parse(events)}catch{fail(400)}
  const {type,sub,event_time}=event??{};
  if(!['consent-revoked','account-deleted','account-delete','email-disabled','email-enabled'].includes(type)||
    typeof sub!=='string'||!sub.trim()||sub.length>255||!Number.isSafeInteger(event_time)||event_time<=0)fail(400);
  return {type,identity:await keyed(env,'apple',sub),event:await keyed(env,'apple-event',aud,jti)};
}

export async function verifyAppleResponse(token,proof,request){
  const claims=await signedClaims('apple',token,request);
  if(claims.aud!==proof.client||claims.sub!==proof.sub||
    (claims.nonce!==undefined&&claims.nonce!==proof.nonce))fail(401);
}

async function subject(env,data,request) {
  const {provider,idToken,nonce}=data;
  const claims=await signedClaims(provider,idToken,request);
  const ios=challengeKind(data)==='google-ios';
  const allowed=ios?[iosGoogle(env)].filter(Boolean):clients(env,provider);
  const audiences=Array.isArray(claims.aud)?claims.aud:[claims.aud];
  if(!audiences.some(id=>allowed.includes(id))||!audiences.every(id=>typeof id==='string')||
     ((audiences.length>1||claims.azp!==undefined)&&!allowed.includes(claims.azp))||
     claims.nonce!==nonce)fail(401);
  if(ios&&(audiences.length!==1||claims.aud!==iosGoogle(env)))fail(401);
  return {identity:await keyed(env,provider,claims.sub),...provider==='apple'?{
    apple:{client:audiences.find(id=>allowed.includes(id)),sub:claims.sub,nonce,codeHash:claims.c_hash}
  }:{}};
}

// Pub/Sub authenticates a service account with an audience specific to the
// push endpoint. A Google sign-in token for an app client is not a push token.
export async function verifyPush(authorization,audience,sender,request) {
  const token=/^Bearer ([^\s]+)$/i.exec(authorization??'')?.[1];
  if(!token||!audience||!sender)fail(401);
  const claims=await signedClaims('google',token,request);
  if(claims.aud!==audience||claims.email!==sender||claims.email_verified!==true||
    !Number.isSafeInteger(claims.iat)||claims.exp-claims.iat>3660)fail(401);
}

function emailAddress(value) {
  if(typeof value!=='string')fail(400);
  const email=value.trim().toLowerCase();
  if(email.length>254||!/^[^\s@<>(),;:"\\\[\]\x00-\x1f]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email))fail(400);
  return email;
}
function emailCode() {
  let n;
  do {n=crypto.getRandomValues(new Uint32Array(1))[0]} while(n>=4294000000);
  return String(n%1000000).padStart(6,'0');
}

export async function challenge(env,data,home,client) {
  const {provider}=data,db=env.DB;
  if(provider==='google'&&!(challengeKind(data)==='google-ios'?iosGoogle(env):clients(env,'google').length))fail(503);
  const device=await deviceBucket(data.device,client);
  if(!await quota(db,'challenge-device:'+device,600000,15)||
     !await quota(db,'challenge:'+client,600000,positive(env.ATLAS_CHALLENGES_PER_ADDRESS_10_MIN,600)))fail(429);
  const nonce=randomKey(),id=await digest(nonce),expires=Date.now()+600000;
  const sql=(query,...args)=>statement(db,query,...args);
  await db.batch([
    sql('DELETE FROM atlas_challenges WHERE rowid IN (SELECT rowid FROM atlas_challenges WHERE expires<=? LIMIT 100)',Date.now()),
    sql('DELETE FROM atlas_sessions WHERE rowid IN (SELECT rowid FROM atlas_sessions WHERE expires<=? LIMIT 100)',Date.now()),
    sql('DELETE FROM atlas_limits WHERE bucket IN (SELECT bucket FROM atlas_limits WHERE period<? LIMIT 100)',Date.now()-2*day)
  ]);
  if(provider!=='email'){
    await sql('INSERT INTO atlas_challenges(digest,provider,link_home,expires) VALUES(?,?,?,?)',id,challengeKind(data),home,expires).run();
    return {nonce};
  }
  const email=emailAddress(data.email),identity=await keyed(env,'email',email);
  if(!await quota(db,'mail:'+identity,3600000,4)||!await quota(db,'mail-device:'+device,3600000,8)||
     !await quota(db,'mail-address:'+client,3600000,positive(env.ATLAS_EMAILS_PER_ADDRESS_HOUR,120))||!await quota(db,'mail',60000,100))fail(429);
  const code=emailCode(),proof=await keyed(env,'code',id,identity,code);
  // Resending replaces the previous challenge. Store neither the address nor the code.
  await sql(`INSERT OR REPLACE INTO atlas_challenges(digest,provider,link_home,identity,proof,expires)
    VALUES(?,?,?,?,?,?)`,id,provider,home,identity,proof,expires).run();
  try {
    // Owner-supplied mail adapter. Disabled until configured. Never echo or log a code.
    await env.ATLAS_MAILER.send({to:email,code,language:data.language==='zh'?'zh':'en',expires,idempotencyKey:'atlas-code-'+id});
  }catch{
    await sql('DELETE FROM atlas_challenges WHERE digest=?',id).run();
    fail(503);
  }
  return {nonce};
}

export async function verifyIdentity(env,data,home,request) {
  const {provider,nonce}=data;
  if(!valid(nonce))fail(401);
  const id=await digest(nonce),sql=(query,...args)=>statement(env.DB,query,...args);
  const match='digest=? AND provider=? AND link_home IS ? AND expires>? AND attempts<5';
  const params=()=>[id,challengeKind(data),home,Date.now()];
  if(provider==='email'){
    const identity=await keyed(env,'email',emailAddress(data.email));
    const code=typeof data.code==='string'&&/^\d{6}$/.test(data.code)?data.code:'';
    const proof=await keyed(env,'code',id,identity,code);
    // A correct attempt atomically exhausts the challenge, even with concurrent submissions.
    const row=await sql(`UPDATE atlas_challenges SET attempts=CASE WHEN proof=? THEN 5 ELSE attempts+1 END
      WHERE ${match} RETURNING proof=? AS accepted`,proof,...params(),proof).first();
    if(!row?.accepted)fail(401);
    await sql('DELETE FROM atlas_challenges WHERE digest=?',id).run();
    return {identity};
  }
  if(!await sql('SELECT 1 FROM atlas_challenges WHERE '+match,...params()).first())fail(401);
  const verified=await subject(env,data,request);
  const used=await sql('DELETE FROM atlas_challenges WHERE '+match,...params()).run();
  if(!used.meta.changes)fail(401);
  return verified;
}
