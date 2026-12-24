import {stable,type Item} from './backupSchema';
import {maxExpenses,type SpendBook} from './spending';

type Fields=Item['payload'];
type Value=Fields|null;
export const equal=(a:unknown,b:unknown)=>stable(a??null)===stable(b??null);
const keys=(...values:Value[])=>new Set(values.flatMap(value=>Object.keys(value??{})));
const record=(v:unknown):v is Fields=>!!v&&typeof v==='object'&&!Array.isArray(v);

// Carry only the difference between the raw local record and its allowlisted
// projection. A field deliberately removed from the projection by a remote
// edit must stay removed. Never attach private data by array position.
function retain(incoming:unknown,raw:unknown,visible:unknown):unknown{
  if(Array.isArray(incoming)&&Array.isArray(raw)&&Array.isArray(visible)){
    const key=(v:Fields)=>v.id??(v.date&&v.city?v.date+'/'+v.city:undefined);
    const originals=new Map(raw.filter(record).map(v=>[key(v),v]));
    const projections=new Map(visible.filter(record).map(v=>[key(v),v]));
    return incoming.map(v=>record(v)&&key(v)!==undefined?retain(v,originals.get(key(v)),projections.get(key(v))):v);
  }
  if(!record(incoming)||!record(raw)||!record(visible))return incoming;
  const next={...incoming};
  for(const k of Object.keys(raw)){
    if(!Object.hasOwn(visible,k)&&!Object.hasOwn(next,k))Object.defineProperty(next,k,{value:raw[k],enumerable:true});
    else if(Object.hasOwn(next,k))next[k]=retain(next[k],raw[k],visible[k]);
  }
  return next;
}
export function withLocal(incoming:Item,old:Item|undefined,visible:Value){
  return old?{...incoming,payload:retain(incoming.payload,old.payload,visible) as Fields}:incoming;
}

// Keep additions from either side. A member of the common set survives only
// if both sides kept it. Cloud order first makes a second comparison stable.
export function mergeSets(kind:'checklist'|'favourites',before:Value,mine:Value,theirs:Value):Value{
  const fields=kind==='checklist'?['checked']:['cities','places','routes'];
  const result={...theirs,...mine};
  let any=false;
  for(const field of fields){
    const list=(v:Value)=>new Set((v?.[field]??[]) as string[]);
    const base=list(before),a=list(mine),b=list(theirs);
    const merged=[...new Set([...b,...a])].filter(k=>!base.has(k)||a.has(k)&&b.has(k));
    if(merged.length)any=true;
    result[field]=merged;
  }
  return any?result:null;
}

// A null book means all entries and the limit were removed. An unresolved
// conflict keeps both books via the same named trip copy as a plan conflict.
export function mergeBook(before:Value,mine:Value,theirs:Value):Value|'capacity'|undefined{
  const byId=(v:Value)=>new Map(((v as SpendBook|null)?.entries??[]).map(e=>[e.id,e]));
  const base=byId(before),a=byId(mine),b=byId(theirs);
  const entries:SpendBook['entries']=[];
  for(const id of new Set([...b.keys(),...a.keys()])){
    const old=base.get(id),local=a.get(id),cloud=b.get(id);
    const edited=!equal(local,old);
    if(edited&&!equal(cloud,old)&&!equal(local,cloud))return;
    const entry=edited?local:cloud;
    if(entry)entries.push(entry);
  }
  if(entries.length>maxExpenses)return 'capacity';
  const limit=equal(mine?.limit,before?.limit)?theirs?.limit:mine?.limit;
  if(!entries.length&&!limit)return null;
  return {...theirs,...mine,limit,entries};
}

// The editor treats a manual rate and its reverse as one choice. Compare
// them under the same key, keeping the exact rate and direction entered.
function ratesByPair(rates:Fields){
  const pairs:Record<string,Fields>={};
  for(const [direction,rate] of Object.entries(rates)){
    const key=direction.split('/').sort().join('/');
    (pairs[key]??={})[direction]=rate;
  }
  return pairs;
}

// A joining device can have a different language from the account without
// uploading that choice as an edit. Compare future changes with each side's
// own baseline. An unsent local edit is submitted against the newest account
// revision, so the server's conditional write orders competing changes.
export function mergeSettings(common:Value,device:Value,mine:Value,theirs:Value,joining:boolean,pending?:Value){
  function fields(base:Value,prior:Value,local:Value,remote:Value,queued?:Value){
    const here:Fields={},cloud:Fields={};
    for(const k of keys(base,prior,local,remote,queued??null)){
      const a=local?.[k],b=remote?.[k];
      if(k==='money'||k==='custom'){
        const sub=(v:Value|undefined)=>{
          const value=v?.[k];
          if(!record(value))return null;
          return k==='custom'?ratesByPair(value):value;
        };
        const pair=fields(sub(base),sub(prior),sub(local),sub(remote),queued===undefined?undefined:sub(queued));
        for(const [target,value] of [[here,pair.here],[cloud,pair.cloud]] as const){
          if(k==='custom')target[k]=Object.assign({},...Object.values(value));
          else if(value.currency||record(value.custom)&&Object.keys(value.custom).length)target[k]=value;
        }
        continue;
      }
      const changed=!equal(a,prior?.[k])||queued!==undefined&&!equal(queued?.[k],base?.[k]);
      const keep=joining&&a!==undefined;
      const chosen=keep||changed||equal(b,base?.[k])&&!joining?a:b;
      const upload=joining?b??a:changed?a:b;
      if(chosen!==undefined)here[k]=chosen;
      if(upload!==undefined)cloud[k]=upload;
    }
    return {here,cloud};
  }
  const {here,cloud}=fields(common,device,mine,theirs,pending);
  return {here:Object.keys(here).length?here:null,cloud:Object.keys(cloud).length?cloud:null};
}
