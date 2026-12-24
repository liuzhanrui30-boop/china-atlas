import {itemKey,stable,type Item} from './backupSchema';
import {fork,moveFamily,type Baseline,type Items} from './backupMerge';
import {mergeSets,mergeSettings} from './backupFields';
import {isTrip,type TripsStore,type SavedTrip} from './tripsStore';
import {localCurrency,validRegionPreferences,validOrder,isRegionId} from './regionPlan';
import {matchingAddresses,type RegionRecord} from './regionStore';
import {completedFor} from './regionTasks';
import {readMoney} from './money';
import type {SpendBook} from './spending';

export type Disk={read:(k:string)=>string|null;write:(k:string,value:string)=>void;removeKeys:(keys:string[])=>void};
export const stateKey='backup-state-v1',copiesKey='backup-copies-v1';
export const watched=['trips-v2','region-plans-v1','regional-days-v1','favorites-v1','travel-library-v1',
  'language','appearance','translate-language','money-v1',copiesKey];
export type Action='start'|'stop'|'erase'|'include'|'exclude';
type Library={base:Baseline;action?:Action;scrub?:boolean;notice?:boolean};
export type State=Library&{owner:string;choices:Record<string,boolean>;archives:Record<string,Library&{items:Item[]}>};
const blank=():Library=>({base:{rows:[],notes:false}});
const parse=<T,>(db:Disk,key:string,fallback:T):T=>{
  const raw=db.read(key);
  return raw===null?fallback:JSON.parse(raw);
};
export function readState(db:Disk){
  const state=parse<State>(db,stateKey,{...blank(),owner:'',choices:{},archives:{}});
  // An archive of the active owner exists only between the two switch
  // checkpoints. Never back up a partially replaced library.
  if(state.owner&&state.archives[state.owner])throw Error('switch interrupted');
  return state;
}
export function recoverSwitch(db:Disk){
  const state=parse<State|undefined>(db,stateKey,undefined);
  const staged=state?.archives[state.owner];
  if(!state||!staged)return false;
  applyItems(db,capture(db),asItems(staged.items));
  delete state.archives[state.owner];
  saveState(db,state);
  return true;
}
export const saveState=(db:Disk,state:State)=>db.write(stateKey,JSON.stringify(state));
const asItems=(entries:Item[])=>new Map(entries.map(v=>[itemKey(v),v]));
export function copies(db:Disk){return parse<Item[]>(db,copiesKey,[]).filter(v=>v.kind!=='checklist'&&v.kind!=='spending')}

function addTrip(items:Items,row:Item,checked:string[],book?:SpendBook){
  if(items.has(itemKey(row)))throw Error('duplicate');
  items.set(itemKey(row),row);
  const id=itemKey(row);
  if(checked.length)items.set('checklist/'+id,{kind:'checklist',id,payload:{checked}});
  if(book&&(book.entries.length||book.limit)){
    const currency=row.kind==='region'&&isRegionId(row.id)?localCurrency(row.id):'CNY';
    items.set('spending/'+id,{kind:'spending',id,payload:{...book,currency}});
  }
}

// Keep the unprojected local record here. Only project() may construct a
// network payload. A damaged store must never be interpreted as deletions.
export function capture(db:Disk):Items{
  const items=asItems(parse<Item[]>(db,copiesKey,[]));
  const store=parse<TripsStore>(db,'trips-v2',{items:[],activeId:''});
  if(!Array.isArray(store.items)||!db.read('trips-v2')&&db.read('trip-v1'))throw Error('storage');
  for(const {id,updatedAt,spending,trip,...rest} of store.items){
    if(!isTrip(trip))throw Error('trip');
    const {checked,...route}=trip;
    addTrip(items,{kind:'city',id,payload:{...rest,trip:route}},checked,spending);
  }
  const regions=parse<Record<string,RegionRecord>>(db,'region-plans-v1',{});
  for(const [id,{updated,spending,done,addresses,...record}] of Object.entries(regions)){
    if(!validRegionPreferences(record.plan)||record.plan.id!==id)throw Error('region');
    const payload=addresses&&Object.keys(addresses).length?{...record,addresses}:record;
    addTrip(items,{kind:'region',id,payload},completedFor(record.plan,done??[]),spending);
  }
  for(const [region,picks] of Object.entries(parse<Record<string,number[]>>(db,'regional-days-v1',{}))){
    if(!picks.length)continue;
    if(!validOrder(picks))throw Error('days');
    const id='picks-'+region;
    items.set('region/'+id,{kind:'region',id,payload:{picks}});
  }
  const {cities=[],places=[]}=parse<{cities?:string[];places?:string[]}>(db,'favorites-v1',{});
  const {saved:routes=[]}=parse<{saved?:string[]}>(db,'travel-library-v1',{});
  if(cities.length||places.length||routes.length)
    items.set('favourites/main',{kind:'favourites',id:'main',payload:{cities,places,routes}});
  const {currency,custom}=readMoney(parse(db,'money-v1',{}));
  const settings={language:db.read('language')??undefined,appearance:db.read('appearance')??undefined,
    translate:db.read('translate-language')??undefined,money:currency||Object.keys(custom).length?{currency,custom}:undefined};
  if(Object.values(settings).some(Boolean))items.set('settings/main',{kind:'settings',id:'main',payload:settings});
  return items;
}

const same=(a:unknown,b:unknown)=>stable(a)===stable(b);
const writeJSON=(db:Disk,k:string,v:unknown)=>{
  const value=JSON.stringify(v);
  if(db.read(k)!==value)db.write(k,value);
};
export function applyItems(db:Disk,before:Items,next:Items){
  const changed=new Set<string>();
  for(const key of new Set([...before.keys(),...next.keys()])){
    if(same(before.get(key),next.get(key)))continue;
    changed.add(key.replace(/^(checklist|spending)\//,''));
  }
  if(!changed.size)return false;
  const store=parse<TripsStore>(db,'trips-v2',{items:[],activeId:''});
  const cities=new Map(store.items.map(t=>[t.id,t]));
  const regions=parse<Record<string,RegionRecord>>(db,'region-plans-v1',{});
  const picks=parse<Record<string,number[]>>(db,'regional-days-v1',{});
  let cityChanged=false,regionChanged=false,picksChanged=false;
  for(const key of changed){
    if(key.includes('~'))continue;
    const data=next.get(key)?.payload;
    const id=key.split('/')[1]!;
    const checked=(next.get('checklist/'+key)?.payload.checked??[]) as string[];
    const book=next.get('spending/'+key)?.payload;
    const {currency,...fields}=book??{};
    const spending=book?fields as SpendBook:undefined;
    if(key.startsWith('city/')){
      cityChanged=true;
      if(!data)cities.delete(id);
      else{
        const record=data as Omit<SavedTrip,'updatedAt'|'id'>;
        const previous=Date.parse(cities.get(id)?.updatedAt??'')||0;
        cities.set(id,{...record,id,trip:{...record.trip,checked},spending,updatedAt:new Date(Math.max(Date.now(),previous+1)).toISOString()});
      }
    }else if(key.startsWith('region/picks-')){
      picksChanged=true;
      if(data)picks[id.slice(6)]=data.picks as number[];
      else delete picks[id.slice(6)];
    }else if(key.startsWith('region/')){
      regionChanged=true;
      if(!data)delete regions[id];
      else{
        const record=data as Omit<RegionRecord,'updated'|'done'>;
        const addresses=matchingAddresses(record.plan,record.addresses);
        const retained={...record.retainedAddresses,...record.addresses};
        for(const k of Object.keys(addresses))delete retained[k];
        regions[id]={...record,addresses,retainedAddresses:Object.keys(retained).length?retained:undefined,
          done:checked,spending,updated:Math.max(Date.now(),(regions[id]?.updated??0)+1)};
      }
    }else if(key==='favourites/main'){
      writeJSON(db,'favorites-v1',{...parse(db,'favorites-v1',{}),cities:data?.cities??[],places:data?.places??[]});
      writeJSON(db,'travel-library-v1',{...parse(db,'travel-library-v1',{}),saved:data?.routes??[]});
    }else if(key==='settings/main'){
      for(const [name,value] of [['language',data?.language],['appearance',data?.appearance],['translate-language',data?.translate]] as const){
        if(typeof value==='string')db.write(name,value);
        else db.removeKeys([name]);
      }
      const old=parse(db,'money-v1',{});
      writeJSON(db,'money-v1',{...old,...readMoney(old),currency:undefined,custom:{},...data?.money as object});
    }
  }
  const alternate=[...next.values()].filter(v=>v.id.includes('~'));
  if(alternate.length||db.read(copiesKey))writeJSON(db,copiesKey,alternate);
  if(cityChanged)writeJSON(db,'trips-v2',{...store,items:[...cities.values()],activeId:cities.has(store.activeId)?store.activeId:cities.keys().next().value??''});
  if(regionChanged)writeJSON(db,'region-plans-v1',regions);
  if(picksChanged)writeJSON(db,'regional-days-v1',picks);
  return true;
}

// The legacy regional editor has one slot per region. The same is true of
// favourites and settings. Swapping versions always retains the displaced one.
export function useCopy(db:Disk,key:string,zh:boolean){
  const before=capture(db),next=new Map(before),entry=before.get(key);
  if(!entry||!key.includes('~'))return;
  const main=key.split('~')[0]!;
  for(const k of [key,main])for(const prefix of ['','checklist/','spending/'])next.delete(prefix+k);
  const displaced=before.get(main);
  // Older versions could create an alternate list or settings record.
  // Reuse that slot on selection instead of issuing a new copy and marker.
  if(displaced&&(entry.kind==='settings'||entry.kind==='favourites')){
    next.set(key,{...entry,payload:{...displaced.payload,name:entry.payload.name,customName:true}});
  }else if(displaced)fork(next,before,main,zh);
  moveFamily(before,key,next,main.split('/')[1]!);
  if(entry.kind!=='region'||entry.id.startsWith('picks-')){
    const {name,customName,...values}=entry.payload;
    next.set(main,{...next.get(main)!,payload:values});
  }
  applyItems(db,before,next);
}

export function selectAccount(db:Disk,account:string,copy:boolean,zh:boolean){
  const state=readState(db);
  if(!state.owner||state.owner===account){
    state.owner=account;saveState(db,state);return false;
  }
  const previous=capture(db),stored=state.archives[account];
  const next=asItems(stored?.items??[]);
  if(copy)for(const [k,item] of previous){
    if(item.kind==='spending'||item.kind==='checklist')continue;
    const target=next.get(k);
    if(target&&(item.kind==='settings'||item.kind==='favourites')){
      const payload=item.kind==='settings'?mergeSettings(null,null,item.payload,target.payload,true).here:
        mergeSets('favourites',null,item.payload,target.payload);
      if(payload)next.set(k,{...item,payload});
    }else if(target)fork(next,previous,k,zh);
    else moveFamily(previous,k,next,item.id);
  }
  state.archives[state.owner]={base:state.base,action:state.action,scrub:state.scrub,notice:state.notice,items:[...previous.values()]};
  // Stage the original before replacing any old-format device key.
  saveState(db,state);
  try{
    applyItems(db,previous,next);
    db.removeKeys(['trip-focus-v1','trip-v1']);
    state.owner=account;
    state.base=stored?.base??blank().base;
    state.action=stored?.action;
    state.notice=stored?.notice;
    state.scrub=stored?.scrub;
    delete state.archives[account];
    saveState(db,state);
  }catch(error){
    recoverSwitch(db);
    throw error;
  }
  return true;
}
