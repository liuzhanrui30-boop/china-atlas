import fs from 'node:fs/promises';
import {resolve,basename} from 'node:path';
import {syncBuiltinESMExports} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {schema,sqliteQuery,schemaDatabase} from '../deploy/atlas-data.mjs';
import {scheduledCopy,partBytes} from '../deploy/nightly-copy.mjs';
import {withSnapshot} from '../deploy/nightly-snapshot.mjs';
import {restoreNightly,recoveryBucket,runNightly} from '../deploy/nightly.mjs';
import {archiveFolder} from '../deploy/archive-folder.mjs';
import {workerBytes} from '../deploy/cloudflare.mjs';
import {service} from './service-fixture.mjs';
import {ok,playFixture} from './play-fixture.mjs';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {regionFragment} from '../src/regionStore.ts';
import {localDatabase} from '../server/local-db.mjs';
import {day} from '../server/access.mjs';
import {protection} from '../server/archive-protection.mjs';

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
  const api=service(t,kind,{ATLAS_ADMIN_KEY:secret(),ATLAS_IDENTITY_SECRET:secret(),ATLAS_ARCHIVE_KEY:secret(),ARCHIVES:storage});
  const {token,room}=await (await api.sync('create')).json();
  assert.ok(token&&room);
  const env={...api.env,DB:api.env.DB??localDatabase(api.db)};
  return {api,env,storage,token,room};
}
const remnants=(db,type=null)=>db.prepare("SELECT name FROM sqlite_master WHERE name GLOB 'atlas_night_*' AND (? IS NULL OR type=?)").all(type,type);

async function travellerRequests(api){
  const {sync,send,env,db}=api;
  const status=await ok(await api.status());
  const {token,room,...account}=await ok(await sync('create'));
  // Link the new key account using the real challenge and a local mail sink.
  let code;
  env.ATLAS_EMAIL_SIGN_IN='1';
  env.ATLAS_MAILER={send:async mail=>{code=mail.code}};
  const fields={token,provider:'email',email:'traveller@example.org'};
  const {nonce}=await ok(await sync('challenge',fields));
  const linked=await ok(await sync('link',{...fields,nonce,code}));
  const {token:session,room:signedInRoom}=await api.accountFor(fields.email);
  assert.equal(signedInRoom,room);
  const route=regionFragment(defaultRegionPlan('yn','2032-01-01'));
  const {room:teamRoom,...team}=await ok(await sync('push',{token,room,revision:0,code:route}));
  assert.equal(teamRoom,room);
  assert.equal(team.revision,1);
  const start=await ok(await send('/api/backup',{token,action:'start',version:0}));
  const changes=[{kind:'settings',id:'main',revision:0,payload:{language:'zh'}}];
  const backup=await ok(await send('/api/backup',{token,action:'write',version:start.version,changes}));
  assert.equal(backup.version,2);
  const question=await ok(await api.ask(session));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds').get().n,0);
  const balance=await ok(await api.status(session));
  assert.equal(balance.freeQuestionsLeft,4);
  const translation=await ok(await send('/api/language',{language:'en',reverse:false,text:'Tea, please.'},{
    headers:{authorization:'Bearer '+session},
    provider:()=>Response.json({choices:[{finish_reason:'stop',message:{content:'请给我一杯茶。'}}]})
  }));
  const message='How can I save a trip?';
  const {receipt,...support}=await ok(await send('/api/support',{action:'create',category:'help',message,consent:true}));
  const ticket=await ok(await send('/api/support',{action:'read',receipt}));
  assert.equal(ticket.message,message);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_feedback').get().n,1);
  api.state.record='acknowledged';
  const membership=await ok(await api.purchase(session));
  assert.equal(membership.member,true);
  // Generated credentials and room IDs were checked by using them above.
  return {status,account,linked,team,start,backup,question,balance,translation,support,ticket,membership};
}

for(const kind of ['local','worker']){
  test(kind+' traveller requests give the same answers during a snapshot',async t=>{
    const now=Date.now();
    t.mock.timers.enable({apis:['Date'],now});
    const normal=playFixture(t,kind),live=playFixture(t,kind);
    // Warm the address bucket so the first request updates it. Signup creates new buckets.
    for(const api of [normal,live])await ok(await api.status());
    const expected=await travellerRequests(normal);
    const {db,env}=live;
    await withSnapshot(env.DB??localDatabase(db),await schema(),now,async()=>{
      assert.deepEqual(await travellerRequests(live),expected);
      // Even the short-lived reservation was captured before settlement removed it.
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_night_atlas_question_holds WHERE _absent=1').get().n,1);
    },()=>{});
    assert.deepEqual(remnants(db),[]);
  });

  test(kind+' low or unknown space stops before any snapshot writes and alerts outside the database',async t=>{
    const {api,env,storage}=await fixture(t,kind);
    const now=Date.now(),base='copies/'+date(now)+'/',spec=await schema();
    const before=api.db.prepare('SELECT total_changes() n, (SELECT schema_version FROM pragma_schema_version) v').get();
    const old='copies/'+date(now-30*day)+'/complete';
    storage.files.set(old,Uint8Array.of(1));
    const insufficient={...env,ATLAS_DB_CAPACITY_BYTES:'1'};
    const unavailable={...env,DB:{...env.DB,prepare(sql){
      if(sql==='SELECT 1 AS archive_probe')return {all:async()=>({results:[{}]})};
      return env.DB.prepare(sql);
    },snapshotSpace:undefined}};
    const almostFull={...env,DB:{...env.DB,...(kind==='local'?{
      snapshotSpace:()=>({used:102400,available:1024})
    }:{prepare:sql=>sql==='SELECT 1 AS archive_probe'?
      {all:async()=>({meta:{size_after:9_999_999_000}})}:env.DB.prepare(sql)})}};
    for(const settings of [insufficient,almostFull,unavailable]){
      await assert.rejects(scheduledCopy(settings,spec,now),{code:'archive_space'});
      assert.deepEqual(api.db.prepare('SELECT total_changes() n, (SELECT schema_version FROM pragma_schema_version) v').get(),before);
      assert.deepEqual(remnants(api.db),[]);
      assert.deepEqual([...storage.files.keys()],[old,base+'space']);
      assert.ok(!Buffer.from(storage.files.get(base+'space')).includes(date(now)));
    }
    assert.equal((await api.admin()).recovery,'space');
    const done=await scheduledCopy(env,spec,now);
    assert.equal(done.rowsWritten,1);
    assert.equal((await api.admin()).recovery,'ready');
    assert.ok(!storage.files.has(base+'space'));
    assert.ok(!storage.files.has(old));
  });

  test(kind+' concurrent traveller writes keep the initial view and count each saved row just once',async t=>{
    const {api,env,storage,room}=await fixture(t,kind);
    const {db}=api,spec=await schema(),now=Date.now();
    db.prepare("INSERT INTO inbox VALUES('big','feedback',?,'','','now')").run('x'.repeat(partBytes+5000));
    db.prepare("INSERT INTO atlas_backup_state(account,enabled) VALUES(?,1)").run(room);
    db.prepare("INSERT INTO atlas_backup_items VALUES(?,'city','one',1,2,0,'old')").run(room);
    db.exec(`INSERT INTO atlas_weather(city,payload) VALUES('a','earlier'),('b','second');
      INSERT INTO atlas_challenges(digest,provider,identity,expires) VALUES('old','email','same',1);`);
    const put=storage.put;
    let expected;
    storage.put=async(key,bytes)=>{
      if(key.endsWith('/00000000')){
        assert.equal(db.isTransaction,false);
        await assert.rejects(scheduledCopy(env,spec,now),/already running/);
        // Finish a real visitor request while the uploader is still waiting.
        assert.equal((await api.sync('create')).status,200);
        db.exec(`UPDATE atlas_backup_items SET payload='new';
          UPDATE atlas_backup_items SET payload='newer';
          DELETE FROM atlas_weather WHERE city='b';
          INSERT INTO atlas_weather(rowid,city,payload) VALUES(2,'c','late');
          UPDATE atlas_weather SET payload='changed' WHERE city='a';
          INSERT OR REPLACE INTO atlas_challenges(digest,provider,identity,expires) VALUES('new','email','same',2);`);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_night_atlas_backup_items').get().n,1);
        expected=remnants(db,'table').reduce((sum,{name})=>sum+db.prepare('SELECT COUNT(*) n FROM '+name).get().n,0);
      }
      return put(key,bytes);
    };
    const result=await scheduledCopy(env,spec,now);
    assert.ok(expected>=7);
    assert.equal(result.rowsWritten,expected);
    assert.equal((await api.admin()).snapshotRowsWritten,expected);
    assert.deepEqual(remnants(db),[]);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_travelers').get().n,2);
    assert.equal(db.prepare('SELECT payload FROM atlas_backup_items').get().payload,'newer');
    assert.equal(db.prepare('SELECT digest FROM atlas_challenges').get().digest,'new');
    const restored=target(t);
    const {counts}=await restoreNightly({env,id:date(now),now,query:sqliteQuery(restored)});
    assert.equal(counts.atlas_travelers,1);
    assert.equal(restored.prepare('SELECT payload FROM atlas_backup_items').get().payload,'old');
    assert.equal(restored.prepare('SELECT digest FROM atlas_challenges').get().digest,'old');
    assert.deepEqual(restored.prepare('SELECT payload FROM atlas_weather ORDER BY city').all().map(r=>r.payload),['earlier','second']);
  });

  test(kind+' reap abandoned snapshots including old builds, reject stale runs and retry from fresh data',async t=>{
    const {api,env,storage}=await fixture(t,kind);
    const now=Date.parse('2035-01-05T09:00Z'),today=Math.floor(now/day)*day,base='copies/'+date(now)+'/';
    t.mock.timers.enable({apis:['Date'],now});
    const {db}=api,spec=await schema();
    // A process was killed with no chance to run finally. Leave an expired
    // same-day lease, a saved value and a live trigger in the database.
    db.exec(`CREATE TABLE atlas_night_state AS SELECT 'old' run,${today} day,${now-1} expires;
      CREATE TABLE atlas_night_inbox AS SELECT 'abandoned' details;
      CREATE TRIGGER atlas_night_inbox_insert AFTER INSERT ON inbox BEGIN
        INSERT INTO atlas_night_inbox VALUES('abandoned'); END;`);
    const put=storage.put;
    storage.put=async(key,bytes)=>{
      await put(key,bytes);
      if(key.endsWith('/00000000'))t.mock.timers.setTime(now+21*60000);
    };
    await assert.rejects(scheduledCopy(env,spec,now),/Expired nightly snapshot/);
    assert.deepEqual(remnants(db),[]);
    assert.ok(!storage.files.has(base+'complete'));
    const firstPart=storage.writes.at(-1);
    db.exec(`CREATE TABLE atlas_night_state AS SELECT ${today} day;
      CREATE TABLE atlas_night_inbox AS SELECT 'outdated' details;
      INSERT INTO inbox VALUES('latest','feedback','current','','','now');`);
    storage.put=put;
    const result=await scheduledCopy(env,spec);
    assert.ok(!firstPart.includes(result.run));
    assert.ok(!storage.files.has(firstPart));
    assert.deepEqual(remnants(db),[]);
    const restored=target(t);
    await restoreNightly({env,id:date(now),now,query:sqliteQuery(restored)});
    assert.equal(restored.prepare('SELECT details FROM inbox').get().details,'current');
    // Even a completed day must reap remnants left by a crash after publication.
    db.exec(`CREATE TABLE atlas_night_state AS SELECT 'yesterday' run,${today-day} day,${now+day} expires;
      CREATE TABLE atlas_night_atlas_weather AS SELECT 'stale' payload;`);
    assert.deepEqual(await scheduledCopy(env,spec),result);
    assert.deepEqual(remnants(db),[]);
  });

  test(kind+' original S5 flat archive parts still restore without a generation or write counter',async t=>{
    const {env,storage}=await fixture(t,kind);
    const now=Date.now(),id=date(now),base='copies/'+id+'/',secure=await protection(env);
    const {run,rowsWritten,...original}=await scheduledCopy(env,await schema(),now);
    assert.equal(original.parts,1);
    const path=base+run+'/00000000';
    await secure.put(base+'00000000',await secure.get(path));
    storage.files.delete(path);
    await secure.put(base+'complete',new TextEncoder().encode(JSON.stringify(original)));
    assert.deepEqual(await scheduledCopy(env,await schema(),now),original);
    const {counts}=await restoreNightly({env,id,now,query:sqliteQuery(target(t))});
    assert.equal(counts.atlas_travelers,1);
  });

  test(kind+' encrypted nightly snapshot, interrupted write, live changes, authenticated restore and later deletions',async t=>{
    const {api,env,storage,token,room}=await fixture(t,kind);
    const spec=await schema(),now=Date.now(),id=date(now),base='copies/'+id+'/';
    const marker='private hotel and passport';
    api.db.prepare("UPDATE atlas_travelers SET store_ref='old-ref',apple_token_hash='issued-hash' WHERE home=?").run(room);
    api.db.prepare("INSERT INTO atlas_entitlements VALUES('apple','current-pass','trip',?,'active',12,4)").run(room);
    api.db.exec(`INSERT INTO atlas_storekit VALUES('current-pass','apple',0,4,1,'delivery-hash',3,9,8);
      INSERT INTO atlas_apple_passes VALUES('previous-pass',1,2,3,'refunded');
      INSERT INTO atlas_apple_pass_updates VALUES('previous-pass',7)`);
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
      if(key.startsWith(base)&&key.endsWith('/00000001'))throw Error('interrupted');
      return put(key,bytes);
    };
    await assert.rejects(scheduledCopy(env,spec,now),/interrupted/);
    assert.deepEqual(remnants(api.db),[]);
    assert.ok(storage.files.has(old));
    assert.ok(!storage.files.has(base+'complete'));
    const restore=db=>restoreNightly({env,id,query:sqliteQuery(db),now});
    await assert.rejects(restore(target(t)),/Missing/);
    add.run('late','feedback','written after snapshot','','','now');
    storage.put=put;
    const manifest=await scheduledCopy(env,spec,now);
    // A failed run must release its old view. A fresh retry sees the new row.
    assert.deepEqual(remnants(api.db),[]);
    assert.equal(manifest.report.inbox.count,3);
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
    assert.equal(restored.prepare('SELECT apple_token_hash FROM atlas_travelers WHERE home=?').get(room).apple_token_hash,'issued-hash');
    assert.equal(restored.prepare('SELECT settlement FROM atlas_apple_passes').get().settlement,'refunded');
    assert.equal(restored.prepare('SELECT signed_at FROM atlas_apple_pass_updates').get().signed_at,7);
    await assert.rejects(restore(restored),/not empty/);
    const empty=target(t),failed=sqliteQuery(empty);
    await assert.rejects(restoreNightly({env:{...env,ATLAS_ARCHIVE_KEY:secret()},id,query:failed,now}));
    await assert.rejects(restoreNightly({env:{...env,ATLAS_IDENTITY_SECRET:secret()},id,query:failed,now}));
    const bytes=storage.files.get(base+manifest.run+'/00000001');
    bytes[31]^=1;
    await assert.rejects(restore(empty));
    assert.equal(empty.prepare('SELECT COUNT(*) n FROM inbox').get().n,0);
    bytes[31]^=1;
    assert.equal((await api.sync('delete',{token})).status,200);
    const after=target(t),applied=await restore(after);
    assert.equal(applied.applied,1);
    for(const table of ['atlas_travelers','atlas_backup_state','atlas_backup_items'])assert.equal(applied.counts[table],0);
    assert.equal(applied.counts.atlas_entitlements,0);
    assert.equal(applied.counts.atlas_storekit,0);
    assert.deepEqual(after.prepare('SELECT * FROM atlas_apple_pass_updates ORDER BY purchase_id').all().map(r=>({...r})),[
      {purchase_id:'current-pass',signed_at:4},{purchase_id:'previous-pass',signed_at:7}
    ]);
    assert.deepEqual(after.prepare('SELECT * FROM atlas_apple_passes ORDER BY purchase_id').all().map(r=>({...r})),[
      {purchase_id:'current-pass',starts_at:3,duration_ms:9,latest_start:8,settlement:'owned'},
      {purchase_id:'previous-pass',starts_at:1,duration_ms:2,latest_start:3,settlement:'refunded'}
    ]);
    assert.equal(applied.counts.inbox,3);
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
  const empty=new DatabaseSync(':memory:');
  assert.deepEqual(await recover(empty),restored);
  assert.equal(empty.isOpen,false);
  const exporter=schemaDatabase();
  exporter.prepare('INSERT INTO atlas_identity_guard SELECT 1,?').run(api.db.prepare('SELECT verifier FROM atlas_identity_guard').get().verifier);
  const saved=await runNightly(['export','local'],{...env,ATLAS_MEDIA_DIR:destination,ATLAS_ARCHIVE_DIR:root},()=>exporter);
  assert.equal(saved.report.atlas_travelers.count,1);
  assert.equal(exporter.isOpen,false);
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
