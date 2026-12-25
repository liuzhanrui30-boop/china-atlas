import {requireNativeView,requireOptionalNativeModule} from 'expo';
import type {ViewStyle} from 'react-native';

export type AppleProof={idToken:string;authorizationCode:string;user:string};
type Result={status:'cancelled'|'failed'|'unavailable'}|({status:'token'}&Partial<AppleProof>);
type Bridge={
  signIn:(provider:'apple'|'google',nonce:string)=>Promise<Result>;
  hasGoogleClient:()=>boolean;
  cancel:()=>Promise<void>;
  credentialState:(user:string)=>Promise<string>;
};
type ButtonProps={enabled:boolean;label:string;style:ViewStyle;onSignIn:()=>void};
const bridge=requireOptionalNativeModule<Bridge>('AtlasAppleSignIn');
const Button=bridge?requireNativeView<ButtonProps>('AtlasAppleSignIn'):undefined;
const present=(value:unknown):value is string=>typeof value==='string'&&value.length>0;

export const apple={
  available:!!bridge&&!!Button,
  Button,
  googleAvailable:()=>{try{return bridge?.hasGoogleClient()===true}catch{return false}},
  async signIn(nonce:string):Promise<AppleProof|undefined>{
    if(!bridge||!nonce)throw Error('unavailable');
    const result=await bridge.signIn('apple',nonce);
    if(result.status==='cancelled')return;
    if(result.status!=='token'||!present(result.idToken)||!present(result.authorizationCode)||!present(result.user))
      throw Error('unavailable');
    return {idToken:result.idToken,authorizationCode:result.authorizationCode,user:result.user};
  },
  async google(nonce:string){
    if(!bridge||!nonce||!apple.googleAvailable())return {status:'unavailable' as const};
    const result=await bridge.signIn('google',nonce);
    if(result.status!=='token')return result;
    if(!present(result.idToken))return {status:'failed' as const};
    return {status:'token' as const,token:result.idToken};
  },
  async cancel(){try{await bridge?.cancel()}catch{/* A dismissed sheet stays closed. */}},
  async revoked(user:string){
    try{
      const result=await bridge?.credentialState(user);
      return result==='revoked'||result==='notFound';
    }catch{return false}
  },
};
