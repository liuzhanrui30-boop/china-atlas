import {rememberDeletion} from './archive-protection.mjs';
import {authenticate,day,digest,fail,statement} from './access.mjs';
import {itemKey,kinds,project,validId,withoutNotes} from '../src/backupSchema.ts';
import {completedFor} from '../src/regionTasks.ts';

const encoder=new TextEncoder();
const bytes=value=>encoder.encode(JSON.stringify(value)).byteLength;
const fields=(o,allowed)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>allowed.includes(k));
const writeActions=['start','include','exclude','stop','erase','write'];

// Read policy and items from a single SQLite snapshot, including empty accounts.
// An expired marker is absent even if the most recent sweep was interrupted.
async function read(sql,account,cutoff){
  const {results}=await sql(`SELECT s.version,s.generation,s.enabled,s.notes,s.receipt,
      i.kind,i.item_id AS id,i.revision,i.updated,i.deleted,i.payload
    FROM atlas_travelers t LEFT JOIN atlas_backup_state s ON s.account=t.home
    LEFT JOIN atlas_backup_items i ON i.account=t.home AND (i.deleted=0 OR i.updated>?)
    WHERE t.home=? ORDER BY i.kind,i.item_id`,cutoff,account).all();
  const state=results[0];
  if(!state)fail(401);
  return {account,version:state.version??0,generation:state.generation??0,enabled:!!state.enabled,notes:!!state.notes,receipt:state.receipt,
    rows:results.filter(r=>r.kind).map(({kind,id,revision,updated,deleted,payload})=>
      ({kind,id,revision,updated,deleted:!!deleted,payload:deleted?null:JSON.parse(payload)}))};
}

function validate(rows){
  if(rows.size>200)fail(413);
  let total=0;
  for(const row of rows.values()){
    if(row.deleted)continue;
    const size=bytes(row.payload);
    if(size>100000||(total+=size)>2000000)fail(413);
    if(row.kind==='spending'||row.kind==='checklist'){
      const trip=rows.get(row.id)?.payload;
      if(!trip)fail(400);
      if(row.kind==='checklist'&&trip.plan){
        const list=row.payload.checked;
        if(list.length>20||completedFor(trip.plan,list).length!==list.length)fail(400);
      }
    }
  }
}

function edits(data,current,now){
  const rows=new Map(current.rows.map(r=>[itemKey(r),r])),changed=new Map();
  function set(kind,id,payload){
    const entry={kind,id,payload,updated:now,deleted:payload===null,revision:current.version+1};
    changed.set(itemKey(entry),entry);
    rows.set(itemKey(entry),entry);
  }
  if(data.action==='write'){
    if(!current.enabled)fail(403);
    if(!Array.isArray(data.changes)||!data.changes.length)fail(400);
    if(data.changes.length>200)fail(413);
    for(const change of data.changes){
      if(!fields(change,['kind','id','revision','payload']))fail(400);
      const {kind,id,revision,payload}=change;
      if(!kinds.includes(kind)||!validId(kind,id)||changed.has(itemKey(change)))fail(400);
      const old=rows.get(itemKey(change));
      if(revision!==(old?.revision??0))fail(409);
      if(payload===null){
        if(!old||old.deleted)fail(400);
        set(kind,id,null);
      }else{
        if(!payload)fail(400);
        if(bytes(payload)>100000)fail(413);
        try{set(kind,id,project(kind,id,payload,current.notes,true))}catch{fail(400)}
      }
    }
  }
  if(data.action==='exclude'){
    // Rebuild from the positive list. Nested descriptions and saved schedules
    // follow exactly the same rules as a device with private backup disabled.
    for(const row of current.rows)if(!row.deleted){
      const clean=withoutNotes(row.kind,row.id,row.payload);
      if(JSON.stringify(clean)!==JSON.stringify(row.payload))set(row.kind,row.id,clean);
    }
  }
  validate(rows);
  return [...changed.values()];
}

// A scheduled batch uses the partial expiry index. On unscheduled hosts run
// one bounded batch per minute of activity. Competing isolates are harmless:
// both statements choose the same ordered rows inside one transaction.
export async function sweepBackup(db,now=Date.now(),account){
  const cutoff=now-90*day;
  const index=account?'atlas_backup_account_expiry':'atlas_backup_expiry';
  const from=' FROM atlas_backup_items INDEXED BY '+index+' WHERE deleted=1 AND updated<=?'+(account?' AND account=?':'')+
    ' ORDER BY updated,rowid LIMIT '+(account?200:128);
  const args=account?[cutoff,account]:[cutoff];
  const [,removed]=await db.batch([
    statement(db,'UPDATE atlas_backup_state SET version=version+1,receipt=NULL WHERE account IN (SELECT account'+from+')',...args),
    statement(db,'DELETE FROM atlas_backup_items WHERE rowid IN (SELECT rowid'+from+') RETURNING rowid',...args)
  ]);
  // Count only source rows. D1 also charges the snapshot trigger writes.
  return removed.results.length;
}
const nextSweep=new WeakMap();
export async function occasionalSweep(env,now=Date.now()){
  if(env.ASSETS||!env.DB||now<(nextSweep.get(env.DB)??0))return;
  nextSweep.set(env.DB,now+60000);
  await sweepBackup(env.DB,now);
}

export async function backup({env,data,json}){
  const db=env.DB,sql=(q,...params)=>statement(db,q,...params);
  const {home}=await authenticate(db,data.token);
  const {action,version}=data;
  const reading=action==='read'||action==='download';
  if(!reading&&!writeActions.includes(action))fail(400);
  if(!fields(data,['token','action',...action==='download'?[]:['version'],...action==='write'?['changes']:[]]))fail(400);
  if((!reading||version!==undefined)&&(!Number.isSafeInteger(version)||version<0))fail(400);
  const now=Date.now(),cutoff=now-90*day;
  if(action==='read'&&version!==undefined){
    // A cached reader must notice its own expired markers even between jobs.
    const state=await sql(`SELECT coalesce(s.version,0) AS version,
      EXISTS(SELECT 1 FROM atlas_backup_items i WHERE i.account=t.home AND i.deleted=1 AND i.updated<=?) AS expired
      FROM atlas_travelers t LEFT JOIN atlas_backup_state s ON s.account=t.home WHERE t.home=?`,cutoff,home).first();
    if(!state)fail(401);
    if(state.expired)await sweepBackup(db,now,home);
    else if(version===state.version)return json({version,unchanged:true});
  }
  const {receipt,...current}=await read(sql,home,cutoff);
  if(reading){
    if(action==='read')return json(current);
    const traveler=await sql('SELECT revision,code,free_used AS freeAnswersUsed FROM atlas_travelers WHERE home=?',home).first();
    if(!traveler)fail(401);
    const methods=await sql('SELECT provider FROM atlas_identities WHERE home=?',home).all();
    return json({backup:current,ownedRoute:{code:traveler.code,revision:traveler.revision},
      freeAnswersUsed:traveler.freeAnswersUsed,methods:methods.results.map(r=>r.provider)});
  }
  const confirmation=await digest(JSON.stringify([action,version,data.changes]));
  if(version!==current.version){
    if(receipt===confirmation)return json({version:current.version});
    fail(409);
  }
  if(action==='include'&&!current.enabled)fail(403);
  const changed=edits(data,current,now);
  const enabled=action==='start'||current.enabled&&!['stop','erase'].includes(action);
  const notes=action==='include'||current.notes&&!['exclude','erase'].includes(action);
  // Keep only deletion instructions, never the deleted payload. Version
  // bounds prevent an old instruction from erasing a subsequent recreation.
  const removed=changed.filter(row=>row.deleted).map(({kind,id})=>[kind,id]);
  if(action==='erase'||action==='exclude'||removed.length)
    await rememberDeletion(env,{kind:'backup',home,version,action,removed});
  const writer=crypto.randomUUID();
  // Only the winner can write any items. The snapshot whose totals were
  // checked above is protected by the account version, even for different IDs.
  // A unique writer stamp also guards simultaneous copies of the SAME request.
  const guard='EXISTS(SELECT 1 FROM atlas_backup_state WHERE account=? AND writer=?)';
  const actions=[
    sql(`INSERT OR IGNORE INTO atlas_backup_state(account) SELECT home FROM atlas_travelers WHERE home=?`,home),
    sql(`UPDATE atlas_backup_state SET version=version+1,generation=generation+?,enabled=?,notes=?,writer=?,receipt=?
         WHERE account=? AND version=?`,+(action==='erase'),+enabled,+notes,writer,confirmation,home,version)
  ];
  if(action==='erase')actions.push(sql('DELETE FROM atlas_backup_items WHERE account=? AND '+guard,home,home,writer));
  for(const r of changed)actions.push(sql(`INSERT INTO atlas_backup_items(account,kind,item_id,revision,updated,deleted,payload)
    SELECT ?,?,?,?,?,?,? WHERE ${guard}
    ON CONFLICT(account,kind,item_id) DO UPDATE SET revision=excluded.revision,updated=excluded.updated,
    deleted=excluded.deleted,payload=excluded.payload`,home,r.kind,r.id,r.revision,now,+r.deleted,
    r.deleted?null:JSON.stringify(r.payload),home,writer));
  const [,claim]=await db.batch(actions);
  if(!claim.meta.changes){
    const latest=await sql('SELECT receipt FROM atlas_backup_state WHERE account=?',home).first();
    if(latest?.receipt!==confirmation)fail(409);
  }
  return json({version:version+1});
}
