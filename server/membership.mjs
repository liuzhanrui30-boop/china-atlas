import {authenticate,digest,fail,keyed,quota,randomKey,statement,valid} from './access.mjs';
import {verifyPush} from './identity.mjs';
import {grantsAccess,playSettings,readPlay,validPurchase} from './play.mjs';
import {changeStart,passStatus,savePass,timePass,windowFor} from './passes.mjs';
import {appleMembership} from './store-membership.mjs';
import {planStatus} from './questions.mjs';

const store='play';
const fingerprint=token=>digest('play\0'+token);
const messages={
  membership_unavailable:['Membership is not available yet.','会员服务暂未开放。'],
  invalid_start:['Choose a date within the allowed range.','请选择允许范围内的日期。'],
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
  const passes=Object.entries(settings.passes).map(([product,days])=>({product,type:'pass',days}));
  return {obfuscatedAccountId:await accountId(env,row.store_ref),
    ...passes.length?windowFor(Date.now(),settings.maxStartDays):{},
    ...await passStatus(env.DB,home,Date.now()),
    supportedProducts:[...passes,...settings.products.map(product=>({product,type:'subscription'}))]};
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
  if(receipt.pass)actions.push(savePass(sql,id,home,receipt.pass,requestId,now));
  if(previous&&grantsAccess(state)){
    // Play verified a replacement. Keep the old token bound, but it can never
    // independently restore the superseded subscription.
    actions.push(sql(`INSERT INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at)
      SELECT ?,?,'',home,'replaced',0,? FROM atlas_entitlements WHERE store=? AND purchase_id=? AND home=?
        AND ${leaseCondition}
      ON CONFLICT(store,purchase_id) DO UPDATE SET state='replaced',member_until=0,verified_at=excluded.verified_at
      WHERE atlas_entitlements.home=excluded.home`,store,previous,now,store,id,home,store,id,requestId,now));
  }
  const [saved,timing]=await db.batch(actions);
  if(!saved.meta.changes||receipt.pass&&!timing.meta.changes)retry();
}

async function refresh(env,settings,token,claim,request,{action,type,startDate}={}) {
  const db=env.DB,id=await fingerprint(token),requestId=crypto.randomUUID();
  const find=purchase=>statement(db,'SELECT home,state,product_id FROM atlas_entitlements WHERE store=? AND purchase_id=?',store,purchase).first();
  await lease(db,id,requestId);
  let previous;
  try{
    const existing=await find(id);
    const priorPass=await statement(db,'SELECT * FROM atlas_play_passes WHERE purchase_id=?',id).first();
    if(!claim&&!existing&&!priorPass)return; // Push cannot create a binding.
    const pass=!!priorPass||(!existing&&(type==='pass'||!settings.products.length));
    if((claim&&type&&pass!==(type==='pass'))||(startDate!==undefined&&!pass))fail(400,'invalid_purchase');
    const orphan=priorPass&&!existing;
    const ended=orphan&&priorPass.settlement==='owned'&&priorPass.starts_at+priorPass.duration_ms<=Date.now();
    if(orphan&&claim&&action!=='restore'&&!ended)conflict();
    const home=claim??existing?.home;
    if(existing&&existing.home!==home)conflict();
    if(existing?.state==='replaced'){
      if(!claim)return;
      fail(400,'invalid_purchase');
    }
    const binding={id,home,requestId,claim};
    const receipt=await readPlay(settings,token,request,pass);
    if(orphan&&(!claim||ended)){
      // A refund or an already-owned retry can outlive the account. Settle
      // only the original interval, without creating a new account link.
      if(!receipt)return 'expired';
      await checkOwner(env,undefined,receipt.accountId,true);
      let settlement;
      if(receipt.state==='refunded'||receipt.state==='cancelled')settlement='refunded';
      else if(receipt.consumed)settlement='consumed';
      else if(ended&&receipt.state==='active'){
        if(receipt.needsAck)await receipt.acknowledge();
        await receipt.consume(priorPass.starts_at+priorPass.duration_ms);
        settlement='consumed';
      }
      if(settlement)await statement(db,`UPDATE atlas_play_passes SET settlement=?
        WHERE purchase_id=? AND ${leaseCondition}`,settlement,id,store,id,requestId,Date.now()).run();
      return 'expired';
    }
    if(!receipt){
      if(!existing)fail(400,'invalid_purchase');
      await save(db,binding,{product:existing.product_id,until:0},'expired');
      return 'expired';
    }
    await checkOwner(env,home,receipt.accountId,action==='restore'||!!existing);
    if(pass){
      if(existing&&existing.product_id!==receipt.product)fail(400,'invalid_purchase');
      timePass(receipt,settings,priorPass,startDate);
    }
    if(receipt.previous){
      const old=await fingerprint(receipt.previous);
      if(old===id)retry();
      await lease(db,old,requestId);
      previous=old;
      if(await statement(db,'SELECT 1 FROM atlas_play_passes WHERE purchase_id=?',old).first())fail(400,'invalid_purchase');
      const prior=await find(old);
      if(prior&&prior.home!==home)conflict();
    }
    if(receipt.needsAck&&(pass?receipt.state==='active':grantsAccess(receipt.state))){
      // Bind first. A failed acknowledgement stays non-entitled until a
      // restore or redelivery sees a confirmed acknowledgement or retries it.
      await save(db,binding,receipt,'awaiting_ack');
      await receipt.acknowledge();
    }
    if(pass&&receipt.state==='active'&&receipt.until<=Date.now()){
      // Keep the item discoverable on the device until Play confirms consume.
      // A lost response leaves a non-entitled row for the next owned() check.
      await save(db,binding,receipt,'consuming');
      await receipt.consume(receipt.until);
      receipt.pass.settlement='consumed';
      receipt.state='expired';
    }
    await save(db,binding,receipt,receipt.state,previous);
    if(pass&&receipt.state==='active'&&receipt.pass.starts_at>Date.now())return 'scheduled';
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
  const event=payload.subscriptionNotification,one=payload.oneTimeProductNotification,voided=payload.voidedPurchaseNotification;
  if([event,one,voided,payload.testNotification].filter(Boolean).length!==1)fail(400);
  if(payload.testNotification)return {received:true};
  if(voided&&![1,2].includes(voided.productType))fail(400);
  const token=(event??one??voided).purchaseToken;
  if(!validPurchase(token))fail(400);
  // Notification type, dates, order ID and any account fields are hints only.
  await refresh(env,settings,token,null,request,{type:one||voided?.productType===2?'pass':'subscription'});
  return {received:true};
}

async function purchase(env,settings,data,client,request) {
  const {token,purchaseToken,action='verify',type}=data;
  const fields={account:[],verify:['purchaseToken','type','startDate'],restore:['purchaseToken','type'],
    schedule:['product','startsAt','startDate']};
  if(typeof action!=='string'||!Object.hasOwn(fields,action)||
    Object.keys(data).some(k=>!['token','action','language',...fields[action]].includes(k))||
    type!==undefined&&!['subscription','pass'].includes(type))fail(400);
  const {home}=await authenticate(env.DB,token);
  const verified=await statement(env.DB,`SELECT 1 FROM atlas_identities
    WHERE home=? AND provider IN ('google','apple','email')`,home).first();
  if(!verified)fail(403,'sign_in_required');
  if(action==='account')return issueAccountId(env,home,settings);
  if(action!=='schedule'&&!validPurchase(purchaseToken))fail(400,'invalid_purchase');
  if(!await quota(env.DB,'play:'+client,60000,20))fail(429);
  let state;
  if(action==='schedule')await changeStart(env.DB,home,data,lease);
  else state=await refresh(env,settings,purchaseToken,home,request,data);
  const {member,memberUntil,freeQuestionsLeft,passes}=await planStatus(env,'Bearer '+token);
  return {state,member,memberUntil,freeQuestionsLeft,passes};
}

export async function membership(context) {
  const {env,data,client,request,provider,json,url}=context;
  const push=url.pathname==='/api/membership/play/notifications';
  if(url.search)fail(400);
  try{
    if(url.pathname.startsWith('/api/membership/apple'))return json(await appleMembership(context,planStatus));
    const settings=playSettings(env,push);
    const result=push?await notification(env,settings,data,request.headers,provider)
      :await purchase(env,settings,data,client,provider);
    return json(result);
  }catch(error){
    if(error.status&&!Object.hasOwn(messages,error.code))throw error;
    const code=Object.hasOwn(messages,error.code)?error.code:'store_retry';
    const text=code==='purchase_conflict'&&url.pathname==='/api/membership/apple'?
      ['This purchase belongs to another China Atlas account. Sign in to that account with Apple, Google or email, or delete it first.',
       '这笔购买属于另一个 China Atlas 账号。请用购买时的 Apple、Google 或邮箱登录该账号，或先删除该账号。']:messages[code];
    return json({code,error:text[data.language==='zh'?1:0]},error.status||503);
  }
}
