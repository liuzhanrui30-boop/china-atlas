import {fail,randomKey,statement} from './access.mjs';
import {appleEvent,verifyAppleResponse} from './identity.mjs';
import {requireIdentity} from './identity-guard.mjs';

const issuer='https://appleid.apple.com';
const utf8=new TextEncoder();
const base64url=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const decode=value=>Uint8Array.from(atob(value.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
const part=value=>base64url(utf8.encode(JSON.stringify(value)));

async function clientSecret(env,client){
  const team=env.ATLAS_APPLE_TEAM_ID?.trim(),kid=env.ATLAS_APPLE_KEY_ID?.trim();
  const pem=env.ATLAS_APPLE_PRIVATE_KEY?.replaceAll('\\n','\n').trim();
  if(!team||!kid||!pem)throw Error('Apple unavailable');
  const raw=pem.replace('-----BEGIN PRIVATE KEY-----','').replace('-----END PRIVATE KEY-----','').replace(/\s/g,'');
  const key=await crypto.subtle.importKey('pkcs8',decode(raw),{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const iat=Math.floor(Date.now()/1000);
  const input=part({alg:'ES256',kid})+'.'+part({iss:team,iat,exp:iat+300,aud:issuer,sub:client});
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,utf8.encode(input));
  return input+'.'+base64url(new Uint8Array(signature));
}

function post(request,path,fields){
  return request(issuer+'/auth/'+path,{method:'POST',redirect:'error',credentials:'omit',cache:'no-store',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams(fields).toString(),
    signal:AbortSignal.timeout(5000)});
}

const purpose='china-atlas/apple-refresh/v1';
async function grantKey(env){
  const master=await crypto.subtle.importKey('raw',utf8.encode(env.ATLAS_IDENTITY_SECRET),'HKDF',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:utf8.encode('china-atlas'),info:utf8.encode(purpose)},
    master,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
const cipher=(iv,identity,home,client)=>({name:'AES-GCM',iv,tagLength:128,
  additionalData:utf8.encode(JSON.stringify([purpose,identity,home,client]))});

// Only called after signature, audience, nonce and atomic challenge consumption.
// A failed exchange never replaces a verified sign-in with a provider error.
export async function appleGrant(env,verified,home,code,request,link=false){
  const {identity,apple}=verified;
  if(!apple)return [];
  const {client,codeHash}=apple;
  let sealed=null;
  try{
    if(typeof code!=='string'||!code||code.length>4096)throw Error();
    if(codeHash!==undefined){
      const hash=await crypto.subtle.digest('SHA-256',utf8.encode(code));
      if(codeHash!==base64url(new Uint8Array(hash,0,16)))throw Error();
    }
    const response=await post(request,'token',{client_id:client,client_secret:await clientSecret(env,client),
      code,grant_type:'authorization_code'});
    if(response.status!==200)throw Error();
    const result=await response.json();
    if(typeof result.refresh_token!=='string'||!result.refresh_token||result.refresh_token.length>8192)throw Error();
    // An exchange for a different subject cannot authorize this row. When
    // the original proof lacks c_hash, require the signed response binding.
    if(result.id_token!==undefined||codeHash===undefined)await verifyAppleResponse(result.id_token,apple,request);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const encrypted=await crypto.subtle.encrypt(cipher(iv,identity,home,client),await grantKey(env),utf8.encode(result.refresh_token));
    sealed=base64url(iv)+'.'+base64url(new Uint8Array(encrypted));
  }catch{ /* The explicit null is used for manual removal on deletion. */ }
  // A link must follow a successful identity INSERT in the same batch.
  return [statement(env.DB,`INSERT INTO atlas_apple_tokens(identity,client,sealed)
    SELECT identity,?,? FROM atlas_identities WHERE identity=? AND home=? AND provider='apple' ${link?'AND changes()=1':''}
    ON CONFLICT(identity) DO UPDATE SET client=excluded.client,sealed=excluded.sealed`,client,sealed,identity,home)];
}

// Prepare and dispatch before deleting the row. Only local work is awaited.
// If the response is still outstanding, offer the same instructions as for
// failure. A Worker can finish the request after returning the deletion result.
export async function startAppleRevoke(env,home,request){
  const row=await statement(env.DB,`SELECT i.identity,t.client,t.sealed FROM atlas_identities i
    LEFT JOIN atlas_apple_tokens t ON t.identity=i.identity WHERE i.home=? AND i.provider='apple'`,home).first();
  if(!row)return;
  const progress={confirmed:false};
  if(!row.sealed)return progress;
  try{
    const [iv,ciphertext]=row.sealed.split('.');
    const opened=await crypto.subtle.decrypt(cipher(decode(iv),row.identity,home,row.client),await grantKey(env),decode(ciphertext));
    const secret=await clientSecret(env,row.client);
    const job=Promise.resolve(post(request,'revoke',{client_id:row.client,client_secret:secret,
      token:new TextDecoder('utf-8',{fatal:true}).decode(opened),token_type_hint:'refresh_token'}))
      .then(response=>{progress.confirmed=response.status===200}).catch(()=>{});
    env.defer?.(job);
  }catch{ /* A missing key, authentication failure or provider outage cannot block deletion. */ }
  return progress;
}

export async function appleNotifications({env,data,provider,json,url}){
  if(url.search||typeof data.payload!=='string')fail(400);
  await requireIdentity(env);
  const {type,identity,event}=await appleEvent(env,data.payload,provider);
  if(type==='email-enabled'||type==='email-disabled')return json({});
  const receipt=randomKey(),sql=(query,...args)=>statement(env.DB,query,...args);
  const fresh='EXISTS(SELECT 1 FROM atlas_apple_events WHERE event=? AND receipt=?)';
  await env.DB.batch([
    sql(`INSERT INTO atlas_apple_events(event,identity,receipt)
      SELECT ?,identity,? FROM atlas_identities WHERE identity=? AND provider='apple'
      ON CONFLICT(event) DO NOTHING`,event,receipt,identity),
    sql(`DELETE FROM atlas_sessions WHERE digest IN
      (SELECT digest FROM atlas_apple_sessions WHERE identity=?) AND ${fresh}`,identity,event,receipt),
    sql(`UPDATE atlas_apple_tokens SET sealed=NULL WHERE identity=? AND ${fresh}`,identity,event,receipt)
  ]);
  return json({});
}
