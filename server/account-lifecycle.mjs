import {authenticate,digest,fail,randomKey,statement,valid} from './access.mjs';
import {storeStatus} from './store-membership.mjs';
import {deleteAccount} from './accounts.mjs';
import {deletionMethods,verifyIdentity} from './identity.mjs';
import {identityPaused,requireIdentity} from './identity-guard.mjs';

export async function reviewPlay(db,home) {
  // Billing can resume during a hold or pause. A missed renewal can also
  // leave a stale end date. Keep the existing deletion response field.
  const row=await statement(db,`SELECT
    MAX(CASE WHEN p.purchase_id IS NULL THEN 1 ELSE 0 END) AS subscription,
    MAX(CASE WHEN p.settlement='owned' AND e.member_until>? THEN 1 ELSE 0 END) AS pass
    FROM atlas_entitlements e LEFT JOIN atlas_play_passes p ON p.purchase_id=e.purchase_id
    WHERE e.home=? AND e.store='play' AND e.state NOT IN ('expired','refunded','replaced')`,Date.now(),home).first();
  return {playMember:!!row.subscription,...row.pass?{playPass:true}:{}};
}

async function reviewStores(env,home){
  const play=await reviewPlay(env.DB,home);
  const apple=await storeStatus(env.DB,home,Date.now(),env.ATLAS_APPLE_ALLOW_SANDBOX==='1');
  return {...play,...apple.subscription?{appleSubscription:true}:{},...apple.passes.length?{applePass:true}:{}};
}

async function prepareDelete(env,data,request) {
  const db=env.DB;
  if(data.token!==undefined){
    if(data.provider!==undefined)fail(400);
    const {home}=await authenticate(db,data.token);
    return reviewStores(env,home);
  }

  await requireIdentity(env);
  const {email,googleClientId}=deletionMethods(env);
  if(data.provider==='email'){
    if(!email)fail(503);
  }else if(data.provider==='google'){
    if(!googleClientId)fail(503);
  }else fail(400);
  // The same nonce, code and token checks as sign-in, with no registration
  // or login session. A deletion proof is never a general-purpose credential.
  const {identity}=await verifyIdentity(env,data,null,request);
  const deletionToken=randomKey();
  const row=await statement(db,`INSERT INTO atlas_challenges(digest,provider,link_home,expires)
    SELECT ?,'delete',home,? FROM atlas_identities WHERE identity=? AND provider=?
    RETURNING link_home AS home`,await digest(deletionToken),Date.now()+600000,identity,data.provider).first();
  if(!row)fail(401);
  return {...await reviewStores(env,row.home),deletionToken};
}

export async function accountLifecycle(env,data,request) {
  const {action,token,deletionToken}=data,db=env.DB;
  switch(action){
    case 'signOut':
    case 'signOutAll': {
      const {home}=await authenticate(db,token);
      // Permanent keys live in atlas_travelers. Neither action revokes one.
      if(action==='signOutAll')await statement(db,'DELETE FROM atlas_sessions WHERE home=?',home).run();
      else await statement(db,'DELETE FROM atlas_sessions WHERE home=? AND digest=?',home,await digest(token)).run();
      return {signedOut:true};
    }
    case 'deletionMethods':return await identityPaused(env)?
      {email:false,googleClientId:null,signInPaused:true}:deletionMethods(env);
    case 'prepareDelete':return prepareDelete(env,data,request);
    case 'delete': {
      if(deletionToken===undefined)return;
      if(token!==undefined||!valid(deletionToken))fail(400);
      await requireIdentity(env);
      const row=await statement(db,`DELETE FROM atlas_challenges WHERE provider='delete'
        AND digest=? AND expires>? RETURNING link_home AS home`,await digest(deletionToken),Date.now()).first();
      if(!row)fail(401);
      return deleteAccount(db,row.home,env,request);
    }
  }
}
