import {useSyncExternalStore} from 'react';

export type Recipient={id:string;name:string};
export type Feature='helper'|'text'|'photo';
export type Providers=Record<Feature,Recipient[]>;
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
export const useHiddenHelper=()=>useProviders()?.helper.length===0;

export function updateProviders(value:unknown,dailyQuestionLimit?:number){
  if(!value||typeof value!=='object')return;
  const routes=value as Providers;
  for(const list of [routes.helper,routes.text,routes.photo]){
    if(!Array.isArray(list)||list.length>2||!list.every(p=>typeof p?.name==='string'&&
      p.name.trim()&&p.name.length<=60&&typeof p.id==='string'&&/^(primary|[a-f0-9]{64})$/.test(p.id)))return;
  }
  if(dailyLimit===dailyQuestionLimit&&JSON.stringify(routes)===JSON.stringify(active))return;
  active=routes;
  dailyLimit=dailyQuestionLimit;
  for(const listener of listeners)listener();
}
