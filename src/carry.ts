// Only the standalone move pages import this module. Do not enumerate browser
// storage. In particular, account keys, backup state and consents stay behind.
import {applyItems,capture,type Disk} from './backupDevice';
import {projectForCarry,itemKey,type Item} from './backupSchema';
import {groupGeneratedId} from './backupText';
import {isTrip,saveTrip} from './tripsStore';

const names=['trips-v2','trip-v1','region-plans-v1','regional-days-v1'];
const key=(name:string)=>'china-atlas:'+name;
type Store=Pick<Storage,'getItem'|'setItem'>;
async function snapshot(store:Store){
  const before=new Map(names.map(name=>[name,store.getItem(key(name))]));
  const values=new Map(before);
  const legacy=before.get('trip-v1');
  if(before.get('trips-v2')===null&&legacy){
    const trip:unknown=JSON.parse(legacy);
    if(!isTrip(trip))throw Error('legacy');
    const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(legacy));
    const hex=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('');
    const id='legacy-'+groupGeneratedId(hex);
    values.set('trips-v2',JSON.stringify(saveTrip({items:[],activeId:''},trip,id)));
  }
  for(const name of names.slice(2)){
    const map=JSON.parse(values.get(name)??'{}');
    if(!map||typeof map!=='object'||Array.isArray(map))throw Error('region');
  }
  const disk:Disk={
    read:name=>values.get(name)??null,
    write(name,value){
      if(!names.includes(name))throw Error('scope');
      values.set(name,value);
    },
    removeKeys(){throw Error('scope')},
  };
  const current=capture(disk);
  function commit(){
    for(const name of names)if(store.getItem(key(name))!==before.get(name))throw Error('changed');
    for(const name of names){
      const value=values.get(name);
      if(value!=null&&value!==before.get(name))store.setItem(key(name),value);
    }
  }
  return {disk,current,commit};
}

const parent=(item:Item)=>itemKey(item).replace(/^(checklist|spending)\//,'');
const tripKind=(kind:string)=>['city','region','checklist','spending'].includes(kind);
function checked(item:Item,strict:boolean):Item{
  const {kind,id}=item;
  if(!tripKind(kind)||typeof id!=='string'||id.includes('~'))throw Error('scope');
  return {kind,id,payload:projectForCarry(item,strict)};
}
export async function packTrips(store:Store){
  const {current}=await snapshot(store);
  return [...current.values()].filter(row=>tripKind(row.kind)).map(row=>checked(row,false));
}

export async function acceptTrips(store:Store,rows:unknown){
  if(!Array.isArray(rows))throw Error('data');
  const incoming=new Map<string,Item>();
  for(const raw of rows){
    const item=checked(raw,true),id=itemKey(item);
    if(incoming.has(id))throw Error('duplicate');
    incoming.set(id,item);
  }
  const {disk,current,commit}=await snapshot(store);
  const merged=new Map(current);
  let added=0,kept=0;
  for(const item of incoming.values()){
    const id=itemKey(item),family=parent(item);
    if(!incoming.has(family))throw Error('missing trip');
    // An existing parent keeps all of its own data, even if it has no
    // checklist or spending yet. Preserve the selection on the new site.
    if(current.has(family)){
      if(family===id)kept++;
      continue;
    }
    merged.set(id,item);
    if(family===id)added++;
  }
  if(added){
    applyItems(disk,current,merged);
    commit();
  }
  return {added,kept};
}
