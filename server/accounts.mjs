import {rememberDeletion} from './archive-protection.mjs';
import {authenticate,day,digest,fail,limitSignup,randomKey,statement,validDevice} from './access.mjs';
import {challenge,signInMethods,verifyIdentity} from './identity.mjs';
import {requireIdentity} from './identity-guard.mjs';
import {appleGrant,confirmAppleRevoke} from './apple.mjs';

const sessionLifetime=30*day;

// Restore a deleted identity's allowance only to its verified owner. Linking
// cannot erase the higher count or change the balance under an in-flight answer.
function restore(sql,identity,home) {
  return [
    sql(`UPDATE atlas_travelers SET free_used=MAX(free_used,COALESCE(
      (SELECT used FROM atlas_free_history WHERE identity=?),0))
      WHERE home=? AND EXISTS(SELECT 1 FROM atlas_identities WHERE identity=? AND home=?)`,
      identity,home,identity,home),
    sql(`DELETE FROM atlas_free_history WHERE identity=?
      AND EXISTS(SELECT 1 FROM atlas_identities WHERE identity=? AND home=?)`,identity,identity,home)
  ];
}

async function unlink(db,token,provider) {
  const {home}=await authenticate(db,token);
  const sql=(query,...params)=>statement(db,query,...params);
  // A final unlink needs proof that the original private key is still held.
  // Apply the same guard to every write in the transaction, including history.
  const allowed=`SELECT i.identity FROM atlas_identities i JOIN atlas_travelers t ON t.home=i.home
    WHERE i.home=? AND i.provider=? AND (t.digest=? OR EXISTS
      (SELECT 1 FROM atlas_identities other WHERE other.home=t.home AND other.provider<>i.provider))
      AND NOT EXISTS(SELECT 1 FROM atlas_question_holds h WHERE h.home=t.home AND h.period>=0 AND h.expires>?)`;
  const args=[home,provider,await digest(token),Date.now()];
  const result=await db.batch([
    sql(`INSERT INTO atlas_free_history(identity,used)
      SELECT identity,t.free_used FROM (${allowed}) a JOIN atlas_travelers t ON t.home=?
      WHERE t.free_used>0 ON CONFLICT(identity) DO UPDATE SET used=MAX(used,excluded.used)`,...args,home),
    sql(`DELETE FROM atlas_limits WHERE bucket IN (SELECT 'mail:'||identity FROM (${allowed}))`,...args),
    sql(`DELETE FROM atlas_challenges WHERE (link_home=? OR identity IN (${allowed})) AND EXISTS(${allowed})`,home,...args,...args),
    // Sessions issued before unlink have no provider label. Revoke all of them.
    sql(`DELETE FROM atlas_sessions WHERE home=? AND EXISTS(${allowed})`,home,...args),
    sql(`DELETE FROM atlas_identities WHERE identity IN (${allowed})`,...args)
  ]);
  if(!result.at(-1).meta.changes)fail(409);
  return {unlinked:true};
}

export async function accountAction(env,data,client,request) {
  const db=env.DB,sql=(query,...args)=>statement(db,query,...args);
  const {action,provider,device}=data;
  const signup=()=>sql('INSERT INTO atlas_daily(day,accounts) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET accounts=accounts+1',
    Math.floor(Date.now()/day)*day);
  if(action!=='unlink')await requireIdentity(env);
  const methods=signInMethods(env);
  if(action==='create'){
    if(Object.values(methods).some(Boolean))fail(403);
    await limitSignup(env,client,device);
    const token=randomKey(),home=crypto.randomUUID();
    await db.batch([sql('INSERT INTO atlas_travelers(digest,home,room) VALUES(?,?,?)',await digest(token),home,home),signup()]);
    return {token,room:home,owner:true,revision:0,code:null,...(data.backup===true?{backupAccount:home}:{})};
  }
  if(typeof provider!=='string'||!Object.hasOwn(methods,provider))fail(400);
  if(action==='unlink')return unlink(db,data.token,provider);
  if(!methods[provider])fail(503);
  if(action==='challenge'){
    const home=data.token===undefined?null:(await authenticate(db,data.token)).home;
    return challenge(env,data,home,client);
  }
  if(action==='signIn'&&(data.token!==undefined||!validDevice(device)))fail(400);
  const target=action==='link'?(await authenticate(db,data.token)).home:null;
  const verified=await verifyIdentity(env,data,target,request);
  const {identity}=verified;
  if(target){
    const grant=await appleGrant(env,verified,target,data.authorizationCode,request,true);
    const [linked]=await db.batch([
      sql(`INSERT INTO atlas_identities(identity,home,provider)
        SELECT ?,home,? FROM atlas_travelers WHERE home=? AND NOT EXISTS
        (SELECT 1 FROM atlas_question_holds WHERE home=? AND period>=0 AND expires>?)
        ON CONFLICT DO NOTHING`,identity,provider,target,target,Date.now()),
      ...grant,
      ...restore(sql,identity,target)
    ]);
    if(!linked.meta.changes)fail(409);
    return {linked:true};
  }

  // Matching is by the provider's verified subject only. An email claim in an
  // identity token is never sufficient to take over another sign-in method.
  const existing=await sql('SELECT home FROM atlas_identities WHERE identity=?',identity).first();
  const home=existing?.home??crypto.randomUUID();
  const token=randomKey(),session=await digest(token);
  const create=[];
  if(!existing){
    await limitSignup(env,client,device);
    // A provider-only account has no permanent bearer key.
    create.push(
      sql('INSERT INTO atlas_travelers(digest,home,room) VALUES(?,?,?)',crypto.randomUUID(),home,home),
      sql('INSERT INTO atlas_identities(identity,home,provider) VALUES(?,?,?)',identity,home,provider),
      signup(),...restore(sql,identity,home)
    );
  }
  const grant=await appleGrant(env,verified,home,data.authorizationCode,request);
  try{
    const result=await db.batch([...create,...grant,
      sql(`INSERT INTO atlas_sessions(digest,home,expires)
        SELECT ?,home,? FROM atlas_identities WHERE identity=? AND home=?`,session,Date.now()+sessionLifetime,identity,home),
      ...verified.apple?[sql(`INSERT INTO atlas_apple_sessions(digest,identity)
        SELECT digest,? FROM atlas_sessions WHERE digest=? AND home=?`,identity,session,home)]:[]
    ]);
    if(!result.at(-1).meta.changes)fail(401);
  }catch(error){
    // A simultaneous first sign-in may have claimed the unique identity. The
    // losing transaction has rolled back including its traveler and session.
    if(!existing&&await sql('SELECT 1 FROM atlas_identities WHERE identity=?',identity).first())fail(409);
    throw error;
  }
  return {token};
}

export function deletionStatements(home,sql) {
  // Write the minimum anti-reset record and remove credentials and trip data
  // in one transaction. Explicit deletes also work when foreign keys are off.
  return [
    sql(`INSERT INTO atlas_free_history(identity,used)
      SELECT i.identity,t.free_used FROM atlas_identities i JOIN atlas_travelers t ON t.home=i.home
      WHERE t.home=? AND t.free_used>0
      ON CONFLICT(identity) DO UPDATE SET used=MAX(used,excluded.used)`,home),
    sql('UPDATE atlas_travelers SET room=home WHERE room=?',home),
    sql(`DELETE FROM atlas_limits WHERE bucket IN (?,?) OR bucket IN
      (SELECT 'mail:'||identity FROM atlas_identities WHERE home=?)`,'ai:'+home,'lost-answer:'+home,home),
    sql(`DELETE FROM atlas_challenges WHERE link_home=? OR identity IN
      (SELECT identity FROM atlas_identities WHERE home=?)`,home,home),
    sql('DELETE FROM atlas_question_holds WHERE home=?',home),
    sql('DELETE FROM atlas_translation_slots WHERE subject=?','account:'+home),
    sql('DELETE FROM atlas_backup_items WHERE account=?',home),
    sql('DELETE FROM atlas_backup_state WHERE account=?',home),
    sql('DELETE FROM atlas_sessions WHERE home=?',home),
    sql('DELETE FROM atlas_entitlements WHERE home=?',home),
    sql('DELETE FROM atlas_identities WHERE home=?',home),
    sql('DELETE FROM atlas_travelers WHERE home=?',home)
  ];
}

export async function deleteAccount(db,home,env,request){
  await rememberDeletion(env,{kind:'account',home});
  const sql=(query,...args)=>statement(db,query,...args);
  const [grant]=await db.batch([
    sql(`SELECT i.identity,t.client,t.sealed FROM atlas_identities i
      LEFT JOIN atlas_apple_tokens t ON t.identity=i.identity WHERE i.home=? AND i.provider='apple'`,home),
    ...deletionStatements(home,sql)
  ]);
  const apple=grant.results?.[0];
  return apple&&!await confirmAppleRevoke(env,home,apple,request)?{deleted:true,removeAppleAccess:true}:{deleted:true};
}
