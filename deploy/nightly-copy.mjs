// Scheduled Worker and Node task. Never exposed by an HTTP handler.
import {copyMeter} from './nightly-meter.mjs';
import {sweepBackup} from '../server/backup.mjs';
import {day,statement} from '../server/access.mjs';
import {maintain,midnight} from '../server/operations.mjs';
import {protection} from '../server/archive-protection.mjs';
import {checkSpace,clearInterrupted,withSnapshot} from './nightly-snapshot.mjs';
import {writeArchive,verifier} from './atlas-archive.mjs';

const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
export const partBytes=1024*1024;
const idFor=date=>new Date(date).toISOString().slice(0,10);
export const copyPath=id=>'copies/'+id+'/';
export const part=i=>String(i).padStart(8,'0');
export async function* keys(bucket,prefix){
  let cursor;
  do{
    const page=await bucket.list({prefix,cursor,limit:500});
    for(const {key} of page.objects)yield key;
    if(!page.truncated)break;
    if(!page.cursor||page.cursor===cursor)throw Error('Incomplete private bucket listing.');
    cursor=page.cursor;
  }while(true);
}

async function expire(bucket,today,complete){
  const base=copyPath(complete.id);
  let group=[];
  for(const prefix of ['copies/','erased/']){
    for await(const key of keys(bucket,prefix)){
      const date=prefix==='copies/'?Date.parse(key.split('/')[1]):Number(key.slice(7,20));
      // Only a verified completion can retire an earlier attempt's parts.
      const tail=key.startsWith(base)?key.slice(base.length):'';
      const partName=tail.match(/^(?:([a-f0-9-]{36})\/)?\d{8}$/);
      if((Number.isFinite(date)&&date<today-29*day)||tail==='space'||(partName&&partName[1]!==complete.run))
        group.push(key);
      if(group.length===100){await bucket.delete(group);group=[]}
    }
  }
  if(group.length)await bucket.delete(group);
}

export async function scheduledCopy(env,spec,now=Date.now()){
  const {ARCHIVES:bucket,ATLAS_IDENTITY_SECRET:secret}=env;
  const {db,stats}=copyMeter(env.DB);
  const today=midnight(now),id=idFor(now),base=copyPath(id);
  await clearInterrupted(db,now);
  const secure=await protection(env);
  if(!bucket||bucket===env.BUCKET||typeof secret!=='string'||secret.trim().length<32)
    throw Error('A private archive binding and the identity secret registered for this database are required.');
  const complete=base+'complete';
  const exists=await bucket.get(complete);
  if(!exists){
    try{await checkSpace({...env,DB:db})}
    catch{
      // A full database cannot be relied on to store its own alert.
      await secure.put(base+'space',encoder.encode(id));
      throw Object.assign(Error('Nightly copy stopped. Check database free space and capacity.'),{code:'archive_space'});
    }
  }
  await maintain(db,now);
  // Bound scheduled work even after a long outage. Continue next hour.
  for(let page=0;page<32;page++){
    if(await sweepBackup(db,now)<128)break;
  }
  const guard=await statement(db,'SELECT verifier FROM atlas_identity_guard WHERE id=1').first();
  if(!guard||guard.verifier!==await verifier(secret))throw Error('Check the enrolled identity secret before export.');
  if(exists){
    const saved=JSON.parse(decoder.decode(await secure.get(complete)));
    if(saved.id!==id)throw Error('Invalid archive marker.');
    await expire(bucket,today,saved);
    return saved;
  }
  const manifest=await withSnapshot(db,spec,now,async(source,run,current)=>{
    // Another invocation could have finished between our first read and
    // acquiring the database lease. Never replace its completed generation.
    if(await bucket.get(complete))throw Error('Nightly copy already complete.');
    const buffer=new Uint8Array(partBytes);
    let offset=0,parts=0;
    const flush=async()=>{
      await current();
      await secure.put(base+run+'/'+part(parts),buffer.subarray(0,offset));
      parts++;offset=0;
    };
    const emit=async text=>{
      const bytes=encoder.encode(text);
      for(let i=0;i<bytes.length;){
        const count=Math.min(bytes.length-i,buffer.length-offset);
        buffer.set(bytes.subarray(i,i+count),offset);
        offset+=count;i+=count;
        if(offset===buffer.length)await flush();
      }
    };
    const report=await writeArchive(spec,{source,identitySecret:secret,emit,pageSize:1024,nightly:true});
    if(offset)await flush();
    return {id,parts,report};
  },copy=>secure.put(complete,encoder.encode(JSON.stringify(copy))));
  await expire(bucket,today,manifest);
  const usage=stats();
  if(usage.rowsRead!==null)console.info('Atlas nightly copy',{...usage,snapshotRows:manifest.rowsWritten});
  return manifest;
}
