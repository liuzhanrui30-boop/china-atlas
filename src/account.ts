import { useSyncExternalStore } from 'react';
import { readDevice, readKey, storeDevice, storeKey } from './keyStore';
import { syncURL } from './endpoints';

export type Snapshot={room:string;revision:number;owner:boolean;code?:string;members?:number};
type State={snapshot?:Snapshot;remembered:boolean;restoring:boolean;offline:boolean;epoch:number;storageError?:boolean};
const initial:State={remembered:false,restoring:true,offline:false,epoch:0};
let state=initial, key='', started=false, sequence=0;
const listeners=new Set<()=>void>();
const subscribe=(fn:()=>void)=>{listeners.add(fn);return ()=>{listeners.delete(fn)}};
function update(patch:Partial<State>){
  state={...state,...patch};
  for(const fn of listeners)fn();
}
export function useAccount(){
  return useSyncExternalStore(subscribe,()=>state,()=>initial);
}
export function plannerAccess(endpoint:string){
  return endpoint===syncURL.replace(/\/sync$/, '/plan')&&state.snapshot?key:'';
}
export const validKey=(value:string)=>/^[a-f0-9]{64}$/.test(value);
export function myKey(){return key}
let installation:Promise<string>|undefined;
// A resettable signup rate-limit hint, independent of the user's account key.
async function signupDevice(){
  const saved=await readDevice().catch(()=>null);
  if(saved&&/^[-a-zA-Z0-9_]{16,128}$/.test(saved))return saved;
  const id=globalThis.crypto?.randomUUID?.()??[0,1,2].map(()=>Math.random().toString(36).slice(2).padEnd(10,'0')).join('');
  await storeDevice(id).catch(()=>{}); // Private browsing can allow only an in-memory value.
  return id;
}
async function request(payload:Record<string,unknown>){
  const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),15000);
  try{
    const response=await fetch(syncURL,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(payload),signal:ctl.signal,credentials:'omit',redirect:'error',cache:'no-store',
      ...(payload.action==='signOut'||payload.action==='signOutAll'?{keepalive:true}:{})});
    if(!response.ok)throw Error(String(response.status));
    return await response.json();
  }finally{clearTimeout(timer)}
}
function snapshot(data:Snapshot):Snapshot{
  if(typeof data.room!=='string'||!Number.isInteger(data.revision)||typeof data.owner!=='boolean')throw Error('invalid');
  return {room:data.room,revision:data.revision,owner:data.owner,code:data.code||undefined,members:data.members};
}
let persisting=Promise.resolve();
export function remember(wanted:boolean){
  const saved=wanted&&key?JSON.stringify({api:syncURL,key}):undefined;
  const operation=sequence;
  persisting=persisting.then(async()=>{
    try{
      await storeKey(saved);
      if(operation===sequence)update({remembered:!!saved,storageError:false});
    }catch{if(operation===sequence)update({storageError:true})}
  });
  return persisting;
}
export function forgetSync(){
  sequence++;key='';
  update({...initial,restoring:false,epoch:state.epoch+1,snapshot:undefined,storageError:false});
  return remember(false);
}
export function signOut(all=false){
  const token=key;
  const cleared=forgetSync();
  // Never hold up local sign-out or save the credential to retry offline.
  if(token)void request({action:all?'signOutAll':'signOut',token}).catch(()=>{});
  return cleared;
}
export async function reviewDeletion(){
  const id=sequence;
  const result=await request({action:'prepareDelete',token:key});
  if(id!==sequence||typeof result?.playMember!=='boolean')throw Error('invalid');
  return result.playMember as boolean;
}
export async function restoreAccount(){
  if(started)return;
  started=true;
  const id=sequence;
  try{
    const saved=JSON.parse((await readKey())||'null');
    if(sequence!==id||saved?.api!==syncURL||!validKey(saved?.key||''))return;
    key=saved.key;
    update({remembered:true});
    try{
      const data=await request({action:'read',token:key});
      if(id===sequence)update({snapshot:snapshot(data)});
    }catch(e){
      if(id!==sequence)return;
      if(e instanceof Error && e.message==='401')await forgetSync();
      else update({offline:true});
    }
  }catch{/* Storage can be unavailable in private browsing. */}
  finally{if(id===sequence)update({restoring:false})}
}
export async function syncAction(action:string,typed='',code?:string,persist=false){
  const id=++sequence;
  const active=state.snapshot;
  const token=action==='create'?'':key||typed;
  const device=action==='create'?await (installation??=signupDevice()):undefined;
  if(id!==sequence)throw Error('cancelled');
  const data=await request({action,token,device,
    room:active?.room,revision:active?.revision,invite:action==='join'?typed:undefined,code:action==='push'?code:undefined});
  if(id!==sequence)throw Error('cancelled');
  if(action==='delete'){
    if(data?.deleted!==true)throw Error('invalid');
    await forgetSync();return;
  }
  if(action==='invite'){
    if(typeof data.invite!=='string'||!validKey(data.invite))throw Error('invalid');
    return data.invite as string;
  }
  const creating=action==='create';
  const value:string=creating?data.token:token;
  if(!validKey(value))throw Error('invalid');
  key=value;
  if(creating&&!data.room){
    update({offline:true});
    const restored=await request({action:'read',token:key});
    if(id!==sequence)throw Error('cancelled');
    update({snapshot:snapshot(restored),offline:false});
  }else update({snapshot:snapshot(data),offline:false});
  if(!active&&persist!==state.remembered)await remember(persist);
}
