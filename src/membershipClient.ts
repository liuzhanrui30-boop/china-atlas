import {forgetSync,myKey,plannerAccess} from './account';
import {planURL} from './endpoints';
import {store,playCheck,recheckPurchases} from './billing';
import {readStatus,verifiedPurchases} from './helperStatus';

export function checkFor(language:string){
  return playCheck(planURL.replace(/\/plan$/,'/membership/play'),plannerAccess(planURL),language,myKey,()=>forgetSync(true));
}
export async function checkOnOpen(){
  const token=plannerAccess(planURL);
  if(!store.available||!token)return;
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),10000);
  try{
    const status=await readStatus(token,controller.signal).catch(async error=>{
      if(token===myKey()&&error instanceof Error&&error.message==='401')await forgetSync(true);
    });
    if(status&&token===myKey()&&await recheckPurchases(store,status,checkFor('en')))verifiedPurchases();
  }finally{clearTimeout(timeout)}
}
