import {useSyncExternalStore} from 'react';
import {read,write} from './storage';

// Published media has a byline, not an uploader account. Match it across
// both galleries, without blocking the app's separately licensed collection.
const key='blocked-photographers-v1';
const normalize=(value:string)=>value.normalize('NFKC').trim().toLowerCase();
function load(){
  try {
    const list:unknown=JSON.parse(read(key)??'[]');
    if(Array.isArray(list))return new Set<string>(list.filter(v=>typeof v==='string').map(normalize));
  }catch{/* A corrupt preference should not hide the bundled collection. */}
  return new Set<string>();
}
let blocked=load();
const listeners=new Set<()=>void>();
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
export function useMediaBlocks(){
  const names=useSyncExternalStore(subscribe,()=>blocked,()=>blocked);
  return {hidden:(author:string)=>names.has(normalize(author)),count:names.size};
}
export function changeBlocks(author?:string){
  const next=author?new Set([...blocked,normalize(author)]):new Set<string>();
  write(key,JSON.stringify([...next]));
  blocked=next;
  for(const fn of listeners)fn();
}
