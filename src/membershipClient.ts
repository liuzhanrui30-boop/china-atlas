import {AppState} from 'react-native';
import {forgetSync,myKey,plannerAccess} from './account';
import {planURL} from './endpoints';
import {store,playCheck,recheckPurchases,listenForPurchases} from './billing';
import {readStatus,verifiedPurchases} from './helperStatus';

export function checkFor(language:string){
  if(process.env.EXPO_OS==='ios'&&store.apple){
    const token=plannerAccess(planURL);
    const check=playCheck(planURL.replace(/\/plan$/,'/membership/apple'),token,language,myKey,()=>forgetSync(true));
    return async(...args:Parameters<typeof check>)=>{
      try{return await check(...args)}
      catch(error){
        if(args[1]&&token===myKey()&&error instanceof Error&&error.message==='store_retry')retryOwned();
        throw error;
      }
    };
  }
  return playCheck(planURL.replace(/\/plan$/,store.apple?'/membership/apple':'/membership/play'),plannerAccess(planURL),language,myKey,()=>forgetSync(true));
}
let listener:ReturnType<typeof listenForPurchases>;
let checking=false;
let retry:ReturnType<typeof setTimeout>|undefined;
let delay=15000;
function retryOwned(){
  if(retry)return;
  // Never queue credentials or receipt data. Query the store on each
  // attempt, backing off while the app remains in the foreground.
  retry=setTimeout(()=>{
    retry=undefined;
    if(AppState.currentState==='active')void checkOnOpen().catch(()=>{});
  },delay);
  delay=Math.min(delay*2,300000);
}
export async function checkOnOpen(){
  const token=plannerAccess(planURL);
  if(!store.available)return;
  listener??=listenForPurchases(()=>{if(checking)retryOwned();else void checkOnOpen().catch(()=>{})});
  if(!token||checking)return;
  clearTimeout(retry);retry=undefined;
  checking=true;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
  try{
    const status=await readStatus(token,controller.signal).catch(async error=>{
      if(token===myKey()&&error instanceof Error&&error.message==='401')await forgetSync(true);
      else if(store.apple&&token===myKey())retryOwned();
    });
    if(status&&(store.apple?status.billing:status.playBilling)&&token===myKey()){
      const check=checkFor('en');
      const active=await recheckPurchases(store,status,async(...args)=>{
        try{return await check(...args)}
        catch(error){
          if(token===myKey()&&error instanceof Error&&error.message==='store_retry')retryOwned();
          throw error;
        }
      });
      if(!retry)delay=15000;
      if(token===myKey()&&(active||status.passes?.length||store.apple&&status.member))verifiedPurchases();
    }
  }catch(error){
    if(store.apple&&token===myKey()&&(!(error instanceof Error)||error.message!=='purchase_conflict'))retryOwned();
    throw error;
  }finally{checking=false;clearTimeout(timeout)}
}
