import fs from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {syncBuiltinESMExports} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {schema,sqliteQuery,schemaDatabase} from '../deploy/atlas-data.mjs';
import {scheduledCopy,partBytes} from '../deploy/nightly-copy.mjs';
import {restoreNightly,recoveryBucket,runNightly} from '../deploy/nightly.mjs';
import {archiveFolder} from '../deploy/archive-folder.mjs';
import {workerBytes} from '../deploy/cloudflare.mjs';
import {service} from './service-fixture.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {day} from '../server/access.mjs';

const secret=()=>randomBytes(32).toString('hex');
const target=t=>{const db=schemaDatabase();t.after(()=>db.close());return db};
const date=now=>new Date(now).toISOString().slice(0,10);
function bucket(){
  const files=new Map(),writes=[];
  return {files,writes,
    async get(name){return files.has(name)?new Response(files.get(name)):null},
    async put(name,bytes){writes.push(name);files.set(name,Uint8Array.from(bytes))},
    async delete(names){for(const name of names)files.delete(name)},
    async list({prefix,cursor}){
      const all=[...files.keys()].filter(k=>k.startsWith(prefix)&&(!cursor||k>cursor)).sort();
      return {objects:all.slice(0,3).map(key=>({key})),truncated:all.length>3,cursor:all[2]};
    }};
}
async function fixture(t,kind){
  const storage=bucket();
  const api=service(t,kind,{ATLAS_IDENTITY_SECRET:secret(),ATLAS_ARCHIVE_KEY:secret(),ARCHIVES:storage});
  const {token,room}=await (await api.sync('create')).json();
  assert.ok(token&&room);
  const env={...api.env,DB:api.env.DB??localDatabase(api.db)};
  return {api,env,storage,token,room};
}
for(const kind of ['local','worker']){
  test(kind+' encrypted nightly snapshot, interrupted write, live changes, authenticated restore and later deletions',async t=>{
    const {api,env,storage,token,room}=await fixture(t,kind);
    const spec=await schema(),now=Date.now(),id=date(now),base='copies/'+id+'/';
    const marker='private hotel and passport';
    const payload=marker+'北'.repeat(480000);
    const add=api.db.prepare('INSERT INTO inbox VALUES(?,?,?,?,?,?)');
    add.run('first','feedback',payload,'','','now');
    add.run('second','feedback',payload,'','','now');
    api.db.prepare('INSERT INTO atlas_backup_state(account,enabled) VALUES(?,1)').run(room);
    api.db.prepare("INSERT INTO atlas_backup_items VALUES(?,'city','first',1,2,0,?)").run(room,JSON.stringify({name:marker}));
    const old='copies/'+date(now-30*day)+'/complete';
    storage.files.set(old,Uint8Array.of(9));
    const put=storage.put;
    storage.put=async(key,bytes)=>{
      if(key===base+'00000001')throw Error('interrupted');
      return put(key,bytes);
    };
    await assert.rejects(scheduledCopy(env,spec,now),/interrupted/);
    assert.ok(storage.files.has(old));
    assert.ok(!storage.files.has(base+'complete'));
    const restore=db=>restoreNightly({env,id,query:sqliteQuery(db),now});
    await assert.rejects(restore(target(t)),/Missing/);
    add.run('late','feedback','written after snapshot','','','now');
    storage.put=put;
    const manifest=await scheduledCopy(env,spec,now);
    assert.equal(manifest.report.inbox.count,2);
    assert.ok(manifest.parts>=3);
    assert.ok(!storage.files.has(old));
    assert.equal(storage.writes.at(-1),base+'complete');
    for(const bytes of storage.files.values()){
      assert.ok(bytes.byteLength<=partBytes+28);
      assert.equal(Buffer.from(bytes).includes(marker),false);
      assert.equal(Buffer.from(bytes).includes(room),false);
    }
    const prev=storage.writes.length;
    assert.deepEqual(await scheduledCopy(env,spec,now),manifest);
    assert.equal(storage.writes.length,prev);
    const restored=target(t),result=await restore(restored);
    assert.deepEqual(result.report,manifest.report);
    for(const [table,stat] of Object.entries(result.report))assert.equal(result.counts[table],stat.count,table);
    assert.equal(restored.prepare('SELECT details FROM inbox LIMIT 1').get().details===payload,true);
    await assert.rejects(restore(restored),/not empty/);
    const empty=target(t),failed=sqliteQuery(empty);
    await assert.rejects(restoreNightly({env:{...env,ATLAS_ARCHIVE_KEY:secret()},id,query:failed,now}));
    await assert.rejects(restoreNightly({env:{...env,ATLAS_IDENTITY_SECRET:secret()},id,query:failed,now}));
    const bytes=storage.files.get(base+'00000001');
    bytes[31]^=1;
    await assert.rejects(restore(empty));
    assert.equal(empty.prepare('SELECT COUNT(*) n FROM inbox').get().n,0);
    bytes[31]^=1;
    assert.equal((await api.sync('delete',{token})).status,200);
    const after=target(t),applied=await restore(after);
    assert.equal(applied.applied,1);
    for(const table of ['atlas_travelers','atlas_backup_state','atlas_backup_items'])assert.equal(applied.counts[table],0);
    assert.equal(applied.counts.inbox,2);
    const erasure=[...storage.files.keys()].find(k=>k.startsWith('erased/'));
    assert.ok(!erasure.includes(room)&&!Buffer.from(storage.files.get(erasure)).includes(room));
    storage.files.get(erasure)[21]^=1;
    let calls=0;
    await assert.rejects(restoreNightly({env,id,now,query:()=>{calls++}}));
    assert.equal(calls,0);
  });
}

test('R2 and local storage use separate keys, actual Worker schedule keeps 30 UTC copies and no public route',async t=>{
  const {env,storage}=await fixture(t,'worker'),spec=await schema();
  const source=await workerBytes('staging');
  const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
  assert.equal(typeof worker.scheduled,'function');
  await assert.rejects(scheduledCopy({...env,ATLAS_ARCHIVE_KEY:env.ATLAS_IDENTITY_SECRET},spec));
  await assert.rejects(scheduledCopy({...env,BUCKET:storage},spec));
  await assert.rejects(archiveFolder(process.cwd()),/repository/);
  const today=Date.now();
  for(let i=31;i>=1;i--)storage.files.set('copies/'+date(today-i*day)+'/complete',Uint8Array.of(1));
  await worker.scheduled({},env);
  assert.equal([...storage.files.keys()].filter(key=>key.endsWith('/complete')).length,30);
  assert.equal((await worker.fetch(new Request('https://atlas.example/copies/'+date(today)+'/complete'),env)).status,404);
  await assert.rejects(restoreNightly({env,id:date(today-30*day),now:today}),/unexpired/);
});

test('remote recovery reads only the private environment bucket and fails closed on ambiguous pagination',async()=>{
  const settings={CLOUDFLARE_ACCOUNT_ID:secret().slice(0,32),CLOUDFLARE_API_TOKEN:secret()};
  const remote=recoveryBucket('staging',settings,async(url,options)=>{
    assert.equal(options.redirect,'error');
    assert.equal(new URL(url).hostname,'api.cloudflare.com');
    assert.match(new URL(url).pathname,/staging-private-copies/);
    return Response.json({success:true,result:[]});
  });
  await assert.rejects(remote.list({prefix:'erased/'}),/Incomplete/);
});

test('local folder adapter streams encrypted parts through private atomic files and replays an erase without touching disk',async t=>{
  // Model the external private directory in memory. No test writes a copy in
  // the repository or opens a real file outside it.
  const files=new Map(),root=resolve('..','synthetic-archive');
  const destination=resolve('..','synthetic-restored'),file=resolve(destination,'media.sqlite');
  const db=target(t),spec=await schema(),now=Date.now();
  const {api,env,token,room}=await fixture(t,'local');
  api.db.prepare('INSERT INTO atlas_backup_state(account,enabled) VALUES(?,1)').run(room);
  api.db.prepare("INSERT INTO atlas_backup_items VALUES(?,'city','first',0,2,0,?)").run(room,JSON.stringify({name:'synthetic'}));
  t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports()});
  t.mock.method(fs,'realpath',async p=>resolve(p));
  t.mock.method(fs,'lstat',async path=>{
    const folder=path===root||path===destination;
    if(!folder&&path!==file&&!files.has(path))throw Object.assign(Error('No file'),{code:'ENOENT'});
    return {isFile:()=>path===file||files.has(path),isDirectory:()=>folder};
  });
  t.mock.method(fs,'open',async(path,mode,permission)=>{
    assert.equal(mode,'wx');assert.equal(permission,0o600);assert.ok(!files.has(path));
    return {writeFile:async bytes=>files.set(path,Uint8Array.from(bytes)),sync:async()=>{},close:async()=>{}};
  });
  t.mock.method(fs,'rename',async(from,to)=>{assert.match(from,/\.partial$/);files.set(to,files.get(from));files.delete(from)});
  t.mock.method(fs,'unlink',async key=>files.delete(key));
  t.mock.method(fs,'readFile',async path=>files.get(path));
  t.mock.method(fs,'readdir',async()=>Array.from(files.keys(),path=>basename(path)));
  syncBuiltinESMExports();
  env.ARCHIVES=api.env.ARCHIVES=await archiveFolder(root);
  await scheduledCopy(env,spec,now);
  assert.equal((await api.send('/api/backup',{token,action:'erase',version:0})).status,200);
  const restored=await restoreNightly({env,id:date(now),now,query:sqliteQuery(db)});
  assert.equal(restored.counts.atlas_backup_items,0);
  assert.equal(restored.counts.atlas_travelers,1);
  const state=db.prepare('SELECT version,generation,enabled,notes FROM atlas_backup_state').get();
  assert.deepEqual({...state},{version:1,generation:1,enabled:0,notes:0});
  assert.equal(restored.applied,1);
  assert.ok([...files.keys()].every(key=>key.startsWith(root)&&!key.endsWith('.partial')));
  await assert.rejects(env.ARCHIVES.get('copies/../../unsafe'));
  // The CLI must keep an existing migrated target open until all verification
  // and erasure replay have finished, then close it even on refusal.
  const recover=connection=>runNightly(['restore','local',date(now)],
    {...env,ATLAS_MEDIA_DIR:destination,ATLAS_ARCHIVE_DIR:root},path=>{
      assert.equal(path,file);
      return connection;
    });
  const migrated=schemaDatabase();
  assert.deepEqual(await recover(migrated),restored);
  assert.equal(migrated.isOpen,false);
  const occupied=schemaDatabase();
  occupied.exec("INSERT INTO inbox VALUES('existing','feedback','keep','','','now')");
  await assert.rejects(recover(occupied),/not empty/);
  assert.equal(occupied.isOpen,false);
});

test('private R2 recovery reads a complete paged deletion log, applies feedback erasure and rejects journal outages',async t=>{
  const {api,env,storage,token}=await fixture(t,'worker');
  const now=Date.now(),id=date(now);
  const provider=async(url,options)=>{
    assert.equal(options.redirect,'error');
    const address=new URL(url);
    if(address.pathname.endsWith('/objects')){
      const page=await storage.list({prefix:address.searchParams.get('prefix'),cursor:address.searchParams.get('cursor')});
      return Response.json({success:true,result:page.objects,result_info:{is_truncated:page.truncated,cursor:page.cursor}});
    }
    return await storage.get(address.pathname.split('/objects/')[1])??new Response(null,{status:404});
  };
  const remote=recoveryBucket('production',{CLOUDFLARE_ACCOUNT_ID:secret().slice(0,32),CLOUDFLARE_API_TOKEN:secret()},provider);
  const records=[];
  for(let i=0;i<5;i++){
    const receipt=secret();
    const hash=Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(receipt))).toString('hex');
    records.push(receipt);
    api.db.prepare("INSERT INTO atlas_feedback VALUES(?,?,'help','fixture',NULL,?,NULL)").run(crypto.randomUUID(),hash,now);
  }
  await scheduledCopy(env,await schema(),now);
  for(const receipt of records)assert.equal((await api.send('/api/support',{action:'delete',receipt})).status,200);
  const result=await restoreNightly({env:{...env,ARCHIVES:remote},id,now,query:sqliteQuery(target(t))});
  assert.equal(result.report.atlas_feedback.count,5);
  assert.equal(result.counts.atlas_feedback,0);
  assert.equal(result.applied,5);
  storage.put=async()=>{throw Error('private backend failure')};
  assert.equal((await api.sync('delete',{token})).status,503);
  assert.equal((await api.sync('read',{token})).status,200);
});
