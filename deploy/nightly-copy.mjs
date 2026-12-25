// Scheduled Worker and Node task. Never exposed by an HTTP handler.
import {day,statement} from '../server/access.mjs';
import {maintain,midnight} from '../server/operations.mjs';
import {protection} from '../server/archive-protection.mjs';
import {tables,tableNames,readPage,d1Query,columnsFor} from '../server/export-source.mjs';
import {checkNames,writeArchive,same,verifier} from './atlas-archive.mjs';

const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const prefix='atlas_night_',meta=prefix+'state';
const shadow=t=>prefix+t;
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

async function drop(db){
  await db.batch([...tables.map(shadow),meta].map(t=>statement(db,'DROP TABLE IF EXISTS '+t)));
}

// D1 batches are transactional. Materialize a consistent, rowid-preserving
// snapshot in ordinary tables. No transaction stays open during bucket IO.
// A killed run leaves a frozen source, never a partially committed snapshot.
async function snapshot(db,spec,today){
  const query=d1Query(db);
  let names=await tableNames(query);
  if(names.includes(meta)){
    const [record]=await query('SELECT day FROM '+meta);
    if(record?.day===today)return;
    await drop(db);
    names=await tableNames(query);
  }
  checkNames(names);
  const create=['CREATE TABLE '+meta+' (day INTEGER NOT NULL)'];
  const statements=['INSERT INTO '+meta+' VALUES ('+today+')'];
  for(const table of tables){
    const columns=await columnsFor(query,table);
    if(!same(spec[table],columns))throw Error('Unexpected source schema.');
    const dest=shadow(table);
    create.push('CREATE TABLE '+dest+' AS SELECT * FROM '+table+' WHERE 0');
    // Never extend the lifetime of reports or daily pseudonyms via recovery.
    if(table==='atlas_events'||table==='atlas_faults')continue;
    statements.push('INSERT INTO '+dest+'(rowid,'+columns.map(c=>'"'+c+'"').join(',')+
      ') SELECT rowid,* FROM '+table);
  }
  await db.batch(create.map(sql=>statement(db,sql)));
  await db.batch(statements.map(sql=>statement(db,sql)));
}
function frozen(db,spec){
  const select=d1Query(db);
  return {names:async()=>tables,page:request=>readPage((sql,params)=>{
    const t=request.table;
    if(sql==='PRAGMA table_info('+t+')')return spec[t].map(name=>({name}));
    return select(sql.replace(' FROM '+t+' ',' FROM '+shadow(t)+' '),params);
  },request)};
}

async function expire(bucket,today){
  let group=[];
  for(const prefix of ['copies/','erased/']){
    for await(const key of keys(bucket,prefix)){
      const date=prefix==='copies/'?Date.parse(key.split('/')[1]):Number(key.slice(7,20));
      if(Number.isFinite(date)&&date<today-29*day)group.push(key);
      if(group.length===100){await bucket.delete(group);group=[]}
    }
  }
  if(group.length)await bucket.delete(group);
}

export async function scheduledCopy(env,spec,now=Date.now()){
  const {DB:db,ARCHIVES:bucket,ATLAS_IDENTITY_SECRET:secret}=env;
  const today=midnight(now),id=idFor(now),base=copyPath(id);
  await maintain(db,now);
  const secure=await protection(env);
  if(!bucket||bucket===env.BUCKET||typeof secret!=='string'||secret.trim().length<32)
    throw Error('A private archive binding and the identity secret registered for this database are required.');
  const guard=await statement(db,'SELECT verifier FROM atlas_identity_guard WHERE id=1').first();
  if(!guard||guard.verifier!==await verifier(secret))throw Error('Check the enrolled identity secret before export.');
  const complete=base+'complete';
  if(await bucket.get(complete)){
    const saved=JSON.parse(decoder.decode(await secure.get(complete)));
    if(saved.id!==id)throw Error('Invalid archive marker.');
    if((await tableNames(d1Query(db))).includes(meta))await drop(db);
    await expire(bucket,today);
    return saved;
  }
  await snapshot(db,spec,today);
  const buffer=new Uint8Array(partBytes);
  let offset=0,parts=0;
  const flush=async()=>{
    await secure.put(base+part(parts),buffer.subarray(0,offset));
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
  const report=await writeArchive(spec,{source:frozen(db,spec),identitySecret:secret,emit,pageSize:128,nightly:true});
  if(offset)await flush();
  const manifest={id,parts,report};
  await secure.put(complete,encoder.encode(JSON.stringify(manifest)));
  await drop(db);
  await expire(bucket,today);
  return manifest;
}
