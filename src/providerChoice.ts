import {useSyncExternalStore} from 'react';

export type Recipient={id:string;name:string};
export type Feature='helper'|'text'|'photo';
export type Providers=Record<Feature,Recipient[]>&{questionsClosed?:boolean};
type WebStatus={enabled:boolean;signIn?:{email?:boolean;google?:boolean;apple?:boolean};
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
export function useHiddenHelper(){
  const routes=useProviders();
  return routes?.helper.length===0||routes?.questionsClosed===true;
}

export function updateProviders(value:unknown,dailyQuestionLimit?:number,web?:WebStatus){
  if(!value||typeof value!=='object')return;
  const routes=value as Providers;
  for(const list of [routes.helper,routes.text,routes.photo]){
    if(!Array.isArray(list)||list.length>2||!list.every(p=>typeof p?.name==='string'&&
      p.name.trim()&&p.name.length<=60&&typeof p.id==='string'&&/^(primary|[a-f0-9]{64})$/.test(p.id)))return;
  }
  // Keep the actual recipient lists for consent and regional restrictions.
  // A configured model alone does not let a web visitor ask questions.
  const methods=web?.signIn;
  const verified=web?.signedIn===true&&web.identityVerified===true;
  const open=web?.enabled===true&&(web.signInPaused?verified:
    methods?.email===true||methods?.google===true&&(web.googleWeb!==false||verified)||verified&&methods?.apple===true);
  const next=web&&!open?{...routes,questionsClosed:true}:routes;
  if(dailyLimit===dailyQuestionLimit&&JSON.stringify(next)===JSON.stringify(active))return;
  active=next;
  dailyLimit=dailyQuestionLimit;
  for(const listener of listeners)listener();
}
