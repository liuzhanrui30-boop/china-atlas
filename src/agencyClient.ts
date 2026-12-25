import {agencyIdentity,type AgencyRequest} from './agency';
import {matchKey,nonce} from './requestToken';
import {read,removeKeys,write} from './storage';

export async function readAgency(endpoint:string,signal:AbortSignal,send=fetch){
  const result=await send(endpoint+'/agency',{
    credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal,
  });
  if(!result.ok||signal.aborted)return;
  const agency=(await result.json())?.agency;
  return agencyIdentity(agency?.legalName,agency?.licence);
}

const pendingKey='pending-agency-v1';
type Attempt={key:string;id:string};
let memory:Attempt|undefined;
function pending():Attempt|undefined{
  if(memory)return memory;
  try{
    const item=JSON.parse(read(pendingKey)??'null');
    if(typeof item?.key==='string'&&typeof item.id==='string'&&/^[a-f0-9]{32}$/.test(item.id))return item;
  }catch{/* Private browsing may block storage. */}
}
function remember(attempt?:Attempt){
  memory=attempt;
  try{
    if(attempt)write(pendingKey,JSON.stringify(attempt));
    else removeKeys([pendingKey]);
    memory=undefined;
  }catch{/* Keep a retry possible in memory. */}
}

async function post(endpoint:string,body:object,signal:AbortSignal,send:typeof fetch){
  const response=await send(endpoint,{
    credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',cache:'no-store',signal,
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
  });
  if(!response.ok)throw Error(String(response.status));
  const reply=await response.json();
  if(signal.aborted)throw Error('cancelled');
  return reply;
}

// Re-entering an unconfirmed form after a restart can recover the original
// receipt. Keep only a match digest and random ID. Never queue a background send.
export async function submitAgency(endpoint:string,request:AgencyRequest,signal:AbortSignal,send=fetch){
  const key=await matchKey(JSON.stringify([endpoint,request]));
  if(signal.aborted)throw Error('cancelled');
  const old=pending();
  const requestId=old?.key===key?old.id:nonce();
  remember({key,id:requestId});
  const result=await post(endpoint,{action:'create',category:'agency',requestId,consent:true,request},signal,send);
  if(typeof result?.receipt!=='string'||!/^[a-f0-9]{64}$/.test(result.receipt)||
    !Number.isSafeInteger(result.expires)||result.expires<=0)throw Error('unconfirmed');
  if(pending()?.id===requestId)remember();
  return result.receipt as string;
}

export async function deleteAgency(endpoint:string,receipt:string,signal:AbortSignal,send=fetch){
  const result=await post(endpoint,{action:'delete',receipt},signal,send);
  if(result?.deleted!==true)throw Error('unconfirmed');
}
