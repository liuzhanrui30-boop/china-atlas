import {playHeaders} from './providerAccess';
import {updateProviders,useProviders} from './providerChoice';
import {useCallback,useEffect,useRef,useState} from 'react';
import {AppState,Platform} from 'react-native';
import {forgetSync,myKey,plannerAccess,retryAccount,useAccount} from './account';
import {store,type Pass} from './billing';
import {planURL} from './endpoints';
import {questionLimit} from './terms';

export type Status={
  enabled:boolean; signedIn:boolean; identityVerified:boolean; freeQuestionsLeft:number;
  member:boolean; memberUntil:number|null; passes?:Pass[]; nextPassChange?:number;
  billing?:boolean;appleSubscription?:boolean;appStoreURL?:string;
  playBilling:boolean; playPasses:boolean; playSubscription:boolean;
  signInPaused?:boolean;dailyQuestionLimit?:number;
  signIn:{email:boolean;google:boolean;apple:boolean};
};
export async function readStatus(token:string,signal:AbortSignal):Promise<Status>{
  const response=await fetch(planURL+'/status',{referrerPolicy:'no-referrer',cache:'no-store',credentials:'omit',redirect:'error',signal,
    headers:{Accept:'application/vnd.atlas.status+json',...await playHeaders(),...token?{Authorization:'Bearer '+token}:{}}});
  if(response.status===503&&(await response.json().catch(()=>null))?.code==='sign_in_retry')throw Error('sign_in_retry');
  if(!response.ok)throw Error(String(response.status));
  const r=await response.json();
  const dailyQuestionLimit=questionLimit(r.dailyQuestionLimit);
  if(!signal.aborted)updateProviders(r.providers,dailyQuestionLimit,Platform.OS==='web'?r:undefined);
  const signedIn=!!token&&r.signedIn===true;
  const apple=Array.isArray(r.billingStores)&&r.billingStores.includes('apple');
  const play=Array.isArray(r.billingStores)?r.billingStores.includes('play'):r.playBilling===true;
  const appStoreURL=Platform.OS==='web'&&apple&&typeof r.appStoreURL==='string'&&
    /^https:\/\/apps\.apple\.com\/(?:[a-z]{2}\/)?app\/(?:[\w%-]+\/)?id[1-9]\d*\/?$/.test(r.appStoreURL)?r.appStoreURL:undefined;
  const billing=Platform.OS==='ios'?apple&&!!store.apple:Platform.OS==='web'?!!appStoreURL||play:play&&store.available;
  return {enabled:r.enabled===true,signedIn,identityVerified:signedIn&&r.identityVerified===true,dailyQuestionLimit,
    billing,appStoreURL,appleSubscription:signedIn&&Array.isArray(r.subscriptionStores)&&r.subscriptionStores.includes('apple'),
    playBilling:r.playBilling===true&&(Platform.OS==='web'||Platform.OS==='android'&&store.available),
    playPasses:r.playPasses===true,playSubscription:signedIn&&r.playSubscription===true,
    freeQuestionsLeft:signedIn&&Number.isInteger(r.freeQuestionsLeft)?Math.max(0,Math.min(5,r.freeQuestionsLeft)):0,
    member:signedIn&&r.member===true,memberUntil:signedIn&&Number.isSafeInteger(r.memberUntil)?r.memberUntil:null,
    nextPassChange:signedIn&&Number.isSafeInteger(r.nextPassChange)&&r.nextPassChange>0?r.nextPassChange:undefined,
    passes:signedIn&&Array.isArray(r.passes)?r.passes.filter((p:Pass)=>p&&typeof p.product==='string'&&
      (p.state==='pending'||['scheduled','active','ended'].includes(p.state)&&Number.isSafeInteger(p.startsAt)&&
        Number.isSafeInteger(p.endsAt)&&p.startsAt>0&&p.endsAt>p.startsAt&&p.endsAt<8640000000000000)):undefined,
    ...(r.signInPaused===true?{signInPaused:true}:{}),
    signIn:{email:r.signIn?.email===true,google:r.signIn?.google===true&&(Platform.OS!=='ios'||r.googleIOS===true),apple:r.signIn?.apple===true}};
}
const afterVerification=new Set<()=>void>();
export function verifiedPurchases(){
  for(const refresh of afterVerification)refresh();
}

export function useHelperStatus(){
  const {snapshot,restoring,offline,remembered,epoch}=useAccount();
  const providers=useProviders();
  const [status,set]=useState<Status>();
  const [lost,lose]=useState(false);
  const [retrySignIn,retry]=useState(false);
  const [checking,wait]=useState(true);
  const flight=useRef<AbortController|null>(null);
  const refresh=useCallback(async()=>{
    flight.current?.abort();
    retry(false);
    const controller=new AbortController();
    flight.current=controller;
    if(offline&&myKey()){
      try{await retryAccount()}catch(e){
        if(flight.current===controller){
          if(!(e instanceof Error&&e.message==='401'))lose(true);
          wait(false);
        }
      }
      return;
    }
    const token=plannerAccess(planURL);
    const timeout=setTimeout(()=>controller.abort(),9000);
    wait(true);
    try{
      const info=await readStatus(token,controller.signal);
      if(flight.current!==controller||token!==plannerAccess(planURL))return;
      set(info);lose(false);
      return info;
    }catch(e){
      if(flight.current!==controller)return;
      if(e instanceof Error&&e.message==='sign_in_retry'){set(undefined);retry(true)}
      if(token&&token===myKey()&&e instanceof Error&&e.message==='401')await forgetSync(true);
      else lose(true);
    }finally{
      clearTimeout(timeout);
      if(flight.current===controller){flight.current=null;wait(false)}
    }
  },[offline,remembered]);
  useEffect(()=>{
    set(undefined);
    if(!restoring)void refresh();
    const resume=()=>{if(!restoring)void refresh()};
    afterVerification.add(resume);
    const disconnect=()=>lose(true);
    const sub=AppState.addEventListener('change',s=>{if(s==='active')resume()});
    if(Platform.OS==='web'){
      window.addEventListener('online',resume);
      window.addEventListener('offline',disconnect);
    }
    return ()=>{
      flight.current?.abort();flight.current=null;sub.remove();afterVerification.delete(resume);
      if(Platform.OS==='web'){
        window.removeEventListener('online',resume);
        window.removeEventListener('offline',disconnect);
      }
    };
  },[restoring,snapshot,epoch,refresh]);
  useEffect(()=>{
    if(!status?.nextPassChange||lost||offline)return;
    // The server supplies the delay. Re-read access at the boundary even
    // when the traveller leaves the sheet open or changes the phone clock.
    const timer=setTimeout(()=>void refresh(),Math.min(status.nextPassChange,2147483647));
    return ()=>clearTimeout(timer);
  },[status,refresh,lost,offline]);
  return {status,providers,lost:lost||offline,checking,refresh,retrySignIn,disconnected:()=>lose(true)};
}
