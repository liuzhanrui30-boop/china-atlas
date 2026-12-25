import {attempt,purge,release,replay,prepareReply} from './metered-retry.mjs';
import {authenticate,day,deviceBucket,digest,fail,positive,statement} from './access.mjs';
import {activeEntitlement,entitlementArgs} from './questions.mjs';
import {meteredProvider} from './usage.mjs';
import {photoInput,readSign} from './sign.mjs';
import {translationInput,translateOne} from './translate.mjs';

const limits={
  text:{guest:['ATLAS_DEVICE_TEXT_DAILY',5],account:['ATLAS_ACCOUNT_TEXT_DAILY',30],member:['ATLAS_MEMBER_TEXT_DAILY',90]},
  photo:{guest:['ATLAS_DEVICE_PHOTO_DAILY',1],account:['ATLAS_ACCOUNT_PHOTO_DAILY',5],member:['ATLAS_MEMBER_PHOTO_DAILY',15]}
};

async function reserve(env,feature,request,client,requestId,body) {
  const db=env.DB,sql=(query,...args)=>statement(db,query,...args);
  const auth=request.headers.get('Authorization');
  const token=/^Bearer ([a-f0-9]{64})$/i.exec(auth)?.[1];
  const account=auth===null?null:await authenticate(db,token);
  const home=account?.home??null;
  const session=account?.temporary?await digest(token):null;
  const subject=home?'account:'+home:'guest:'+await deviceBucket(request.headers.get('X-Atlas-Device')??undefined,client);
  const now=Date.now(),today=Math.floor(now/day)*day;
  // The quota subject rotates daily. A retry crossing midnight must retain
  // its operation key, without creating a stable cross-day device identifier.
  const owner=home?'account:'+home:'guest:'+(request.headers.get('X-Atlas-Device')??client);
  const operation=await attempt(env,feature,owner,requestId),{id}=operation;
  const member=!!home&&!!await sql(`SELECT 1 FROM atlas_entitlements e WHERE e.home=? AND ${activeEntitlement}`,home,...entitlementArgs(env,now)).first();
  const [setting,fallback]=limits[feature][member?'member':home?'account':'guest'];
  const limit=positive(env[setting],fallback);
  // Index both the live admission day and the settled negative day. A failed
  // call has period -1 and never consumes quota. Older positive slots count too.
  const [,held]=await db.batch([
    purge(db,'atlas_translation_slots',now),
    sql(`INSERT INTO atlas_translation_slots(id,subject,feature,period,expires)
      SELECT ?,?,?,?,? WHERE (SELECT COUNT(*) FROM atlas_translation_slots
        WHERE subject=? AND feature=? AND period IN (?,?) AND expires>?)<?
        AND (? IS NULL OR EXISTS(SELECT 1 FROM atlas_travelers WHERE home=?)) ON CONFLICT(id) DO NOTHING`,
      id,subject,feature,today,now+75000,subject,feature,today,-(today+day),now,limit,home,home)
  ]);
  if(!held.meta.changes){
    const previous=await replay(env,operation,'atlas_translation_slots',body);
    if(previous)return {previous};
    if(home&&!await sql('SELECT 1 FROM atlas_travelers WHERE home=?',home).first())fail(401);
    fail(429,feature==='photo'?'photo_limit':'text_limit');
  }
  return {id,member,today,session,operation};
}

export async function translate(env,feature,request,client,data,provider,{key,model,enabled,images}) {
  const photo=feature==='photo';
  if(!enabled||photo&&!images)fail(503);
  const {requestId,...body}=data;
  const parsed=(photo?photoInput:translationInput).safeParse(body);
  if(!parsed.success)fail(400);
  if(request.signal.aborted)fail(408);
  const hold=await reserve(env,feature,request,client,requestId,body);
  if(hold.previous)return hold.previous;
  const {id,member,today,session,operation}=hold;
  let complete=false;
  try{
    const upstream=meteredProvider(env,feature,member,provider,request.signal);
    const result=await (photo?readSign:translateOne)(parsed.data,{key,model,request:upstream});
    const publish=await prepareReply(env,operation,body,result);
    if(request.signal.aborted)fail(408);
    // A session may have ended while the provider was working. Confirm the
    // same session in the write that charges the personal slot. The provider
    // call has already settled independently, even if the session is gone.
    const now=Date.now();
    const saved=await statement(env.DB,`UPDATE atlas_translation_slots SET expires=?,period=?
      WHERE id=? AND expires>? AND (? IS NULL OR EXISTS(
        SELECT 1 FROM atlas_sessions s WHERE s.digest=? AND s.expires>?
        AND 'account:'||s.home=atlas_translation_slots.subject))`,
      Math.max(today+day,operation.expires??0),-(today+day),id,now,session,session,now).run();
    if(!saved.meta.changes)fail(401);
    complete=true;
    publish();
    return result;
  }catch(error){
    if(request.signal.aborted)fail(408);
    if([401,408,429,503].includes(error.status))throw error;
    fail(error.message==='LIMIT'?429:502);
  }finally{
    if(!complete)await release(env.DB,'atlas_translation_slots',operation).run();
  }
}
