import {authenticate,digest,fail,randomKey,statement,valid} from './access.mjs';
import {deleteAccount} from './accounts.mjs';
import {deletionMethods,verifyIdentity} from './identity.mjs';

async function review(db,home) {
  // Billing can resume during a hold or pause. A missed renewal can also
  // leave a stale end date. Keep the existing deletion response field.
  const warning=await statement(db,`SELECT 1 FROM atlas_entitlements
    WHERE home=? AND store='play' AND state NOT IN ('expired','refunded','replaced') LIMIT 1`,home).first();
  return {playMember:!!warning};
}

async function prepareDelete(env,data,request) {
  const db=env.DB;
  if(data.token!==undefined){
    if(data.provider!==undefined)fail(400);
    const {home}=await authenticate(db,data.token);
    return review(db,home);
  }

  const {email,googleClientId}=deletionMethods(env);
  if(data.provider==='email'){
    if(!email)fail(503);
  }else if(data.provider==='google'){
    if(!googleClientId)fail(503);
  }else fail(400);
  // The same nonce, code and token checks as sign-in, with no registration
  // or login session. A deletion proof is never a general-purpose credential.
  const identity=await verifyIdentity(env,data,null,request);
  const deletionToken=randomKey();
  const row=await statement(db,`INSERT INTO atlas_challenges(digest,provider,link_home,expires)
    SELECT ?,'delete',home,? FROM atlas_identities WHERE identity=? AND provider=?
    RETURNING link_home AS home`,await digest(deletionToken),Date.now()+600000,identity,data.provider).first();
  if(!row)fail(401);
  return {...await review(db,row.home),deletionToken};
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
    case 'deletionMethods':return deletionMethods(env);
    case 'prepareDelete':return prepareDelete(env,data,request);
    case 'delete': {
      if(deletionToken===undefined)return;
      if(token!==undefined||!valid(deletionToken))fail(400);
      const row=await statement(db,`DELETE FROM atlas_challenges WHERE provider='delete'
        AND digest=? AND expires>? RETURNING link_home AS home`,await digest(deletionToken),Date.now()).first();
      if(!row)fail(401);
      return deleteAccount(db,row.home);
    }
  }
}
