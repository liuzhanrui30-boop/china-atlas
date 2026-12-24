import {authenticate,digest,fail,keyed,quota,randomKey,statement,valid} from './access.mjs';
import {verifyPush} from './identity.mjs';
import {grantsAccess,playSettings,readPlay,validPurchase} from './play.mjs';
import {planStatus} from './questions.mjs';

const store='play';
const fingerprint=token=>digest('play\0'+token);
const messages={
  membership_unavailable:['Membership is not available yet.','会员服务暂未开放。'],
  invalid_purchase:['This purchase could not be verified.','无法验证这笔购买。'],
  purchase_conflict:['This purchase belongs to another account.','这笔购买已关联其他账号。'],
  sign_in_required:['Sign in to verify a purchase.','请登录后验证购买。'],
  store_retry:['Could not check the purchase. Try again later.','暂时无法核实购买，请稍后重试。']
};
const retry=()=>fail(503,'store_retry');
const conflict=()=>fail(409,'purchase_conflict');

// Google keeps the original ID even when the account is deleted. A signed
// random handle can be recognized after deletion without keeping a tombstone.
const accountId=async(env,ref)=>ref+(await keyed(env,'play-account',ref)).slice(0,32);
async function issueAccountId(env,home,settings) {
  const row=await statement(env.DB,`UPDATE atlas_travelers SET store_ref=COALESCE(store_ref,?)
    WHERE home=? RETURNING store_ref`,randomKey().slice(0,32),home).first();
  if(!row)fail(401);
  // Advertise only the product types this verifier can check. Play may
  // already return one-time products while the server supports subscriptions.
  return {obfuscatedAccountId:await accountId(env,row.store_ref),
    supportedProducts:settings.products.map(product=>({product,type:'subscription'}))};
}

async function checkOwner(env,home,id,canRestore) {
  if(id===undefined)return;
  if(!valid(id))conflict();
  const ref=id.slice(0,32);
  if(id!==await accountId(env,ref))conflict();
  const original=await statement(env.DB,'SELECT home FROM atlas_travelers WHERE store_ref=?',ref).first();
  // Only an explicit restore can claim an orphan. A later notification or
  // recheck of that same binding must continue to follow the new owner.
  if(original?original.home!==home:!canRestore)conflict();
}

async function lease(db,id,requestId) {
  const now=Date.now();
  const [,lock]=await db.batch([
    statement(db,'DELETE FROM atlas_store_checks WHERE expires<=?',now),
    statement(db,`INSERT INTO atlas_store_checks(store,purchase_id,request_id,expires)
      VALUES(?,?,?,?) ON CONFLICT DO NOTHING`,store,id,requestId,now+60000)
  ]);
  if(!lock.meta.changes)retry();
}

const leaseCondition=`EXISTS(SELECT 1 FROM atlas_store_checks
  WHERE store=? AND purchase_id=? AND request_id=? AND expires>?)`;

async function save(db,{id,home,requestId,claim},receipt,state,previous) {
  const now=Date.now();
  const sql=(query,...args)=>statement(db,query,...args);
  // Check ownership and the lease again at commit time. An expired request
  // cannot overwrite a newer recheck or resurrect a deleted account.
  const actions=[sql(`INSERT INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at)
    SELECT ?,?,?,home,?,?,? FROM atlas_travelers t WHERE home=? AND ${leaseCondition}
      AND (?=0 OR EXISTS(SELECT 1 FROM atlas_identities i
        WHERE i.home=t.home AND i.provider IN ('google','apple','email')))
    ON CONFLICT(store,purchase_id) DO UPDATE SET product_id=excluded.product_id,
      state=excluded.state,member_until=excluded.member_until,verified_at=excluded.verified_at
    WHERE atlas_entitlements.home=excluded.home AND atlas_entitlements.state<>'replaced'`,
    store,id,receipt.product,state,receipt.until,now,home,store,id,requestId,now,claim?1:0)];
  if(previous&&grantsAccess(state)){
    // Play verified a replacement. Keep the old token bound, but it can never
    // independently restore the superseded subscription.
    actions.push(sql(`INSERT INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at)
      SELECT ?,?,'',home,'replaced',0,? FROM atlas_entitlements WHERE store=? AND purchase_id=? AND home=?
        AND ${leaseCondition}
      ON CONFLICT(store,purchase_id) DO UPDATE SET state='replaced',member_until=0,verified_at=excluded.verified_at
      WHERE atlas_entitlements.home=excluded.home`,store,previous,now,store,id,home,store,id,requestId,now));
  }
  const [saved]=await db.batch(actions);
  if(!saved.meta.changes)retry();
}

async function refresh(env,settings,token,claim,request,restore=false) {
  const db=env.DB,id=await fingerprint(token),requestId=crypto.randomUUID();
  const find=purchase=>statement(db,'SELECT home,state,product_id FROM atlas_entitlements WHERE store=? AND purchase_id=?',store,purchase).first();
  await lease(db,id,requestId);
  let previous;
  try{
    const existing=await find(id);
    if(!claim&&!existing)return; // Push cannot create a binding.
    const home=claim??existing.home;
    if(existing&&existing.home!==home)conflict();
    if(existing?.state==='replaced'){
      if(!claim)return;
      fail(400,'invalid_purchase');
    }
    const binding={id,home,requestId,claim};
    const receipt=await readPlay(settings,token,request);
    if(!receipt){
      if(!existing)fail(400,'invalid_purchase');
      await save(db,binding,{product:existing.product_id,until:0},'expired');
      return 'expired';
    }
    await checkOwner(env,home,receipt.accountId,restore||!!existing);
    if(receipt.previous){
      const old=await fingerprint(receipt.previous);
      if(old===id)retry();
      await lease(db,old,requestId);
      previous=old;
      const prior=await find(old);
      if(prior&&prior.home!==home)conflict();
    }
    if(receipt.needsAck&&grantsAccess(receipt.state)){
      // Bind first. A failed acknowledgement stays non-entitled until a
      // restore or redelivery sees a confirmed acknowledgement or retries it.
      await save(db,binding,receipt,'awaiting_ack');
      await receipt.acknowledge();
    }
    await save(db,binding,receipt,receipt.state,previous);
    return receipt.state;
  }finally{
    await statement(db,`DELETE FROM atlas_store_checks WHERE store=? AND request_id=? AND purchase_id IN (?,?)`,
      store,requestId,id,previous??id).run();
  }
}

async function notification(env,settings,data,headers,request) {
  await verifyPush(headers.get('Authorization'),settings.audience,settings.sender,request);
  if(env.ATLAS_PLAY_PUSH_SUBSCRIPTION&&env.ATLAS_PLAY_PUSH_SUBSCRIPTION!==data.subscription)fail(403);
  let payload;
  try{
    const encoded=data.message?.data;
    if(typeof encoded!=='string'||!encoded.length)fail(400);
    const bytes=Uint8Array.from(atob(encoded),ch=>ch.charCodeAt(0));
    payload=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  }catch{fail(400)}
  if(payload?.packageName!==settings.name)fail(400);
  const event=payload.subscriptionNotification,voided=payload.voidedPurchaseNotification;
  if(payload.testNotification&&!event&&!voided)return {received:true};
  if(!!event===!!voided||voided&&voided.productType!==1)fail(400);
  const token=(event??voided).purchaseToken;
  if(!validPurchase(token))fail(400);
  // Notification type, dates, order ID and any account fields are hints only.
  await refresh(env,settings,token,null,request);
  return {received:true};
}

async function purchase(env,settings,data,client,request) {
  if(Object.keys(data).some(k=>!['token','purchaseToken','action','language'].includes(k)))fail(400);
  const {token,purchaseToken,action='verify'}=data;
  if(!['verify','restore','account'].includes(action))fail(400);
  const {home}=await authenticate(env.DB,token);
  const verified=await statement(env.DB,`SELECT 1 FROM atlas_identities
    WHERE home=? AND provider IN ('google','apple','email')`,home).first();
  if(!verified)fail(403,'sign_in_required');
  if(action==='account')return issueAccountId(env,home,settings);
  if(!validPurchase(purchaseToken))fail(400,'invalid_purchase');
  if(!await quota(env.DB,'play:'+client,60000,20))fail(429);
  const state=await refresh(env,settings,purchaseToken,home,request,action==='restore');
  const {member,memberUntil,freeQuestionsLeft}=await planStatus(env,'Bearer '+token);
  return {state,member,memberUntil,freeQuestionsLeft};
}

export async function membership({env,data,client,request,provider,json,url}) {
  const push=url.pathname==='/api/membership/play/notifications';
  if(url.search)fail(400);
  try{
    const settings=playSettings(env,push);
    const result=push?await notification(env,settings,data,request.headers,provider)
      :await purchase(env,settings,data,client,provider);
    return json(result);
  }catch(error){
    if(error.status&&!Object.hasOwn(messages,error.code))throw error;
    const code=Object.hasOwn(messages,error.code)?error.code:'store_retry';
    return json({code,error:messages[code][data.language==='zh'?1:0]},error.status||503);
  }
}
