import {day,fail,keyed,statement} from './access.mjs';

// The only persistent retry key is the primary key of the hold/slot. Scope
// it to one authenticated owner (or one device), operation and deployment.
// Preserve the full opaque key of older builds, including any date prefix,
// so their existing holds still match. Only server time governs expiry.
const lifetime=2*day;
export async function attempt(env,feature,owner,requestId){
  if(requestId===undefined)return {id:crypto.randomUUID()};
  if(typeof requestId!=='string'||!/^(?:\d{13}\.)?[a-f0-9]{32}$/.test(requestId))fail(400);
  if(typeof env.ATLAS_IDENTITY_SECRET!=='string'||env.ATLAS_IDENTITY_SECRET.trim().length<32)fail(503);
  const id=await keyed(env,'metered-v1',feature,owner,requestId);
  return {id,expires:Date.now()+lifetime};
}

// Only a currently authorized retry with an identical body can recover a
// reply. Keep it briefly in this process only. A cold isolate or eviction
// can distinguish a live reservation from a receipt without calling the model.
const replies=new WeakMap();
// The hold ID stays independent of consent. Reusing a wire ID with different
// recipients cannot create another hold or recover the original response.
const proof=(env,id,body)=>keyed(env,'metered-reply-v1',id,body,env.aiRecipients??['primary']);
// Prepare the proof before settlement. Publish synchronously once the charge
// commits, so a parallel retry cannot see a cold receipt during the HMAC.
export async function prepareReply(env,attempt,body,value){
  if(!attempt.expires)return ()=>{};
  const tag=await proof(env,attempt.id,body);
  return ()=>rememberReply(env,attempt,tag,value);
}
function rememberReply(env,attempt,tag,value){
  let recent=replies.get(env.DB);
  if(!recent){recent=new Map();replies.set(env.DB,recent)}
  const now=Date.now();
  for(const [key,entry] of recent)if(entry.until<=now)recent.delete(key);
  if(recent.size>=64)recent.delete(recent.keys().next().value);
  recent.set(attempt.id,{tag,until:Math.min(now+75000,attempt.expires),value});
}
export async function replay(env,attempt,table,body,onLost){
  if(!attempt.expires)return;
  const row=await statement(env.DB,'SELECT * FROM '+table+' WHERE id=?',attempt.id).first();
  if(!row)return;
  const now=Date.now();
  // Before S6d a successful keyed translation kept its positive quota day
  // but expired at least two days later. Such a slot is already settled.
  const oldTranslation=table==='atlas_translation_slots'&&row.expires>=row.period+lifetime;
  if(row.period>=0&&row.expires>now&&!oldTranslation)fail(409,'in_progress');
  const saved=replies.get(env.DB)?.get(attempt.id);
  if(saved&&saved.until>now&&saved.tag===await proof(env,attempt.id,body))return saved.value;
  if(row.period<0&&row.free&&onLost)await onLost(now);
  fail(409,'reply_lost');
}

// If a worker died after dispatch but before settlement, its 75-second
// reservation stops counting immediately. Keep the abandoned ID for two
// days after that. UUIDs are legacy holds without a retry key.
export function purge(db,table,now){
  const settled=table==='atlas_translation_slots'?' OR expires>=period+'+lifetime:'';
  return statement(db,'DELETE FROM '+table+' WHERE expires<=? AND (period<0 OR length(id)<>64'+
    settled+' OR expires<=?)',now,now-lifetime);
}

// Nonnegative periods alone reserve quota or block identity changes. A
// completed question or uncertain call keeps only an inert hold until expiry.
// Legacy requests have no receipt. Account deletion removes both kinds.
export function release(db,table,{id,expires},chargedAt){
  if(!expires)return statement(db,'DELETE FROM '+table+' WHERE id=?',id);
  // Only finish() can preserve free=1. It checks the same live hold and
  // deadline as the charge in the same batch. Failed calls clear the flag.
  if(chargedAt!==undefined)return statement(db,`UPDATE atlas_question_holds SET period=-1,expires=?
    WHERE id=? AND period>=0 AND expires>?`,expires,id,chargedAt);
  const free=table==='atlas_question_holds'?',free=0':'';
  return statement(db,'UPDATE '+table+' SET period=-1,expires=?'+free+' WHERE id=?',expires,id);
}
