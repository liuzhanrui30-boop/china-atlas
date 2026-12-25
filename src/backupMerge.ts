import {DocumentError,itemKey,project,withoutNotes,type Change,type Item,type Row,type Snapshot} from './backupSchema';
import {completedFor} from './regionTasks';
import {regionalGuide,isRegionId} from './regionPlan';
import {nameLimit} from './tripNames';
import type {SavedTrip} from './tripsStore';
import type {RegionRecord} from './regionStore';
import {equal,mergeBook,mergeSets,mergeSettings,withLocal} from './backupFields';
import {documentReason,groupGeneratedId,type Reason} from './backupText';
import {cities} from './catalog';

export type Items=Map<string,Item>;
export type Skipped={name:string;reason:Reason|'capacity'};
export type Baseline={
  generation?:number;version?:number;notes:boolean;rows:Change[];
  pending?:{version:number;changes:Change[]};
  skipped?:Skipped[];held?:Record<string,Change|null>;
  settings?:Item['payload']|null;
};
const family=(v:Item|Change)=>v.kind==='checklist'||v.kind==='spending'?v.id:itemKey(v);
const members=(key:string)=>[key,'checklist/'+key,'spending/'+key];
const common=(v:Change|undefined,notes:boolean)=>v?.payload?(notes?v.payload:withoutNotes(v.kind,v.id,v.payload)):null;
const asChange=({kind,id,revision,payload}:Change):Change=>({kind,id,revision,payload});
const newId=()=>groupGeneratedId(globalThis.crypto?.randomUUID?.()??
  [1,2,3].map(()=>Math.random().toString(36).slice(2)).join(''));

export function copyTitle(entry:Item,zh:boolean){
  const region=entry.id.split('~')[0]!.replace(/^picks-/,'');
  const label=entry.payload.name??(entry.kind==='settings'?(zh?'设置':'Settings'):
    entry.kind==='favourites'?(zh?'收藏':'Favourites'):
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

// Never echo a number from a refused title in the status line. A route
// name still identifies the trip when its own name isn't safe to display.
function safeName(parent:Item,zh:boolean){
  const label=parent.payload.name;
  if(typeof label==='string'&&!documentReason(label))return label;
  const lang=zh?'chinese':'name';
  if(parent.kind==='city'){
    const {trip}=parent.payload as Pick<SavedTrip,'trip'>;
    return trip.preferences.cities.map(id=>cities[id][lang]).join(' → ');
  }
  const region=parent.id.split('~')[0]!.replace(/^picks-/,'');
  if(isRegionId(region))return regionalGuide(region).region[lang];
  return parent.kind==='settings'?(zh?'设置':'Settings'):(zh?'收藏':'Favourites');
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
  const refused=new Map<string,Reason>();
  if(!Array.isArray(snapshot.rows)||snapshot.rows.length>200||!Number.isSafeInteger(snapshot.version)||!Number.isSafeInteger(snapshot.generation)||
     typeof snapshot.notes!=='boolean'||typeof snapshot.enabled!=='boolean')throw Error('backup');
  for(const row of snapshot.rows){
    if(!Number.isSafeInteger(row.revision)||row.revision<=0||row.revision>snapshot.version||
       result.has(itemKey(row))||row.deleted!==(row.payload===null))throw Error('backup');
    if(!row.deleted)try{project(row.kind,row.id,row.payload,snapshot.notes,true)}
    catch(error){
      if(!(error instanceof DocumentError))throw error;
      refused.set(itemKey(row),error.reason);
    }
    result.set(itemKey(row),row);
  }
  return {remote:result,refused};
}

// Compare each item against the last observed server revision and the exact
// local projection of that revision. Device dates are never used for ordering.
export function reconcile(local:Items,base:Baseline,cloud:Snapshot,zh:boolean){
  const {remote,refused}=incomingRows(cloud),prior=new Map(base.rows.map(row=>[itemKey(row),row]));
  const live:Items=new Map(),result:Items=new Map(local);
  for(const [key,r] of remote)if(r.payload)live.set(key,{kind:r.kind,id:r.id,payload:r.payload});
  const baseline:Baseline={generation:cloud.generation,version:cloud.version,notes:cloud.notes,rows:cloud.rows.map(asChange)};
  // Rows cache the actual cloud snapshot. For an excluded edit, separately
  // remember the last *common* row, even if the cloud changed in the meantime.
  for(const [key,row] of Object.entries(base.held??{})){
    if(row)prior.set(key,row);
    else prior.delete(key);
  }
  let queuedSettings:Change|undefined;
  if(base.pending)for(const change of base.pending.changes){
    const r=remote.get(itemKey(change));
    if(r?.revision===base.pending.version+1&&equal(change.payload,r.payload))prior.set(itemKey(r),r);
    else if(itemKey(change)==='settings/main')queuedSettings=change;
  }
  const visible=new Map<string,Item['payload']>(),blocked=new Set<string>();
  function skip(key:string,item:Item,reason:Skipped['reason']){
    blocked.add(key);
    (baseline.skipped??=[]).push({name:safeName(local.get(family(item))??live.get(family(item))??item,zh),reason});
  }
  for(const [key,item] of local){
    try{visible.set(key,project(item.kind,item.id,item.payload,cloud.notes))}
    catch(error){
      if(!(error instanceof DocumentError))throw error;
      skip(key,item,error.reason);
    }
  }
  // Never restore a number that an older release let through. Its originating
  // device can still correct the exact version it previously backed up.
  for(const [key,reason] of refused){
    if(!blocked.has(key)&&!equal(common(prior.get(key),cloud.notes),remote.get(key)?.payload))
      skip(key,live.get(key)!,reason);
  }
  function hold(key:string){
    const row=prior.get(key);
    (baseline.held??={})[key]=row?{...row,payload:common(row,cloud.notes)}:null;
  }
  function take(key:string,value:Item|undefined){
    if(!value)result.delete(key);
    else result.set(key,withLocal(value,local.get(key),visible.get(key)??null));
  }
  const keys=new Set([...prior.values(),...remote.values(),...local.values()].map(family));
  let conflict=false,settingsUpload:Item['payload']|null|undefined;
  for(const group of keys){
    const familyKeys=members(group),excluded=familyKeys.some(k=>blocked.has(k));
    // A child can only be uploaded under a live trip. Don't invent a parent,
    // propagate a deletion, or detach an unsent edit while that trip is held.
    if(excluded&&(!live.has(group)||!local.has(group))){
      familyKeys.forEach(hold);
      continue;
    }
    const incoming=new Map<string,Item|undefined>();
    let clash=false,localChange=false,remoteChange=false;
    for(const k of familyKeys){
      if(blocked.has(k)){hold(k);continue}
      const here=local.get(k),before=prior.get(k),there=remote.get(k);
      const a=visible.get(k)??null,b=there?.payload??null;
      const item=here??there??before;
      if(!item||item.kind!=='settings'&&equal(a,b))continue;
      const previous=common(before,cloud.notes);
      const replace=(data:Item['payload']|null)=>incoming.set(k,data?{kind:item.kind,id:item.id,payload:data}:undefined);
      if(item.kind==='settings'){
        const main=k==='settings/main';
        const device=main&&base.settings!==undefined?base.settings:previous;
        const merged=mergeSettings(previous,device,a,b,main&&base.generation===undefined,main?queuedSettings?.payload:undefined);
        if(main){baseline.settings=merged.here;settingsUpload=merged.cloud}
        if(!equal(a,merged.here))replace(merged.here);
        continue;
      }
      const mine=!equal(a,previous);
      const theirs=(there?.revision??0)!==(before?.revision??0)&&(!equal(b,previous)||!!there?.deleted);
      if(mine)localChange=true;
      if(theirs)remoteChange=true;
      if(mine&&theirs){
        if(item.kind==='favourites'||item.kind==='checklist')replace(mergeSets(item.kind,previous,a,b));
        else if(item.kind==='spending'){
          const book=mergeBook(previous,a,b);
          if(book==='capacity'){
            skip(k,here!,'capacity');
            hold(k);
          }else if(book===undefined)clash=true;
          else replace(book);
        }else clash=true;
      }
      if(!cloud.notes&&here&&b&&!mine&&orphanedNote(here,live.get(k)!))clash=true;
      if(!mine)incoming.set(k,live.get(k));
    }
    // A deletion of the whole trip also conflicts with an edited child.
    if(localChange&&remoteChange&&(group.startsWith('city/')||group.startsWith('region/'))&&
       (!local.has(group)||!live.has(group)))clash=true;
    if(!clash&&group.startsWith('region/')){
      // Some tick IDs contain the dates of the plan. A move to another
      // week can make a concurrent tick impossible to keep on that plan.
      const candidate=(k:string)=>incoming.has(k)?incoming.get(k):local.get(k);
      const plan=candidate(group)?.payload.plan as RegionRecord['plan']|undefined;
      const ticks=candidate('checklist/'+group)?.payload.checked as string[]|undefined;
      if(plan&&ticks&&completedFor(plan,ticks).length!==ticks.length)clash=true;
    }
    if(clash){
      if(familyKeys.some(k=>blocked.has(k))){familyKeys.forEach(hold);continue}
      conflict=true;
      fork(result,local.has(group)?local:live,group,zh);
      for(const k of familyKeys){
        result.delete(k);
        if(local.has(group)&&live.has(k))result.set(k,live.get(k)!);
      }
    }else for(const [key,next] of incoming)take(key,next);
  }
  const changes:Change[]=[];
  for(const k of new Set([...remote.keys(),...result.keys()])){
    if(baseline.held&&Object.hasOwn(baseline.held,k))continue;
    const v=result.get(k),r=remote.get(k);
    const data=k==='settings/main'&&settingsUpload!==undefined?settingsUpload&&project('settings','main',settingsUpload,cloud.notes):
      !v?null:v===local.get(k)?visible.get(k)!:project(v.kind,v.id,v.payload,cloud.notes);
    if(equal(r?.payload,data))continue;
    const {kind,id}=v??r!;
    changes.push({kind,id,revision:r?.revision??0,payload:data});
  }
  if(changes.length)baseline.pending={version:cloud.version,changes};
  return {result,baseline,changes,conflict};
}

export function acknowledge(base:Baseline,version:number){
  if(!base.pending||version!==base.pending.version+1)throw Error('revision');
  const rows=new Map(base.rows.map(row=>[itemKey(row),row]));
  for(const change of base.pending.changes)rows.set(itemKey(change),{...change,revision:version});
  base.rows=[...rows.values()];
  base.version=version;
  delete base.pending;
}
