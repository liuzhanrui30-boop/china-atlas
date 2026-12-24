import {applyItems,capture,readState,saveState,selectAccount,type Action,type Disk} from './backupDevice';
import {acknowledge,reconcile,type Baseline} from './backupMerge';
import {stable,type Change,type Snapshot} from './backupSchema';

export type Request={action:Action|'read'|'write'|'download';version?:number;changes?:Change[]};
export type Transport=(data:Request)=>Promise<unknown>;
export type SyncStatus='off'|'waiting'|'failed'|'saved';
export type Session={db:Disk;account:string;active:()=>boolean;request:Transport;refresh:()=>void};
export function decide(db:Disk,account:string,allow:boolean,copy=false){
  const switched=selectAccount(db,account,copy,db.read('language')==='zh');
  const state=readState(db);
  state.choices[account]=allow;
  if(allow)state.action='start';
  saveState(db,state);
  return switched;
}

export function command(db:Disk,account:string,action:Action){
  const state=readState(db);
  if(state.owner!==account)throw Error('account');
  state.action=action;
  if(action==='exclude')state.scrub=true;
  if(action==='include'||action==='erase')delete state.scrub;
  state.choices[account]=action!=='stop'&&action!=='erase';
  saveState(db,state);
}

export async function syncOnce({db,account,request,active,refresh}:Session):Promise<SyncStatus>{
  const load=()=>{
    const s=readState(db);
    if(!active()||s.owner!==account)throw Error('account');
    return s;
  };
  const read=async(cache?:Baseline):Promise<Snapshot>=>{
    const version=cache?.version;
    const snapshot=await request(version===undefined?{action:'read'}:{action:'read',version}) as Snapshot|{version:number;unchanged:true};
    if('unchanged' in snapshot){
      if(snapshot.unchanged!==true||!cache||cache.generation===undefined||version===undefined||snapshot.version!==version)
        throw Error('backup');
      // Only completed reads of an enabled account are cached. Local edits
      // still need comparing, even if no other device has written anything.
      return {account,version,generation:cache.generation,enabled:true,notes:cache.notes,
        rows:cache.rows.map(row=>({...row,deleted:row.payload===null,updated:0}))};
    }
    if(snapshot.account!==account)throw Error('account');
    return snapshot;
  };
  const first=load();
  if(!first.choices[account]&&!first.action)return 'off';
  let remote=await read(first.action||first.base.pending?undefined:first.base);
  let state=load();
  if(first.base.version!==state.base.version||first.action!==state.action)return 'waiting';
  const action=state.action;
  // Erasing cloud copies is not a deletion of every device's trips. An
  // offline device must not replay its old queue into a new backup either.
  if(state.base.generation!==undefined&&remote.generation!==state.base.generation){
    state.base={generation:remote.generation,notes:false,rows:[]};
    delete state.scrub;
    saveState(db,state);
    if(action!=='start'){
      delete state.action;
      state.choices[account]=false;
      saveState(db,state);
      return 'off';
    }
  }
  // A later offline Stop must not cancel a queued privacy withdrawal.
  if(state.scrub&&action!=='exclude'&&remote.notes){
    await request({action:'exclude',version:remote.version});
    if(load().action!==action)return 'waiting';
    remote=await read();
    state=load();
    if(state.action!==action)return 'waiting';
  }
  if(action){
    const satisfied=action==='start'?remote.enabled:action==='include'?remote.notes:
      action==='exclude'?!remote.notes:action==='stop'?!remote.enabled:!remote.enabled&&!remote.rows.length;
    if(!satisfied){
      await request({action,version:remote.version});
      if(load().action!==action)return 'waiting';
      remote=await read();
    }
    state=load();
    if(state.action!==action)return 'waiting';
    delete state.action;
    delete state.scrub;
    if(action==='erase')state.base={generation:remote.generation,notes:false,rows:[]};
    saveState(db,state);
  }
  if(!remote.enabled||!state.choices[account]){
    state.choices[account]=false;
    saveState(db,state);
    return 'off';
  }
  // No await between capturing local changes and committing incoming items.
  // A change made while fetching is therefore included in this comparison.
  const local=capture(db);
  const {changes,baseline,result,conflict}=reconcile(local,state.base,remote,db.read('language')==='zh');
  const changed=applyItems(db,local,result);
  state.base=baseline;
  if(conflict)state.notice=true;
  saveState(db,state);
  if(changed)refresh();
  if(changes.length){
    const ack=await request({action:'write',version:remote.version,changes}) as {version:number};
    state=load();
    if(state.base.pending?.version!==remote.version||
        stable(state.base.pending.changes)!==stable(changes))return 'waiting';
    acknowledge(state.base,ack.version);
    saveState(db,state);
    // A newer local edit was never part of this acknowledgement.
    if(state.action)return 'waiting';
  }
  return 'saved';
}

// One trailing request after a burst. A continuous session gets a checkpoint
// every 30 seconds. Edits cannot shorten an offline retry delay.
export function scheduler(run:()=>Promise<boolean>,clock=()=>performance.now()){
  let timer:ReturnType<typeof setTimeout>|undefined,first:number|undefined;
  let running=false,again=false,closed=false,delay=0,retryAt=0;
  function schedule(ms:number){
    clearTimeout(timer);
    if(!closed)timer=setTimeout(flush,ms);
  }
  async function flush(){
    if(closed)return;
    clearTimeout(timer);first=undefined;
    if(running){again=true;return}
    running=true;
    const done=await run().catch(()=>false);
    running=false;
    delay=done?0:Math.min(120000,delay?delay*2:3000);
    retryAt=clock()+delay;
    if(!done||again){again=false;schedule(delay||1500)}
  }
  return {
    edit(){
      const now=clock();
      first??=now;
      schedule(Math.max(retryAt-now,Math.min(1800,first+30000-now)));
    },
    flush,
    close(){closed=true;clearTimeout(timer)}
  };
}
