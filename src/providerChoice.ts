import {useSyncExternalStore} from 'react';
import {helperBuild} from './helperTab';
import {read,write} from './storage';

export type Recipient={id:string;name:string};
export type Feature='helper'|'text'|'photo';
export type Providers=Record<Feature,Recipient[]>&{questionsClosed?:boolean};
type QuestionStatus={enabled:boolean;signIn?:{email?:boolean;google?:boolean;apple?:boolean};
  identityVerified?:boolean;signedIn?:boolean;signInPaused?:boolean;googleWeb?:boolean};
const listeners=new Set<()=>void>();
let active:Providers|undefined;
let dailyLimit:number|undefined;
export const providers=()=>active;
const limit=()=>dailyLimit;
function subscribe(listener:()=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener)};
}
export const useProviders=()=>useSyncExternalStore(subscribe,providers,providers);
export const useDailyQuestionLimit=()=>useSyncExternalStore(subscribe,limit,limit);
// Remember just the tab, never recipients, identity, consent or an allowance.
export type HelperTab='helper'|'translate';
const build=helperBuild(process.env.EXPO_PUBLIC_ATLAS_HELPER);
export const helperTabKey='helper-tab-v1';
function hidden(routes:Providers){
  return !routes.helper.length||routes.questionsClosed===true;
}
export function initialHelperTab():HelperTab{
  // Keep the exact word already painted, even if another window writes a hint during startup.
  const html=typeof document==='undefined'?undefined:document.documentElement.dataset;
  if(html?.helperBuild===build.setting)return html.helper==='open'?'helper':'translate';
  try{
    const saved=read(helperTabKey);
    if(saved===build.helper)return 'helper';
    if(saved===build.translate)return 'translate';
  }catch{/* Storage unavailable. */}
  return build.setting==='open'?'helper':'translate';
}
// Navigation samples the latest confirmed answer. A tap on the third tab
// commits its visible destination, even when a different answer is waiting.
export function nextHelperTab(current:HelperTab,tapped?:HelperTab):HelperTab{
  return tapped??(active?(hidden(active)?'translate':'helper'):current);
}
// Direct Ask actions still follow live availability, independently of the tab.
function showTranslate(){
  return active?hidden(active):initialHelperTab()==='translate';
}
export const useHiddenHelper=()=>useSyncExternalStore(subscribe,showTranslate,showTranslate);

export function updateProviders(value:unknown,dailyQuestionLimit?:number,status?:QuestionStatus,platform='web'){
  if(!value||typeof value!=='object')return;
  const routes=value as Providers;
  for(const list of [routes.helper,routes.text,routes.photo]){
    if(!Array.isArray(list)||list.length>2||!list.every(p=>typeof p?.name==='string'&&
      p.name.trim()&&p.name.length<=60&&typeof p.id==='string'&&/^(primary|[a-f0-9]{64})$/.test(p.id)))return;
  }
  // Keep the actual recipient lists for consent and regional restrictions.
  // A configured translation service alone says nothing about the question
  // budget. Guests also need a sign-in method offered on this platform.
  const methods=status?.signIn;
  const verified=status?.signedIn===true&&status.identityVerified===true;
  const google=platform==='android'||platform==='web'&&status?.googleWeb!==false;
  const open=status?.enabled===true&&(status.signInPaused?verified:
    methods?.email===true||methods?.google===true&&(google||verified)||methods?.apple===true&&(platform==='ios'||verified));
  const next=status&&!open?{...routes,questionsClosed:true}:routes;
  if(dailyLimit===dailyQuestionLimit&&JSON.stringify(next)===JSON.stringify(active))return;
  const tab=hidden(next)?build.translate:build.helper;
  try{if(read(helperTabKey)!==tab)write(helperTabKey,tab)}catch{/* Session only. */}
  active=next;
  dailyLimit=dailyQuestionLimit;
  for(const listener of listeners)listener();
}
