import {attempt,purge,release,replay,prepareReply} from './metered-retry.mjs';
import {authenticate,day,fail,statement} from './access.mjs';
import {reviewPlay} from './account-lifecycle.mjs';
import {storeSettings} from './store-api.mjs';
import {storeStatus} from './store-membership.mjs';
import {playSettings} from './play.mjs';
import {passStatus} from './passes.mjs';
import {meteredProvider} from './usage.mjs';
import {signInMethods} from './identity.mjs';
import {identityPaused} from './identity-guard.mjs';
import {agentSettings,input,runAgent} from './ai-core.mjs';
import {privateQuestion} from '../src/privacy.ts';
import {places} from '../src/catalog.ts';
import {freeQuestions} from '../src/planLimits.ts';
export {limitResponse} from '../src/planLimits.ts';

const placeIds=new Set(places.map(p=>p.id));

// Status and admission use exactly the same server-side entitlement predicate.
// A cancelled subscription remains paid through its verified end date.
export const activeEntitlement=`e.state IN ('active','grace','cancelled') AND e.verified_at>0
    AND e.verified_at<=? AND e.member_until>?
    AND (e.store<>'apple' OR EXISTS(SELECT 1 FROM atlas_storekit s WHERE s.purchase_id=e.purchase_id
      AND s.starts_at<=? AND s.sandbox<=?))
    AND NOT EXISTS(SELECT 1 FROM atlas_play_passes p WHERE e.store='play'
      AND p.purchase_id=e.purchase_id AND (p.starts_at>? OR p.settlement<>'owned'))`;
const balance=`SELECT t.home,t.free_used,
  EXISTS(SELECT 1 FROM atlas_identities i WHERE i.home=t.home
    AND i.provider IN ('google','apple','email')) AS verified,
  CASE WHEN t.question_day=? THEN t.answered_today ELSE 0 END AS today,
  (SELECT MAX(member_until) FROM atlas_entitlements e WHERE e.home=t.home
    AND ${activeEntitlement}) AS memberUntil
  FROM atlas_travelers t WHERE t.home=?`;
const period=now=>Math.floor(now/day)*day;
export const entitlementArgs=(env,now)=>[now,now,now,Number(env.ATLAS_APPLE_ALLOW_SANDBOX==='1'),now];
const balanceArgs=(env,home,now)=>[period(now),...entitlementArgs(env,now),home];

export async function planStatus(env,authorization,includePlay=false) {
  const paused=await identityPaused(env);
  const status={enabled:agentSettings(env).enabled,accountRequired:true,
    ...(paused?{signInPaused:true,signIn:{google:false,apple:false,email:false}}:{signIn:signInMethods(env)}),
    signedIn:false,identityVerified:false,freeQuestionsLeft:0,member:false,memberUntil:null};
  // Expose only availability, never product IDs, credentials or prices.
  // The account endpoint still authorises each offer before checkout.
  if(includePlay){
    try{
      const settings=playSettings(env);
      status.playBilling=true;
      status.playPasses=Object.keys(settings.passes).length>0;
    }catch{status.playBilling=false}
    status.billingStores=status.playBilling?['play']:[];
    try{storeSettings(env);status.billingStores.push('apple')}catch{}
    const address=env.ATLAS_APP_STORE_URL;
    if(typeof address==='string'&&/^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/(?:[\w%-]+\/)?id[1-9]\d*\/?$/.test(address))status.appStoreURL=address;
  }
  if(authorization===null)return status;
  const token=/^Bearer ([a-f0-9]{64})$/i.exec(authorization)?.[1];
  const {home}=await authenticate(env.DB,token);
  const now=Date.now();
  const row=await statement(env.DB,balance,...balanceArgs(env,home,now)).first();
  if(!row)fail(401);
  // Management must survive a catalogue outage, hold or pause.
  const apple=await storeStatus(env.DB,home,now,env.ATLAS_APPLE_ALLOW_SANDBOX==='1');
  if(includePlay){
    status.playSubscription=(await reviewPlay(env.DB,home)).playMember;
    status.subscriptionStores=[...status.playSubscription?['play']:[],...apple.subscription?['apple']:[]];
  }
  const passes=await passStatus(env.DB,home,now);
  if(apple.passes.length){
    passes.passes=[...passes.passes??[],...apple.passes];
    passes.nextPassChange=Math.min(passes.nextPassChange??Infinity,apple.next);
  }
  return {...status,...passes,signedIn:true,identityVerified:!!row.verified,freeQuestionsLeft:row.verified?freeQuestions-row.free_used:0,
    member:row.memberUntil!==null,memberUntil:row.memberUntil};
}

// A settled free hold is the proof of charge. Claim today's allowance and
// consume that proof in one transaction, even across isolates and sessions.
// Only this batch ever sees a claim with used=0. Quota, usage and spend for
// the original call stay intact. Never carry a refused claim into tomorrow.
async function lostAnswer(env,home,id,now){
  const db=env.DB;
  const sql=(query,...args)=>statement(db,query,...args);
  const bucket='lost-answer:'+home,today=period(now);
  await db.batch([
    sql(`INSERT INTO atlas_limits(bucket,period,used)
      SELECT ?,?,0 FROM atlas_question_holds h JOIN atlas_travelers t ON t.home=h.home
      WHERE h.id=? AND h.home=? AND h.period<0 AND h.free=1 AND h.expires>? AND t.free_used>0
        AND NOT EXISTS(SELECT 1 FROM atlas_entitlements e WHERE e.home=h.home AND ${activeEntitlement})
      ON CONFLICT(bucket) DO UPDATE SET period=excluded.period,used=0 WHERE period<excluded.period`,
      bucket,today,id,home,now,...entitlementArgs(env,now)),
    sql(`UPDATE atlas_travelers SET free_used=free_used-1 WHERE home=? AND free_used>0
      AND EXISTS(SELECT 1 FROM atlas_limits WHERE bucket=? AND period=? AND used=0)`,home,bucket,today),
    sql('UPDATE atlas_limits SET used=1 WHERE bucket=? AND period=? AND used=0',bucket,today),
    sql('UPDATE atlas_question_holds SET free=0 WHERE id=? AND home=? AND period<0 AND free=1',id,home)
  ]);
}

async function reserve(env,home,limit,operation,body) {
  const db=env.DB,{id}=operation,now=Date.now(),today=period(now);
  const sql=(query,...args)=>statement(db,query,...args);
  // One conditional write, including all live holds, across every worker and
  // session. A crashed worker loses its slot after the 55 s model timeout.
  const [,held]=await db.batch([
    purge(db,'atlas_question_holds',now),
    sql(`INSERT INTO atlas_question_holds(id,home,period,free,expires)
      SELECT ?,b.home,?,b.memberUntil IS NULL,? FROM (${balance}) b
      WHERE b.verified=1 AND (b.memberUntil IS NOT NULL OR b.free_used+
        (SELECT COUNT(*) FROM atlas_question_holds WHERE home=b.home AND period>=0 AND free=1 AND expires>?)<?)
        AND b.today+(SELECT COUNT(*) FROM atlas_question_holds WHERE home=b.home AND period=? AND expires>?)<?
      ON CONFLICT(id) DO NOTHING`,
      id,today,now+75000,...balanceArgs(env,home,now),now,freeQuestions,today,now,limit)
  ]);
  if(!held.meta.changes){
    const previous=await replay(env,operation,'atlas_question_holds',body,at=>lostAnswer(env,home,id,at));
    if(previous)return {previous};
    const row=await sql(balance,...balanceArgs(env,home,now)).first();
    if(!row)fail(401);
    if(!row.verified)fail(403,'sign_in_required');
    if(!row.memberUntil&&row.free_used>=freeQuestions)fail(429,'free_limit');
    fail(429,row.today>=limit?'fair_use':'in_progress');
  }
  const hold=await sql('SELECT free FROM atlas_question_holds WHERE id=?',id).first();
  if(!hold)fail(401);
  return {id,home,today,member:!hold.free,operation};
}

async function finish(db,{id,home,today,operation}) {
  const sql=(query,...args)=>statement(db,query,...args);
  const now=Date.now();
  // Charge the admission day. A late answer cannot reset the new UTC day.
  const [result]=await db.batch([
    sql(`UPDATE atlas_travelers SET
      free_used=free_used+(SELECT free FROM atlas_question_holds WHERE id=?),
      answered_today=CASE WHEN question_day>? THEN answered_today WHEN question_day=? THEN answered_today+1 ELSE 1 END,
      question_day=MAX(question_day,?)
      WHERE home=? AND EXISTS(SELECT 1 FROM atlas_question_holds WHERE id=? AND home=? AND period>=0 AND expires>?)`,
      id,today,today,today,home,id,home,now),
    release(db,'atlas_question_holds',operation,now)
  ]);
  if(!result.meta.changes)fail(401);
}

function question(body) {
  const parsed=input.safeParse(body);
  if(!parsed.success||parsed.data.messages.some(m=>privateQuestion(m.content)))fail(400);
  const {draft}=parsed.data;
  if(draft){
    if([...draft.mustSee,...draft.excluded,...draft.details.flatMap(d=>d.stops??[])].some(id=>!placeIds.has(id)))fail(400);
    // Also strip suggestions from older clients. Only the day, time and
    // catalog IDs can cross this boundary, even on the next turn.
    draft.details=draft.details.map(({day,stops,startTime})=>({day,stops,startTime}));
  }
  return parsed.data;
}

export async function answer(env,data,request,clientSignal) {
  const {enabled,key,model,fairUse}=agentSettings(env);
  if(!enabled)fail(503);
  const {token,requestId,...body}=data,db=env.DB;
  const {home}=await authenticate(db,token);
  const parsed=question(body);
  const signal=AbortSignal.any([clientSignal,AbortSignal.timeout(55000)]);
  if(signal.aborted)fail(408);
  const operation=await attempt(env,'helper',home,requestId);
  const hold=await reserve(env,home,fairUse,operation,body);
  if(hold.previous)return hold.previous;
  let completed=false,unresolved=false;
  try {
    // Count an admitted question once, even when tools require several calls.
    await statement(db,'INSERT INTO atlas_daily(day,questions) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET questions=questions+1',
      hold.today).run();
    const upstream=meteredProvider(env,'helper',hold.member,request);
    const output=await runAgent(parsed,{key,model,request:upstream,signal,onUnresolved:()=>{unresolved=true}});
    const publish=await prepareReply(env,operation,body,output);
    signal.throwIfAborted();
    if(!unresolved){
      await finish(db,hold);
      completed=true;
    }
    publish();
    return output;
  }catch(error){
    if(signal.aborted)fail(408);
    if(error.status===429||error.status===401)throw error;
    fail(error.message==='LIMIT'?429:502);
  }finally{
    if(!completed)await release(db,'atlas_question_holds',operation).run();
  }
}
