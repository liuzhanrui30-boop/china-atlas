import {billing} from '../modules/atlas-play-billing';
import {updateProviders} from './providerChoice';
import {questionLimit} from './terms';

// BillingConfig is transient. Never put this hint in a URL, request body,
// account, persistent store, matching digest or diagnostics.
export async function playHeaders():Promise<Record<string,string>>{
  const apple=process.env.EXPO_OS==='ios'?
    require('../modules/atlas-store-kit') as typeof import('../modules/atlas-store-kit'):undefined;
  const source=apple?.kit??billing;
  if(!source?.country)return {};
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const hint=await Promise.race([source.country(),new Promise<undefined>(resolve=>{
      timer=setTimeout(()=>resolve(undefined),2500);
    })]);
    const code=apple?.kit&&typeof hint==='string'?apple.storeCountry(hint):hint;
    if(typeof code==='string'&&/^[a-z]{2}$/i.test(code))return {'X-Atlas-Play-Country':code.toUpperCase()};
  }catch{}finally{clearTimeout(timer)}
  return {};
}

let sequence=0;
// Web discovery also needs sign-in availability to decide which trip actions
// to show. Keep the existing provider-only request on native devices.
export async function discoverProviders(endpoint:string,webAccess?:()=>string){
  const token=webAccess?.();
  const current=++sequence;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
  try{
    const response=await fetch(endpoint+'/status',{credentials:'omit',referrerPolicy:'no-referrer',
      signal:controller.signal,cache:'no-store',redirect:'error',
      headers:{Accept:webAccess?'application/vnd.atlas.status+json':'application/vnd.atlas.providers+json',
        ...await playHeaders(),...token?{Authorization:'Bearer '+token}:{}}});
    if(!response.ok)return;
    const data=await response.json();
    if(current===sequence&&token===webAccess?.())
      updateProviders(data.providers,questionLimit(data.dailyQuestionLimit),webAccess?data:undefined);
  }catch{/* Offline tools still work. Never widen the last known route. */}
  finally{clearTimeout(timer)}
}
