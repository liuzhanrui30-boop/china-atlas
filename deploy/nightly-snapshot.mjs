// Keep a point-in-time view without an INSERT ... SELECT over the live database.
// While the reader streams, the first change to a row saves its old value.
// A newly inserted row gets a tombstone so it cannot enter this snapshot.
import {statement} from '../server/access.mjs';
import {midnight} from '../server/operations.mjs';
import {tables,tableNames,readPage,d1Query,columnsFor} from '../server/export-source.mjs';
import {checkNames,same} from './atlas-archive.mjs';

const prefix='atlas_night_',state=prefix+'state',shadow=t=>prefix+t;
const captured=tables.filter(t=>t!=='atlas_events'&&t!=='atlas_faults');
const triggers=captured.flatMap(t=>['insert','update','delete'].map(event=>shadow(t)+'_'+event))
  .concat(shadow('atlas_challenges')+'_replace');
const batch=(db,sql)=>db.batch(sql.map(s=>statement(db,s)));
const detach=db=>batch(db,triggers.map(name=>'DROP TRIGGER IF EXISTS '+name));
const duration=20*60*1000;
const full=()=>Object.assign(Error('Nightly copy stopped. Check database free space and capacity.'),{code:'archive_space'});

// Allow a full set of old values, overhead and headroom for normal writes.
// D1 Paid has a 10 GB ceiling. Node reports both SQLite and volume capacity.
export async function checkSpace(env){
  const db=env.DB;
  let used,available;
  if(db.snapshotSpace){
    ({used,available}=await db.snapshotSpace());
  }else{
    const result=await db.prepare('SELECT 1 AS archive_probe').all();
    used=result.meta?.size_after;
    available=10_000_000_000-used;
  }
  if(env.ATLAS_DB_CAPACITY_BYTES!==undefined){
    const cap=Number(env.ATLAS_DB_CAPACITY_BYTES);
    if(!Number.isSafeInteger(cap)||cap<=0)throw full();
    available=Math.min(available,cap-used);
  }
  if(!Number.isSafeInteger(used)||used<=0||!Number.isFinite(available)||
    available<Math.ceil(used*1.25)+16*1024*1024)throw full();
}

async function drop(db,names,detached=false){
  // Include the ordinary full-copy tables left by an interrupted older build.
  const saved=[...tables.map(shadow),state].filter(t=>names.includes(t));
  if(!saved.length)return;
  if(!detached)await detach(db);
  await batch(db,saved.map(t=>'DROP TABLE IF EXISTS '+t));
}

export async function clearInterrupted(db,now){
  const query=d1Query(db),names=await tableNames(query);
  if(names.includes(state)){
    const [record]=await query('SELECT * FROM '+state);
    if(record?.run&&record.day===midnight(now)&&record.expires>now)
      throw Error('Nightly copy already running.');
  }
  await drop(db,names);
}

function capture(table,columns,expires){
  const dest=shadow(table),fields=columns.map(c=>'"'+c+'"');
  const old=fields.map(c=>'OLD.'+c).join(',');
  const live="CAST(strftime('%s','now') AS INTEGER)<"+Math.floor(expires/1000);
  const first=id=>'NOT EXISTS (SELECT 1 FROM '+dest+' WHERE _rid='+id+')';
  const inserted='INSERT INTO '+dest+'(_rid,_absent) SELECT NEW.rowid,1 WHERE '+first('NEW.rowid')+';';
  const save='INSERT INTO '+dest+' SELECT OLD.rowid,0,'+old+' WHERE '+first('OLD.rowid')+';';
  const trigger=(name,event,body)=>'CREATE TRIGGER '+dest+'_'+name+' '+event+' ON '+table+
    ' WHEN '+live+' BEGIN '+body+' END';
  const commands=[
    trigger('insert','AFTER INSERT',inserted),
    trigger('delete','AFTER DELETE',save),
    trigger('update','AFTER UPDATE',save+' '+inserted)
  ];
  // SQLite REPLACE can silently remove a conflicting email challenge without
  // firing DELETE triggers. Save that unique-key collision before it happens.
  if(table==='atlas_challenges')commands.push(trigger('replace','BEFORE INSERT',
    'INSERT INTO '+dest+' SELECT c.rowid,0,c.* FROM atlas_challenges c WHERE '+
    '(c.identity=NEW.identity OR c.digest=NEW.digest) AND '+first('c.rowid')+';'));
  return commands;
}

function frozen(db,spec){
  const select=d1Query(db);
  return {names:async()=>tables,page:request=>{
    const t=request.table,columns=spec[t];
    if(!captured.includes(t))return {columns,rows:[],more:false};
    const dest=shadow(t);
    // Push the cursor and limit into the ordered merge. Sorting only outside
    // the UNION would scan all remaining rows on every page.
    const view=(live='',saved='',order='')=>'(SELECT a.rowid AS rowid,a.* FROM '+t+' a WHERE NOT EXISTS '+
      '(SELECT 1 FROM '+dest+' b WHERE b._rid=a.rowid)'+live+' UNION ALL SELECT _rid AS rowid,'+
      columns.map(c=>'"'+c+'"').join(',')+' FROM '+dest+' WHERE _absent=0'+saved+order+')';
    return readPage(select,request,{columns,relation:view(),range(after,count){
      const bound=after!==null;
      return {relation:view(bound?' AND a.rowid>CAST(? AS INTEGER)':'',bound?' AND _rid>CAST(? AS INTEGER)':'',
        ' ORDER BY 1 LIMIT ?'),params:bound?[after,after,String(count)]:[String(count)]};
    }});
  }};
}

// The lease also disables capture after a hard stop, even before the next
// hourly invocation removes the abandoned tables. Never resume a stale view.
export async function withSnapshot(db,spec,now,write,publish){
  const query=d1Query(db),run=crypto.randomUUID(),today=midnight(now);
  const expires=Math.floor((now+duration)/1000)*1000;
  checkNames(await tableNames(query));
  const create=[statement(db,'CREATE TABLE '+state+' AS SELECT ? AS run,? AS day,? AS expires',run,today,expires)];
  const enable=[];
  for(const t of tables){
    const columns=await columnsFor(query,t);
    if(!same(spec[t],columns))throw Error('Unexpected source schema.');
    if(!captured.includes(t))continue;
    create.push(statement(db,'CREATE TABLE '+shadow(t)+' (_rid INTEGER PRIMARY KEY,_absent INTEGER,'+
      columns.map(c=>'"'+c+'"').join(',')+')'));
    enable.push(...capture(t,columns,expires));
  }
  const lease=async()=> (await query("SELECT *,CAST(strftime('%s','now') AS INTEGER) AS clock FROM "+state))[0];
  const current=async()=>{
    // Check the trigger clock too. An application clock behind the database
    // must never let us publish after the triggers stopped saving old values.
    const saved=await lease(),clock=Date.now();
    if(saved?.run!==run||saved.day!==today||saved.expires!==expires||!(saved.clock*1000<expires)||
      midnight(clock)!==today||clock>=expires)throw Error('Expired nightly snapshot.');
  };
  let detached=false;
  try{
    await db.batch(create);
    await batch(db,enable);
    await current();
    const result=await write(frozen(db,spec),run,current);
    await current();
    await detach(db);
    detached=true;
    const [row]=await query('SELECT 1+'+captured.map(t=>'(SELECT COUNT(*) FROM '+shadow(t)+')').join('+')+' AS n');
    await current();
    const manifest={...result,run,rowsWritten:row.n};
    await publish(manifest);
    return manifest;
  }finally{
    const names=await tableNames(query);
    if(names.includes(state)&&(await lease())?.run===run)await drop(db,names,detached);
  }
}
