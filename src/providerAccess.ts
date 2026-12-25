import {billing} from '../modules/atlas-play-billing';
import {updateProviders} from './providerChoice';
import {questionLimit} from './terms';

// BillingConfig is transient. Never put this hint in a URL, request body,
// account, persistent store, matching digest or diagnostics.
export async function playHeaders():Promise<Record<string,string>>{
  if(!billing?.country)return {};
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    const code=await Promise.race([billing.country(),new Promise<undefined>(resolve=>{
      timer=setTimeout(()=>resolve(undefined),2500);
    })]);
    if(typeof code==='string'&&/^[a-z]{2}$/i.test(code))return {'X-Atlas-Play-Country':code.toUpperCase()};
  }catch{}finally{clearTimeout(timer)}
  return {};
}

let sequence=0;
export async function discoverProviders(endpoint:string){
  const current=++sequence;
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),9000);
  try{
    const response=await fetch(endpoint+'/status',{credentials:'omit',referrerPolicy:'no-referrer',
      signal:controller.signal,cache:'no-store',redirect:'error',
      headers:{Accept:'application/vnd.atlas.providers+json',...await playHeaders()}});
    if(!response.ok)return;
    const data=await response.json();
    if(current===sequence)updateProviders(data.providers,questionLimit(data.dailyQuestionLimit));
  }catch{/* Offline tools still work. Never widen the last known route. */}
  finally{clearTimeout(timer)}
}
