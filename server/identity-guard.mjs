import {fail,keyed,statement,valid} from './access.mjs';

// A distinct HMAC domain. Never return the stored verifier to a client.
export const identityVerifier=env=>keyed(env,'atlas-identity-guard-v1');
const priorIdentity=`EXISTS (SELECT 1 FROM atlas_identities)
  OR EXISTS (SELECT 1 FROM atlas_free_history)
  OR EXISTS (SELECT 1 FROM atlas_challenges)
  OR EXISTS (SELECT 1 FROM atlas_sessions)
  OR EXISTS (SELECT 1 FROM atlas_travelers WHERE store_ref IS NOT NULL)`;

export async function identityPaused(env){
  try{
    const {DB:db,ATLAS_IDENTITY_SECRET:secret}=env;
    const read=()=>statement(db,'SELECT verifier FROM atlas_identity_guard WHERE id=1').first();
    let saved=await read();
    if(typeof secret!=='string'||secret.trim().length<32){
      // A legacy installation with only private keys needs no identity secret.
      return !!saved||!!(await statement(db,'SELECT 1 WHERE '+priorIdentity).first());
    }
    const expected=await identityVerifier(env);
    if(!saved){
      // Never guess a pre-0014 database's original key. Enrol an existing
      // identity store only after explicit confirmation on the original host.
      // The conditional insert and re-read also handle competing first starts.
      const confirmed=env.ATLAS_IDENTITY_ENROLLMENT==='verified-original-0014';
      await statement(db,`INSERT INTO atlas_identity_guard(id,verifier)
        SELECT 1,? WHERE ?=1 OR NOT (${priorIdentity}) ON CONFLICT(id) DO NOTHING`,
        expected,Number(confirmed)).run();
      saved=await read();
    }
    if(!valid(saved?.verifier))return true;
    let diff=0;
    for(let i=0;i<expected.length;i++)diff|=expected.charCodeAt(i)^saved.verifier.charCodeAt(i);
    return diff!==0;
  }catch{
    // Only a confirmed missing schema is a persistent pause. A failed
    // verifier read, enrolment or schema probe must still refuse sign-in.
    if(!env.DB)return true;
    try{
      const migration=await statement(env.DB,
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='atlas_identity_guard'").first();
      if(!migration)return true;
    }catch{/* The database itself may be temporarily unavailable. */}
    fail(503,'sign_in_retry');
  }
}

export async function requireIdentity(env){
  if(await identityPaused(env))fail(503,'sign_in_paused');
}
