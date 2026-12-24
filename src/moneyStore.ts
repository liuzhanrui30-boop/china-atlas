import {mediaURL} from './endpoints';
import {useSyncExternalStore} from 'react';
import {defaultMoney,readMoney,type MoneyState} from './money';
import {validateRates} from './rates';
import {read,write} from './storage';

export const moneyKey='money-v1';
const listeners=new Set<()=>void>();
let current:MoneyState|undefined;
let epoch=0;
let pending:Promise<'ok'|'stale'|'unavailable'|'volatile'>|undefined;
export function moneyState(){
  if(!current){
    try{current=readMoney(JSON.parse(read(moneyKey)??'{}'))}
    catch{current=defaultMoney}
  }
  return current;
}
function subscribe(listener:()=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener)};
}

export const useMoney=()=>useSyncExternalStore(subscribe,moneyState,()=>defaultMoney);

export function saveMoney(value:MoneyState){
  current=readMoney(value);
  let saved=true;
  try{write(moneyKey,JSON.stringify(current))}catch{saved=false}
  for(const listener of listeners)listener();
  return saved;
}
export function reloadMoney(){
  epoch++;current=undefined;pending=undefined;
  for(const listener of listeners)listener();
}
export function forgetMoney(){
  epoch++;current=defaultMoney;pending=undefined;
  for(const listener of listeners)listener();
}

export function refreshRates(){
  if(pending)return pending;
  const version=epoch;
  const load=async()=>{
    const base=mediaURL;
    if(!base?.startsWith('https://'))return 'unavailable' as const;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),9500);
    try{
      const res=await fetch(base+'/api/rates',{referrerPolicy:'no-referrer',credentials:'omit',signal:controller.signal});
      if(!res.ok)return 'unavailable' as const;
      const raw=await res.json();
      const state=moneyState(),table=validateRates(raw);
      if(!table||table.date<state.table.date||epoch!==version)return 'unavailable' as const;
      const saved=saveMoney({...state,table,checked:Date.now(),stale:raw.stale===true});
      return !saved?'volatile' as const:raw.stale?'stale' as const:'ok' as const;
    }catch{return 'unavailable' as const}
    finally{clearTimeout(timer)}
  };
  pending=load().finally(()=>{if(version===epoch)pending=undefined});
  return pending;
}
