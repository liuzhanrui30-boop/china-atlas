import {clear as clearGoogle} from '../modules/atlas-google-sign-in';
import type {AppleProof} from '../modules/atlas-apple-sign-in';
import { useSyncExternalStore } from 'react';
import { automaticSignIn, readDevice, readKey, storeDevice, storeKey } from './keyStore';
import { consent } from './consentStore';
import { previousNativeSyncURL, syncURL } from './endpoints';

export type Snapshot={room:string;catalogVersion?:number;backupAccount?:string;revision:number;owner:boolean;code?:string;members?:number};
type State={snapshot?:Snapshot;expired?:boolean;temporary?:boolean;remembered:boolean;restoring:boolean;offline:boolean;epoch:number;storageError?:boolean};
const initial:State={remembered:false,restoring:true,offline:false,epoch:0};
const sessionLifetime=30*86400000;
let expiresAt:number|undefined;
let appleUser:string|undefined;
let state=initial, key='', sequence=0;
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
export function installationId(){return installation??=signupDevice()}
// A resettable rate-limit hint, independent of the user's account key.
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
    const response=await fetch(syncURL,{referrerPolicy:'no-referrer',method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({...payload,...(['read','create','join','leave','push','revoke'].includes(String(payload.action))?{backup:true}:{})}),signal:ctl.signal,credentials:'omit',redirect:'error',cache:'no-store',
      ...(payload.action==='signOut'||payload.action==='signOutAll'?{keepalive:true}:{})});
    if(response.status===401&&key&&payload.token===key){
      // A link can reject the new identity proof even when this session is
      // valid. Only clear it if a read with the same credential also gets 401.
      if(payload.action==='link')await request({action:'read',token:key}).catch(()=>{});
      else await forgetSync(true);
    }
    if(response.status===503){
      const code=(await response.json().catch(()=>null))?.code;
      if(code==='sign_in_paused'||code==='sign_in_retry')throw Error(code);
    }
    if(!response.ok)throw Error(String(response.status));
    return await response.json();
  }finally{clearTimeout(timer)}
}
function snapshot(data:Snapshot):Snapshot{
  if(typeof data.room!=='string'||!Number.isInteger(data.revision)||typeof data.owner!=='boolean')throw Error('invalid');
  return {room:data.room,...(data.catalogVersion===1?{catalogVersion:1}:{}),...(typeof data.backupAccount==='string'?{backupAccount:data.backupAccount}:{}),revision:data.revision,owner:data.owner,code:data.code||undefined,members:data.members};
}
let persisting=Promise.resolve();
export function remember(wanted:boolean){
  const saved=wanted&&key?JSON.stringify({api:syncURL,key,temporary:!!state.temporary,expiresAt:state.temporary?expiresAt:undefined,
    ...(process.env.EXPO_OS==='ios'&&state.temporary&&appleUser?{appleUser}:{})}):undefined;
  const operation=sequence;
  persisting=persisting.then(async()=>{
    try{
      await storeKey(saved);
      if(operation===sequence)update({remembered:!!saved,storageError:false});
    }catch{if(operation===sequence)update({storageError:true})}
  });
  return persisting;
}
export async function withdrawConsent(){
  const removed=consent(false);
  if(!automaticSignIn)await remember(false);
  return removed&&(automaticSignIn||!state.storageError);
}
export function forgetSync(expired=false){
  sequence++;key='';expiresAt=undefined;appleUser=undefined;
  consent(false);
  void clearGoogle();
  update({...initial,expired,temporary:undefined,restoring:false,epoch:state.epoch+1,snapshot:undefined,storageError:false});
  return remember(false);
}
export function signOut(onUnconfirmed?:()=>void){
  const token=key,temporary=state.temporary;
  const cleared=forgetSync();
  // Never hold up local sign-out or save the credential to retry offline.
  const id=sequence;
  const warn=()=>{if(temporary&&id===sequence)onUnconfirmed?.()};
  if(token)void request({action:'signOut',token}).then(result=>{
    if(result?.signedOut!==true)warn();
  },error=>{
    // A rejected credential is already unusable.
    if(!(error instanceof Error&&error.message==='401'))warn();
  });
  return cleared;
}
export async function signOutAll(){
  const id=sequence;
  const response=await request({action:'signOutAll',token:key});
  if(id!==sequence||response?.signedOut!==true)throw Error('unconfirmed');
  await forgetSync();
}

type Method='email'|'google'|'apple';
export async function googleWebClient(){
  const value=(await request({action:'deletionMethods'}))?.googleClientId;
  return typeof value==='string'&&value.trim()?value:undefined;
}
export async function challenge(provider:Method,language:string,email?:string){
  const id=sequence,token=key;
  const device=await installationId();
  const proof={provider,device,email,token:token||undefined,
    ...(process.env.EXPO_OS==='ios'&&provider==='google'?{platform:'ios'}:{})};
  if(sequence!==id)throw Error('cancelled');
  const {nonce}=await request({action:'challenge',language,...proof});
  if(sequence!==id||typeof nonce!=='string'||!nonce)throw Error('invalid');
  const finish=async(value:string|AppleProof,persist=false)=>{
    if(sequence!==id||token!==key)throw Error('cancelled');
    const apple=provider==='apple'&&typeof value==='object'?value:undefined;
    if((provider==='apple')!==!!apple)throw Error('invalid');
    const issued=Date.now();
    const response=await request({action:token?'link':'signIn',...proof,nonce,
      ...(apple?{idToken:apple.idToken,authorizationCode:apple.authorizationCode}:provider==='email'?{code:value}:{idToken:value})});
    if(sequence!==id)throw Error('cancelled');
    if(token){
      if(response?.linked!==true)throw Error('invalid');
      update({snapshot:state.snapshot&&{...state.snapshot}});
      return;
    }
    if(!validKey(response?.token))throw Error('invalid');
    const data=await request({action:'read',token:response.token});
    if(sequence!==id)throw Error('cancelled');
    const room=snapshot(data);
    sequence++;
    key=response.token;expiresAt=issued+sessionLifetime;
    appleUser=apple?.user;
    update({snapshot:room,temporary:true,offline:false,restoring:false,expired:false});
    await remember(automaticSignIn||persist);
  };
  return Object.assign(finish,{nonce:nonce as string});
}
export async function reviewDeletion(){
  const id=sequence;
  const result=await request({action:'prepareDelete',token:key});
  if(id!==sequence||typeof result?.playMember!=='boolean')throw Error('invalid');
  return {subscription:result.playMember as boolean,pass:result.playPass===true,
    ...result.appleSubscription===true?{appleSubscription:true}:{},...result.applePass===true?{applePass:true}:{}};
}
// Translation can open while secure storage is still being read. All callers
// wait for the same attempt before deciding whether this is a guest.
let restoration:Promise<void>|undefined;
export function restoreAccount(){return restoration??=restoreSavedAccount()}
async function restoreSavedAccount(){
  const id=sequence;
  try{
    const saved=JSON.parse((await readKey())||'null');
    const moving=automaticSignIn&&!!previousNativeSyncURL&&saved?.api===previousNativeSyncURL;
    if(sequence!==id||(!moving&&saved?.api!==syncURL))return;
    if(saved.expired===true)return await forgetSync(true);
    if(!validKey(saved.key||''))return;
    expiresAt=saved.temporary===true?saved.expiresAt:undefined;
    if(expiresAt!==undefined&&expiresAt<=Date.now())return await forgetSync(true);
    key=saved.key;
    if(process.env.EXPO_OS==='ios'&&saved.temporary===true&&typeof saved.appleUser==='string'&&saved.appleUser)
      appleUser=saved.appleUser;
    update({remembered:true,temporary:saved.temporary===true});
    try{
      const data=await request({action:'read',token:key});
      // Check only a reachable, restored Apple session. A linked Apple login
      // does not turn an email, Google or private-key session into one.
      if(process.env.EXPO_OS==='ios'&&id===sequence&&appleUser){
        const {nativeApple}=require('./identityBridge') as typeof import('./identityBridge');
        if(await nativeApple?.revoked(appleUser)&&id===sequence)return await signOut();
      }
      if(id===sequence){
        const temporary=data.temporary===true||saved.temporary===true;
        if(temporary)expiresAt??=Date.now()+sessionLifetime;
        update({snapshot:snapshot(data),temporary});
        if(moving)await remember(true);
      }
    }catch(e){
      if(id!==sequence)return;
      update({offline:true});
    }
  }catch{/* Storage can be unavailable in private browsing. */}
  finally{if(id===sequence)update({restoring:false})}
}
// Discovery, Helper and backup can all resume on the same event. Only one
// read should confirm the saved key, without changing the sign-in preference.
let reconnecting:ReturnType<typeof syncAction>|undefined;
export function retryAccount(){
  if(state.restoring||!state.offline||!key)return;
  return reconnecting??=syncAction('read','',undefined,state.remembered).finally(()=>{reconnecting=undefined});
}
export async function syncAction(action:string,typed='',code?:string,persist=false){
  const id=++sequence;
  const active=state.snapshot;
  const token=action==='create'?'':key||typed;
  const device=action==='create'?await installationId():undefined;
  if(id!==sequence)throw Error('cancelled');
  const data=await request({action,token,device,
    room:active?.room,revision:active?.revision,invite:action==='join'?typed:undefined,code:action==='push'?code:undefined});
  if(id!==sequence)throw Error('cancelled');
  if(action==='delete'){
    if(data?.deleted!==true)throw Error('invalid');
    await forgetSync();return data.removeAppleAccess===true?'removeAppleAccess':undefined;
  }
  if(action==='invite'){
    if(typeof data.invite!=='string'||!validKey(data.invite))throw Error('invalid');
    return data.invite as string;
  }
  const creating=action==='create';
  const value:string=creating?data.token:token;
  if(!validKey(value))throw Error('invalid');
  key=value;
  if(!active){
    const temporary=!creating&&(data.temporary===true||!!state.temporary);
    expiresAt=temporary?expiresAt??Date.now()+sessionLifetime:undefined;
    update({temporary,expired:false});
  }
  if(creating&&!data.room){
    update({offline:true});
    const restored=await request({action:'read',token:key});
    if(id!==sequence)throw Error('cancelled');
    update({snapshot:snapshot(restored),offline:false});
  }else update({snapshot:snapshot(data),offline:false});
  const keep=automaticSignIn||persist;
  if(!active&&keep!==state.remembered)await remember(keep);
}
