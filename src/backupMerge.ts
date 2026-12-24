import {itemKey,project,stable,type Change,type Item,type Row,type Snapshot} from './backupSchema';
import {regionalGuide,isRegionId} from './regionPlan';
import {nameLimit} from './tripNames';
import type {SavedTrip} from './tripsStore';
import type {RegionRecord} from './regionStore';
import type {SpendBook} from './spending';

export type Items=Map<string,Item>;
export type Baseline={generation?:number;notes:boolean;rows:Change[];pending?:{version:number;changes:Change[]}};
const equal=(a:unknown,b:unknown)=>stable(a??null)===stable(b??null);
const family=(v:Item|Change)=>v.kind==='checklist'||v.kind==='spending'?v.id:itemKey(v);
const members=(key:string)=>[key,'checklist/'+key,'spending/'+key];
const payload=(v:Item|Change|undefined,notes:boolean)=>v?.payload?project(v.kind,v.id,v.payload,notes):null;
const asChange=({kind,id,revision,payload}:Change):Change=>({kind,id,revision,payload});
const newId=()=>globalThis.crypto?.randomUUID?.()??[1,2,3].map(()=>Math.random().toString(36).slice(2)).join('-');

export function copyTitle(entry:Item,zh:boolean){
  const region=entry.id.split('~')[0]!.replace(/^picks-/,'');
  const label=entry.payload.name??(entry.kind==='settings'?(zh?'设置':'Settings'):
    entry.kind==='favourites'?(zh?'收藏':'Favorites'):
    isRegionId(region)?regionalGuide(region).region[zh?'chinese':'name']:(zh?'行程':'Trip'));
  const suffix=zh?'（来自另一台设备）':' (from another device)';
  return Array.from(String(label)).slice(0,nameLimit-suffix.length).join('')+suffix;
}

export function moveFamily(source:Items,from:string,to:Items,id:string,title?:string){
  const parent=source.get(from);
  if(!parent)return;
  for(const k of members(from)){
    const value=source.get(k);
    if(!value)continue;
    const next={...value,id:k===from?id:parent.kind+'/'+id};
    if(title&&k===from)next.payload={...next.payload,name:title,customName:true};
    to.set(itemKey(next),next);
  }
}
export function fork(items:Items,source:Items,key:string,zh:boolean){
  const old=source.get(key);
  if(!old)throw Error('missing trip');
  const id=old.kind==='city'?'trip-'+newId():old.id.split('~')[0]+'~'+newId();
  moveFamily(source,key,items,id,copyTitle(old,zh));
}

// Only the public projection is replaced when the account excludes notes.
// Preserve addresses by stay, notes by day and expense titles by stable ID.
function restorePrivate(incoming:Item,old:Item):Item{
  const value={...incoming.payload},prior=old.payload;
  if(incoming.kind==='spending'){
    const previous=(prior as SpendBook).entries;
    value.entries=(value as SpendBook).entries.map(e=>{
      const title=previous.find(p=>p.id===e.id)?.title;
      return title?{...e,title}:e;
    });
  }else if(incoming.kind==='city'){
    const before=(prior as Pick<SavedTrip,'trip'>).trip;
    const trip=(value as Pick<SavedTrip,'trip'>).trip;
    const {arrivalPoint,departurePoint}=before.preferences;
    value.trip={...trip,stays:before.stays,preferences:{...trip.preferences,arrivalPoint,departurePoint},
      days:trip.days.map(d=>{
        const day=before.days.find(p=>p.date===d.date&&p.city===d.city);
        return {...d,custom:day?.custom,agent:d.agent&&{...d.agent,note:day?.agent?.note}};
      })};
    value.bookings=prior.bookings;
  }else if(incoming.kind==='region'&&value.plan){
    const record=prior as Pick<RegionRecord,'addresses'|'bookings'|'retainedAddresses'>;
    value.addresses=record.addresses;
    value.retainedAddresses=record.retainedAddresses;
    value.bookings=record.bookings;
  }
  return {...incoming,payload:value};
}

// An edited day can leave nowhere to attach a private note on a device
// that never shared it. Keep the entire old trip in that case.
function orphanedNote(old:Item,incoming:Item){
  if(old.kind!=='city')return false;
  const previous=(old.payload as Pick<SavedTrip,'trip'>).trip;
  const next=(incoming.payload as Pick<SavedTrip,'trip'>).trip;
  return previous.days.some(d=>{
    if(!d.custom?.length&&!d.agent?.note)return false;
    const match=next.days.find(n=>n.date===d.date&&n.city===d.city);
    return !match||!!d.agent?.note&&!match.agent;
  });
}

function incomingRows(snapshot:Snapshot){
  const result=new Map<string,Row>();
  if(!Array.isArray(snapshot.rows)||snapshot.rows.length>200||!Number.isSafeInteger(snapshot.version)||!Number.isSafeInteger(snapshot.generation)||
     typeof snapshot.notes!=='boolean'||typeof snapshot.enabled!=='boolean')throw Error('backup');
  for(const row of snapshot.rows){
    if(!Number.isSafeInteger(row.revision)||row.revision<=0||row.revision>snapshot.version||
       result.has(itemKey(row))||row.deleted!==(row.payload===null))throw Error('backup');
    if(!row.deleted)project(row.kind,row.id,row.payload,snapshot.notes,true);
    result.set(itemKey(row),row);
  }
  return result;
}

// Compare each item against the last observed server revision and the exact
// local projection of that revision. Device dates are never used for ordering.
export function reconcile(local:Items,base:Baseline,cloud:Snapshot,zh:boolean){
  const remote=incomingRows(cloud),prior=new Map(base.rows.map(row=>[itemKey(row),row]));
  const live:Items=new Map(),result:Items=new Map(local);
  for(const [key,r] of remote)if(r.payload)live.set(key,{kind:r.kind,id:r.id,payload:r.payload});
  // A lost response may have been followed by more edits on this device.
  if(base.pending)for(const change of base.pending.changes){
    const r=remote.get(itemKey(change));
    if(r?.revision===base.pending.version+1&&equal(change.payload,r.payload))prior.set(itemKey(r),r);
  }
  const keys=new Set([...prior.values(),...remote.values(),...local.values()].map(family));
  let conflict=false;
  for(const group of keys){
    const take=new Set<string>();
    let clash=false,localChange=false,remoteChange=false;
    for(const k of members(group)){
      const here=local.get(k),before=prior.get(k),there=remote.get(k);
      const a=payload(here,cloud.notes),b=there?.payload??null;
      if(equal(a,b))continue;
      const previous=payload(before,cloud.notes);
      const mine=!equal(a,previous);
      const theirs=(there?.revision??0)!==(before?.revision??0)&&(!equal(b,previous)||!!there?.deleted);
      if(mine)localChange=true;
      if(theirs)remoteChange=true;
      if(mine&&theirs)clash=true;
      if(!cloud.notes&&here&&b&&!mine&&orphanedNote(here,live.get(k)!))clash=true;
      if(!mine)take.add(k);
    }
    // A deletion of the whole trip also conflicts with an edited child.
    if(localChange&&remoteChange&&(!local.has(group)||!live.has(group)))clash=true;
    if(clash){
      conflict=true;
      fork(result,local.has(group)?local:live,group,zh);
      for(const k of members(group)){
        result.delete(k);
        if(local.has(group)&&live.has(k))result.set(k,live.get(k)!);
      }
    }else for(const k of take){
      const next=live.get(k),old=local.get(k);
      if(!next)result.delete(k);
      else result.set(k,!cloud.notes&&old?restorePrivate(next,old):next);
    }
  }
  const changes:Change[]=[];
  for(const k of new Set([...remote.keys(),...result.keys()])){
    const v=result.get(k),r=remote.get(k),data=payload(v,cloud.notes);
    if(equal(r?.payload,data))continue;
    const {kind,id}=v??r!;
    changes.push({kind,id,revision:r?.revision??0,payload:data});
  }
  const baseline:Baseline={generation:cloud.generation,notes:cloud.notes,rows:cloud.rows.map(asChange)};
  if(changes.length)baseline.pending={version:cloud.version,changes};
  return {result,baseline,changes,conflict};
}

export function acknowledge(base:Baseline,version:number){
  if(!base.pending||version!==base.pending.version+1)throw Error('revision');
  const rows=new Map(base.rows.map(row=>[itemKey(row),row]));
  for(const change of base.pending.changes)rows.set(itemKey(change),{...change,revision:version});
  base.rows=[...rows.values()];
  delete base.pending;
}
