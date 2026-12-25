import {day,fail,keyed,statement} from './access.mjs';

// The only persistent retry key is the primary key of the hold/slot. Scope
// it to one authenticated owner (or one device), operation and deployment.
// New clients date the random nonce so even an already purged ID cannot be
// charged again. Keep accepting S6's original 32 hex digits for two days.
const lifetime=2*day;
export async function attempt(env,feature,owner,requestId){
  if(requestId===undefined)return {id:crypto.randomUUID()};
  const parts=typeof requestId==='string'&&/^(?:(\d{13})\.)?([a-f0-9]{32})$/.exec(requestId);
  if(!parts)fail(400);
  const now=Date.now(),issued=parts[1]?Number(parts[1]):now;
  if(issued>now+300000)fail(400);
  if(issued+lifetime<=now)fail(409,'in_progress');
  if(typeof env.ATLAS_IDENTITY_SECRET!=='string'||env.ATLAS_IDENTITY_SECRET.trim().length<32)fail(503);
  const id=await keyed(env,'metered-v1',feature,owner,requestId);
  return {id,expires:Math.max(now,issued)+lifetime};
}

// Only a currently authorized retry with an identical body can recover a
// reply. Keep it briefly in this process only. A cold isolate or eviction
// still has the SQL hold and returns in_progress without calling the model.
const replies=new WeakMap();
const proof=(env,id,body)=>keyed(env,'metered-reply-v1',id,body);
export async function rememberReply(env,attempt,body,value){
  if(!attempt.expires)return;
  const tag=await proof(env,attempt.id,body);
  let recent=replies.get(env.DB);
  if(!recent){recent=new Map();replies.set(env.DB,recent)}
  const now=Date.now();
  for(const [key,entry] of recent)if(entry.until<=now)recent.delete(key);
  if(recent.size>=64)recent.delete(recent.keys().next().value);
  recent.set(attempt.id,{tag,until:Math.min(now+75000,attempt.expires),value});
}
export async function replay(env,attempt,table,body){
  if(!attempt.expires)return;
  const exists=await statement(env.DB,'SELECT 1 FROM '+table+' WHERE id=?',attempt.id).first();
  if(!exists)return;
  const saved=replies.get(env.DB)?.get(attempt.id);
  if(saved&&saved.until>Date.now()&&saved.tag===await proof(env,attempt.id,body))return saved.value;
  fail(409,'in_progress');
}

// If a worker died after dispatch but before settlement, its 75-second
// reservation stops counting immediately. Keep its keyed ID until even a
// clock five minutes ahead is outside the retry window. Successful keyed
// translations already have a full two-day expiry. UUIDs are legacy holds.
export function purge(db,table,now){
  const settled=table==='atlas_translation_slots'?' OR expires>=period+'+lifetime:'';
  return statement(db,'DELETE FROM '+table+' WHERE expires<=? AND (period<0 OR length(id)<>64'+
    settled+' OR expires<=?)',now,now-lifetime-300000);
}

// Nonnegative periods alone reserve quota or block identity changes. A
// completed question or uncertain call keeps only an inert hold until expiry.
// Legacy requests have no receipt. Account deletion removes both kinds.
export function release(db,table,{id,expires}){
  if(!expires)return statement(db,'DELETE FROM '+table+' WHERE id=?',id);
  const free=table==='atlas_question_holds'?',free=0':'';
  return statement(db,'UPDATE '+table+' SET period=-1,expires=?'+free+' WHERE id=?',expires,id);
}
