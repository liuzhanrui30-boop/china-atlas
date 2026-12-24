import {requireOptionalNativeModule} from 'expo';
import type {GoogleResult} from './types';

type Bridge={
  isAvailable:()=>boolean;
  signIn:(webClientId:string,nonce:string)=>Promise<GoogleResult>;
  clear:()=>Promise<void>;
};
const bridge=requireOptionalNativeModule<Bridge>('AtlasGoogleSignIn');
let pending=false;

export function isAvailable(){
  try{return bridge?.isAvailable()===true}catch{return false}
}

export async function signIn(webClientId:string,nonce:string):Promise<GoogleResult>{
  if(!bridge||!webClientId.trim()||!nonce)return {status:'unavailable'};
  if(pending)return {status:'cancelled'};
  pending=true;
  try{
    const result=await bridge.signIn(webClientId,nonce);
    if(result.status==='token'&&typeof result.token==='string'&&result.token)return {status:'token',token:result.token};
    if(result.status==='cancelled'||result.status==='unavailable')return {status:result.status};
    return {status:'failed'};
  }catch{return {status:'failed'}}
  finally{pending=false}
}

export async function clear(){
  try{await bridge?.clear()}catch{/* Sign-out still clears the local session. */}
}
