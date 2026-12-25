import {authenticate,digest,fail,quota,statement} from './access.mjs';
import {checkTokenOwner,issueStoreAccount,tokenHash} from './store-accounts.mjs';
import {startTime,timePass,windowFor} from './passes.mjs';
import {phoneTransaction,readStore,storeSettings,transactionId} from './store-api.mjs';

const invalid=()=>fail(400,'invalid_purchase');
const conflict=()=>fail(409,'purchase_conflict');
const retry=()=>fail(503,'store_retry');
const hash=id=>digest('apple\0'+id);
const sqlFor=db=>(q,...args)=>statement(db,q,...args);
const lookup=(sql,id)=>sql(`SELECT e.home,e.product_id,e.member_until,e.state,t.* FROM atlas_entitlements e
  JOIN atlas_storekit t ON t.purchase_id=e.purchase_id WHERE e.store='apple' AND e.purchase_id=?`,id).first();

export async function storeStatus(db,home,now,sandbox){
  const {results}=await statement(db,`SELECT e.product_id AS product,e.state,e.member_until AS endsAt,
    s.starts_at AS startsAt,s.duration_ms AS length,s.latest_start AS latest,s.transaction_hash
    FROM atlas_entitlements e JOIN atlas_storekit s ON s.purchase_id=e.purchase_id
    WHERE e.home=? AND e.store='apple' AND s.sandbox<=? ORDER BY s.starts_at`,home,Number(sandbox)).all();
  const subscription=results.some(p=>!p.length&&['active','grace','billing_retry'].includes(p.state));
  const passes=results.filter(p=>p.length&&p.state==='active'&&p.endsAt>now).map(p=>({
    store:'apple',product:p.product,startsAt:p.startsAt,endsAt:p.endsAt,state:p.startsAt>now?'scheduled':'active',
    today:windowFor(now,0).today,latestDate:windowFor(p.latest,0).today
  }));
  const changes=passes.flatMap(p=>[p.startsAt,p.endsAt]).filter(n=>n>now);
  const refundHashes=results.filter(p=>['active','grace'].includes(p.state)&&p.endsAt>now).map(p=>p.transaction_hash);
  return {subscription,passes,refundHashes,next:changes.length?Math.min(...changes)-now:undefined};
}

async function schedule(env,home,{startDate,startsAt,product}){
  const bad=()=>fail(400,'invalid_start');
  if(typeof product!=='string'||!Number.isSafeInteger(startsAt)||!startDate)bad();
  const sql=sqlFor(env.DB);
  const {results}=await sql(`SELECT s.purchase_id,s.latest_start,s.duration_ms FROM atlas_entitlements e
    JOIN atlas_storekit s ON s.purchase_id=e.purchase_id WHERE e.home=? AND e.product_id=? AND e.store='apple'
    AND e.state='active' AND s.starts_at=? AND s.sandbox<=? LIMIT 2`,home,product,startsAt,Number(env.ATLAS_APPLE_ALLOW_SANDBOX==='1')).all();
  const now=Date.now();
  if(results.length!==1||now>=startsAt)bad();
  const row=results[0],next=startTime(startDate,now,row.latest_start);
  const [,saved]=await env.DB.batch([
    sql(`UPDATE atlas_storekit SET starts_at=? WHERE purchase_id=? AND starts_at=?
      AND EXISTS(SELECT 1 FROM atlas_entitlements WHERE store='apple' AND purchase_id=? AND state='active' AND home=?)`,
      next,row.purchase_id,startsAt,row.purchase_id,home),
    sql("UPDATE atlas_entitlements SET member_until=? WHERE store='apple' AND purchase_id=? AND changes()=1",
      next+row.duration_ms,row.purchase_id)
  ]);
  if(!saved.meta.changes)bad();
}

function outcome(row){
  if(row.state!=='active')return row.state;
  if(row.member_until<=Date.now())return 'expired';
  return row.starts_at>Date.now()?'scheduled':'active';
}

function keepPrior(prior,receipt,tx){
  const same=prior.transaction_hash===tx;
  // An upgrade permanently supersedes this transaction, not the original
  // subscription. A later purchase under the original has its own ID.
  if(same&&prior.state==='replaced')return true;
  if(prior.purchased_at>receipt.completed)return true;
  if(!same&&prior.purchased_at<receipt.completed)return false;
  if(prior.signed_at>receipt.signed)return true;
  if(!same)return false;
  if(prior.signed_at===receipt.signed&&prior.state===receipt.state)return true;
  // A newer renewal JWS alone cannot undo a refund. A repeated refund with
  // a newer signing time must still advance the stored version.
  return (prior.state==='refunded'||prior.state==='revoked')&&receipt.state!==prior.state&&
    receipt.state!=='replaced'&&receipt.transactionSigned<=prior.signed_at;
}

function applyPass(next,settings,prior,kept,choice,now){
  const saved=prior??kept;
  // Freeze the interval even if the first lookup already shows a refund.
  // Older rows with zero dates recover the purchase date, never today's
  // restore date or a new selection. Play settlement rules are independent.
  const timing={...next,state:'active',completed:Math.min(prior?.purchased_at??next.completed,now)};
  timePass(timing,settings,saved?{...saved,settlement:'owned'}:undefined,
    saved||next.state!=='active'?undefined:choice);
  next.pass=timing.pass;
  if(kept?.settlement==='refunded'&&(!kept.signed_at||next.signed<=kept.signed_at))next.state='refunded';
  if(next.state==='active'){
    next.until=timing.until;
    if(next.until<=now||prior?.state==='expired'||kept?.settlement==='consumed')next.state='expired';
  }
}

async function deliver(env,settings,receipt,claim,choice,hint){
  const sql=sqlFor(env.DB),id=await hash(receipt.original),tx=await hash(receipt.transaction);
  if(hint&&id!==hint)return;
  if(choice!==undefined&&!receipt.isPass)invalid();
  const issued=await tokenHash(receipt.account);
  if(claim)await checkTokenOwner(env,claim,issued);
  // Re-read on a lost compare-and-swap. No lock spans an Apple request.
  for(let i=0;i<4;i++){
    const prior=await lookup(sql,id),home=claim??prior?.home;
    if(!home)return;
    if(prior&&prior.home!==home)conflict();
    if(prior){
      if(prior.sandbox!==receipt.sandbox||!!prior.duration_ms!==receipt.isPass||
        receipt.isPass&&(prior.product_id!==receipt.product||prior.transaction_hash!==tx))invalid();
      if(keepPrior(prior,receipt,tx))return outcome(prior);
    }
    const kept=prior?null:await sql(`SELECT p.*,u.signed_at FROM atlas_apple_passes p
      LEFT JOIN atlas_apple_pass_updates u USING(purchase_id) WHERE purchase_id=?`,id).first();
    if(kept&&!receipt.isPass)invalid();
    if(kept&&kept.signed_at>receipt.signed)retry();
    const now=Date.now(),next={...receipt};
    if(receipt.isPass)applyPass(next,settings,prior,kept,choice,now);
    const p=next.pass;
    // Either insert an unbound purchase from a verified claim, or update
    // exactly the binding we read. A notification can never take the first
    // path. Both the orphan snapshot and live token owner are checked again
    // in the transaction, including when deletion races this lookup.
    const guard=kept?`EXISTS(SELECT 1 FROM atlas_apple_passes LEFT JOIN atlas_apple_pass_updates USING(purchase_id)
      WHERE purchase_id=? AND starts_at=? AND duration_ms=? AND latest_start=? AND settlement=? AND signed_at IS ?)`:
      'NOT EXISTS(SELECT 1 FROM atlas_apple_passes WHERE purchase_id=?)';
    const args=kept?[id,kept.starts_at,kept.duration_ms,kept.latest_start,kept.settlement,kept.signed_at]:[id];
    const [write]=await env.DB.batch([
      sql(`INSERT INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at)
        SELECT 'apple',?,?,home,?,?,? FROM atlas_travelers t WHERE home=?
        AND (?=0 OR EXISTS(SELECT 1 FROM atlas_identities i WHERE i.home=t.home AND i.provider IN ('apple','google','email')))
        AND NOT EXISTS(SELECT 1 FROM atlas_travelers a WHERE a.apple_token_hash=? AND a.home<>t.home)
        AND (?=1 OR EXISTS(SELECT 1 FROM atlas_storekit WHERE purchase_id=?))
        AND ${guard}
        ON CONFLICT(store,purchase_id) DO UPDATE SET product_id=excluded.product_id,state=excluded.state,
          member_until=excluded.member_until,verified_at=excluded.verified_at
        WHERE atlas_entitlements.home=excluded.home AND atlas_entitlements.state=?
        AND EXISTS(SELECT 1 FROM atlas_storekit WHERE purchase_id=? AND signed_at=? AND starts_at=? AND transaction_hash=?)`,
        id,receipt.product,next.state,next.until,now,home,Number(!!claim),issued,Number(!!claim&&!prior),id,...args,
        prior?.state??'',id,prior?.signed_at??-1,prior?.starts_at??-1,prior?.transaction_hash??''),
      sql(`INSERT INTO atlas_storekit(purchase_id,sandbox,signed_at,purchased_at,transaction_hash,starts_at,duration_ms,latest_start)
        SELECT ?,?,?,?,?,?,?,? WHERE changes()=1
        ON CONFLICT(purchase_id) DO UPDATE SET signed_at=excluded.signed_at,purchased_at=excluded.purchased_at,
          transaction_hash=excluded.transaction_hash,starts_at=excluded.starts_at,latest_start=excluded.latest_start`,
        id,receipt.sandbox,receipt.signed,receipt.completed,tx,
        p?.starts_at??0,p?.duration_ms??0,p?.latest_start??0),
      sql('DELETE FROM atlas_apple_passes WHERE purchase_id=? AND changes()=1',id)
    ]);
    if(write.meta.changes)return next.state==='active'&&p?.starts_at>now?'scheduled':next.state;
    if(claim&&!await sql('SELECT 1 FROM atlas_travelers WHERE home=?',claim).first())conflict();
  }
  retry();
}
// V2 bodies never authorize a write. Extract identifiers only, require an
// existing local binding, and obtain fresh signed status directly from Apple.
function hintBody(value){
  try{
    const parts=value.split('.');
    if(parts.length!==3||!/^[a-zA-Z0-9_-]+$/.test(parts[1]))invalid();
    const raw=atob(parts[1].replaceAll('-','+').replaceAll('_','/'));
    return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
  }catch{invalid()}
}
async function notification(env,client,data,request){
  if(!await quota(env.DB,'store-event:'+client,60000,60)||!await quota(env.DB,'store-event:all',60000,600))fail(429);
  const body=hintBody(data.signedPayload);
  if(body?.notificationType==='TEST')return;
  const tx=hintBody(body?.data?.signedTransactionInfo);
  if(!transactionId(tx?.transactionId)||tx.originalTransactionId!==undefined&&!transactionId(tx.originalTransactionId))invalid();
  const hint=await hash(tx.originalTransactionId??tx.transactionId);
  const prior=await lookup(sqlFor(env.DB),hint);
  if(!prior||prior.sandbox&&env.ATLAS_APPLE_ALLOW_SANDBOX!=='1')return;
  const settings=storeSettings(env);
  const receipt=await readStore(settings,tx.transactionId,request);
  await deliver(env,settings,receipt,null,undefined,hint);
}

export async function appleMembership({env,data,client,provider,url},status){
  if(url.pathname.endsWith('/notifications')){
    await notification(env,client,data,provider);
    return {received:true};
  }
  const {action,token,transactionId:id,startDate}=data;
  const allowed={account:[],verify:['transactionId','signedTransactionInfo','startDate'],restore:['transactionId','signedTransactionInfo','startDate'],schedule:['product','startsAt','startDate']};
  if(typeof action!=='string'||!Object.hasOwn(allowed,action)||
    Object.keys(data).some(k=>!['action','token','language',...allowed[action]].includes(k)))fail(400);
  const settings=storeSettings(env);
  const {home}=await authenticate(env.DB,token);
  if(!await statement(env.DB,"SELECT 1 FROM atlas_identities WHERE home=? AND provider IN ('apple','google','email')",home).first())
    fail(403,'sign_in_required');
  if(action==='account'){
    const {passes,refundHashes}=await storeStatus(env.DB,home,Date.now(),settings.sandbox);
    const {appAccountToken}=await issueStoreAccount(env,home);
    return {appAccountToken,passes,refundHashes,...windowFor(Date.now(),settings.maxStartDays),
      supportedProducts:[...Object.entries(settings.passes).map(([product,days])=>({product,type:'pass',days})),
        ...settings.products.map(product=>({product,type:'subscription'}))]};
  }
  if(!await quota(env.DB,'store:'+client,60000,30))fail(429);
  let state;
  if(action==='schedule')await schedule(env,home,data);
  else{
    if(!transactionId(id))invalid();
    const proof=await phoneTransaction(data.signedTransactionInfo,id,settings);
    const receipt=await readStore(settings,id,provider,proof);
    state=await deliver(env,settings,receipt,home,startDate);
    if(!state)retry();
  }
  const {member,memberUntil,passes}=await status(env,'Bearer '+token);
  return {state,member,memberUntil,passes,...state?{stored:true}:{}};
}
