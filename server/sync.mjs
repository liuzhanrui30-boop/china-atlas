import {randomBytes,createHash} from 'node:crypto';
import {require as load} from 'tsx/cjs/api';
const {readSharedTrip,tripCode}=load('../src/transfer.ts',import.meta.url);
const {places}=load('../src/catalog.ts',import.meta.url);
const hash=s=>createHash('sha256').update(s).digest('hex');
const key=()=>randomBytes(32).toString('hex');
export function handleSync(db,body) {
  db.exec(`CREATE TABLE IF NOT EXISTS atlas_accounts(id TEXT PRIMARY KEY,room TEXT);
  CREATE TABLE IF NOT EXISTS atlas_rooms(id TEXT PRIMARY KEY,revision INTEGER,code TEXT,invite TEXT,expiry INTEGER);`);
  const run=(sql,...p)=>db.prepare(sql).run(...p);
  const get=(sql,...p)=>db.prepare(sql).get(...p);
  const {action,token,invite,revision,code}=body;
  if(action==='create'){
    const token=key(),id=hash(token);
    run('INSERT INTO atlas_accounts VALUES (?,?)',id,id);
    run('INSERT INTO atlas_rooms VALUES (?,0,NULL,NULL,NULL)',id);
    return {token};
  }
  if(typeof token!=='string'||token.length!==64)throw Error('auth');
  const id=hash(token);
  const account=get('SELECT room FROM atlas_accounts WHERE id=?',id);
  if(!account)throw Error('auth');
  let room=account.room;
  if(action==='join'){
    if(typeof invite!=='string'||invite.length!==64)throw Error('invite');
    const target=get('SELECT id FROM atlas_rooms WHERE invite=? AND expiry>?',hash(invite),Date.now());
    if(!target||target.id===id)throw Error('invite');
    if(!run('UPDATE atlas_rooms SET invite=NULL WHERE id=? AND invite=?',target.id,hash(invite)).changes)throw Error('invite');
    room=target.id;
    run('UPDATE atlas_accounts SET room=? WHERE id=?',room,id);
  }
  if(action==='leave'){
    room=id;run('UPDATE atlas_accounts SET room=id WHERE id=?',id);
  }
  if(action==='delete'||action==='revoke'){
    run('UPDATE atlas_accounts SET room=id WHERE room=?',id);
    run('UPDATE atlas_rooms SET invite=NULL WHERE id=?',id);
    if(action==='delete'){
      run('DELETE FROM atlas_rooms WHERE id=?',id);
      run('DELETE FROM atlas_accounts WHERE id=?',id);
      return {deleted:true};
    }
    room=id;
  }
  if(action==='invite'&&room===id){
    const fresh=key();
    run('UPDATE atlas_rooms SET invite=?,expiry=? WHERE id=?',hash(fresh),Date.now()+86400000,id);
    return {invite:fresh};
  }
  if(action==='push'){
    const trip=typeof code==='string'&&readSharedTrip(code,places);
    if(!trip||!Number.isInteger(revision)||body.room!==hash(room))throw Error('invalid');
    if(!run('UPDATE atlas_rooms SET revision=revision+1,code=? WHERE id=? AND revision=?',tripCode(trip),room,revision).changes)throw Error('conflict');
  }
  const result=get('SELECT revision,code FROM atlas_rooms WHERE id=?',room);
  return {...result,owner:room===id,room:hash(room)};
}
export async function syncRequest(req,res,db,json){
 if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')return json(res,415,{});
 const parts=[];let bytes=0;
 for await(const part of req.iterator({destroyOnReturn:false})){
   if((bytes+=part.length)>14000){req.resume();return json(res,413,{})}
   parts.push(part);
 }
 try{
   const input=JSON.parse(Buffer.concat(parts).toString());
   db.exec('BEGIN IMMEDIATE');
   const output=handleSync(db,input);
   db.exec('COMMIT');
   return json(res,200,output);
 }catch(e){
   if(db.isTransaction)db.exec('ROLLBACK');
   return json(res,e.message==='conflict'?409:400,{error:'Unable to sync'});
 }
}
