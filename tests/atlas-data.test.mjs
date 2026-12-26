import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import bridge,{marker,tables,d1Query,readPage} from '../server/export-source.mjs';
import {exportAtlas,importAtlas,schemaDatabase,sourceFromQuery,sqliteQuery,remoteSource} from '../deploy/atlas-data.mjs';
import {archivePath,cloudQuery} from '../deploy/transfer-data.mjs';
import {service,workerDB} from './service-fixture.mjs';
import {digest} from '../server/access.mjs';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {tripCode} from '../src/transfer.ts';

const random=()=>randomBytes(32).toString('hex');
const secret=random();
const linesOf=archive=>async function*(){yield* archive.trimEnd().split('\n')};
const fresh=t=>{const db=schemaDatabase();t.after(()=>db.close());return db};
async function fixture(t){
  const server=service(t,'worker',{ATLAS_IDENTITY_SECRET:secret});
  const {token,room}=await (await server.sync('create')).json();
  const code=tripCode(buildTrip(defaultPreferences()));
  assert.equal((await server.sync('push',{token,room,revision:0,code})).status,200);
  const session=random(),db=server.db;
  db.prepare('INSERT INTO atlas_sessions VALUES(?,?,?)').run(await digest(session),room,Date.now()+86400000);
  // Non-empty examples for every migration. Exercise supported storage classes
  // independently of their declared affinities, including large integers.
  db.exec(`
    INSERT INTO media VALUES ('m','西安','摄影','title','photo','image/jpeg','2020',NULL);
    INSERT INTO translation_limit VALUES ('period',1);
    INSERT INTO atlas_feedback VALUES ('f','receipt','media','private example',NULL,1,NULL);
    INSERT INTO atlas_weather(city,payload) VALUES('bj','{"temp":1}'),('sh',''),('gz',NULL);
    INSERT INTO atlas_guides VALUES(1,'123','{}');
    INSERT INTO atlas_rates VALUES('rate',char(97,10,98),1.25,9007199254740993);
    INSERT INTO atlas_forecast_limit VALUES('met',1,2);
    INSERT INTO atlas_identities SELECT 'hash',home,'google' FROM atlas_travelers;
    INSERT INTO atlas_identities SELECT 'apple-hash',home,'apple' FROM atlas_travelers;
    INSERT INTO atlas_apple_sessions SELECT digest,'apple-hash' FROM atlas_sessions;
    INSERT INTO atlas_apple_events VALUES('event-hash','apple-hash','receipt');
    INSERT INTO atlas_apple_tokens VALUES('apple-hash','app.example','sealed-private-grant');
    INSERT INTO atlas_free_history VALUES('forgotten',2);
    INSERT INTO atlas_challenges VALUES('digest','email',NULL,NULL,NULL,0,1);
    INSERT INTO atlas_entitlements SELECT 'play','p','pass',home,'active',3,4 FROM atlas_travelers;
    INSERT INTO atlas_question_holds SELECT 'hold',home,1,1,2 FROM atlas_travelers;
    INSERT INTO atlas_store_checks VALUES('play','id','req',10);
    UPDATE atlas_travelers SET store_ref='existing';
    INSERT INTO atlas_translation_slots VALUES('1','sub','photo',2,3);
    INSERT INTO atlas_spend_holds VALUES('1',1,'text',NULL);
    INSERT INTO atlas_usage VALUES(1,'text',1,2,3,4,5,6,7,8);
    INSERT INTO atlas_budget_alerts VALUES('month',50,0);
    INSERT INTO atlas_backup_state(account,enabled) SELECT home,1 FROM atlas_travelers;
    INSERT INTO atlas_backup_items SELECT home,'city','saved',1,2,0,'{"name":"北京"}' FROM atlas_travelers;
    INSERT INTO atlas_backup_items SELECT home,'region','yn',2,3,1,NULL FROM atlas_travelers;
    INSERT INTO atlas_play_passes VALUES('p',1,2,3,'owned');
    INSERT INTO atlas_entitlements SELECT 'apple','a','pass',home,'active',3,4 FROM atlas_travelers;
    INSERT INTO atlas_storekit VALUES('a','apple',1,4,1,'test-hash',1,2,3);
    UPDATE atlas_travelers SET apple_token_hash='account-digest';
    INSERT INTO atlas_apple_passes VALUES('orphan-hash',1,2,3,'refunded');
    INSERT INTO atlas_apple_pass_updates VALUES('orphan-hash',5);
    INSERT INTO atlas_events VALUES(1,'synthetic');
    INSERT INTO atlas_faults VALUES(1,'0.9.0','web','plan','Error','','[]',1);
  `);
  const add=db.prepare("INSERT INTO inbox(rowid,id,kind,details,email,route,submitted) VALUES(?,?,'feedback',?,'','','now')");
  for(let i=0;i<1031;i++)add.run(i*2-1,'message-'+i,'private example\n旅程 '+i);
  return {token,session,room,code,db,env:{DB:server.env.DB,ATLAS_IDENTITY_SECRET:secret,ATLAS_EXPORT_KEY:random()}};
}
async function save(source){
  let archive='';
  const report=await exportAtlas({source,identitySecret:secret,pageSize:17,emit:row=>{archive+=row}});
  assert.deepEqual(Object.keys(report),tables);
  assert.equal(report.inbox.count,1031);
  assert.ok(!archive.includes(secret));
  assert.doesNotMatch(archive,/atlas_apple_tokens|sealed-private-grant/);
  assert.ok(!JSON.stringify(report).includes('private example'));
  for(const stats of Object.values(report)){
    assert.ok(stats.count>0);
    assert.match(stats.sha256,/^[a-f0-9]{64}$/);
  }
  return {archive,report};
}

test('Sites maintenance build to D1, all migrations, pages, exact SQLite values and both old credentials',async t=>{
  const {token,session,room,code,db,env}=await fixture(t);
  const cursors=[];
  const send=async(url,options)=>{
    assert.equal(options.redirect,'error');
    const q=JSON.parse(options.body);
    if(q.table==='inbox')cursors.push(q.after);
    const r=await bridge.fetch(new Request(url,options),env);
    assert.equal(r.headers.get('Cache-Control'),'private, no-store');
    return r;
  };
  const source=remoteSource('https://old.example',env.ATLAS_EXPORT_KEY,secret,send);
  const {archive,report}=await save(source);
  assert.equal(cursors.length,61);
  assert.equal(new Set(cursors).size,cursors.length);
  assert.ok(!archive.includes(token)&&!archive.includes(session)&&!archive.includes(env.ATLAS_EXPORT_KEY));
  const target=service(t,'worker',{ATLAS_IDENTITY_SECRET:secret});
  const query=cloudQuery('production',{ATLAS_PRODUCTION_D1_ID:crypto.randomUUID(),CLOUDFLARE_ACCOUNT_ID:random().slice(0,32),
    CLOUDFLARE_API_TOKEN:random()},async(url,options)=>{
    assert.equal(options.redirect,'error');
    const {sql,params}=JSON.parse(options.body);
    assert.ok(!sql.includes('private example')&&params.length<=90);
    const results=await sqliteQuery(target.db)(sql,params);
    return Response.json({success:true,result:[{success:true,results}]});
  });
  assert.deepEqual(await importAtlas({query,identitySecret:secret,lines:linesOf(archive)}),report);
  const copy=await save(sourceFromQuery(d1Query(workerDB(target.db))));
  assert.equal(copy.archive===archive,true);
  for(const name of tables){
    const select='SELECT rowid,* FROM '+name+' ORDER BY rowid';
    const rows=db=>{const q=db.prepare(select);q.setReadBigInts(true);return q.all()};
    assert.deepEqual(rows(db),rows(target.db));
  }
  for(const key of [token,session]){
    const snapshot=await (await target.sync('read',{token:key,backup:true})).json();
    assert.equal(snapshot.room,room);
    assert.equal(snapshot.code,code);
    assert.equal(!!snapshot.temporary,key===session);
  }
  target.env.ATLAS_IDENTITY_SECRET=random();
  assert.equal((await target.sync('create')).status,503);
  assert.equal((await (await target.sync('read',{token:session})).json()).room,room);
  target.env.ATLAS_IDENTITY_SECRET=secret;
  assert.equal((await (await target.status()).json()).signInPaused,undefined);
  t.diagnostic(tables.length+' tables, '+Object.values(report).reduce((n,r)=>n+r.count,0)+' rows, '+cursors.length+' inbox pages');
});

test('a lost write reply resumes only that exact archive and prefix, never another nonempty database',async t=>{
  const {db}=await fixture(t);
  const {archive,report}=await save(sourceFromQuery(sqliteQuery(db)));
  const restore=(query,secretValue=secret,text=archive)=>importAtlas({query,identitySecret:secretValue,lines:linesOf(text)});
  const dest=fresh(t),query=sqliteQuery(dest);
  let batches=0;
  const interrupt=async(sql,params)=>{
    const result=await query(sql,params);
    if(sql.startsWith('INSERT INTO inbox ')&&++batches===3)throw Error('interrupted');
    return result;
  };
  await assert.rejects(restore(interrupt),/interrupted/);
  const count=()=>dest.prepare('SELECT count(*) n FROM inbox').get().n;
  assert.ok(count()>0&&count()<1031);
  db.exec("UPDATE media SET title='different'");
  const other=await save(sourceFromQuery(sqliteQuery(db)));
  await assert.rejects(restore(query,secret,other.archive),/Different interrupted/);
  dest.exec("UPDATE inbox SET route='changed' WHERE rowid=-1");
  await assert.rejects(restore(query),/prefix/);
  dest.exec("UPDATE inbox SET route='' WHERE rowid=-1");
  assert.deepEqual(await restore(query),report);
  assert.equal(count(),1031);
  assert.equal(dest.prepare('SELECT name FROM sqlite_master WHERE name=?').get(marker),undefined);
  await assert.rejects(restore(query),/not empty/);
  const unrelated=fresh(t);
  unrelated.exec("INSERT INTO atlas_play_passes VALUES('keep',1,1,1,'owned')");
  await assert.rejects(restore(sqliteQuery(unrelated)),/not empty/);
  assert.equal(unrelated.prepare('SELECT purchase_id FROM atlas_play_passes').get().purchase_id,'keep');
  assert.equal(unrelated.prepare('SELECT count(*) n FROM inbox').get().n,0);
  const empty=fresh(t);
  await assert.rejects(restore(sqliteQuery(empty),random()),/IDENTITY_SECRET/);
  await assert.rejects(restore(sqliteQuery(empty),secret,archive.replace('private example','altered')),/checksum/);
  await assert.rejects(restore(sqliteQuery(empty),secret,archive.slice(0,-100)),/archive|JSON/);
  assert.equal(empty.prepare('SELECT count(*) n FROM inbox').get().n,0);
});

test('private source refuses owner spoofing, browsers, unknown SQL and secret mismatches',async t=>{
  const {env}=await fixture(t);
  const url='https://old.example/atlas-export',auth={Authorization:'Bearer '+env.ATLAS_EXPORT_KEY};
  for(const headers of [{},{...auth,Origin:'https://old.example'},{Authorization:'Bearer '+random()},
    {'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@example.org'}]){
    const r=await bridge.fetch(new Request(url,{headers,method:'POST',body:'{}'}),env);
    assert.equal(r.status,503);
    assert.equal(await r.text(),'');
  }
  const send=(url,init)=>bridge.fetch(new Request(url,init),env);
  await assert.rejects(remoteSource('https://old.example',env.ATLAS_EXPORT_KEY,random(),send).names(),/does not match/);
  for(const data of [{table:'sqlite_master'},{table:'media; DROP TABLE inbox'},{table:'media',limit:129},{table:'media',after:'1;'}]){
    const r=await send(url,{method:'POST',headers:auth,body:JSON.stringify(data)});
    assert.equal(r.status,400);
    assert.equal(await r.text(),'');
  }
  assert.equal((await readPage(d1Query(env.DB),{table:'inbox',limit:1})).rows.length,1);
  await assert.rejects(archivePath('file.atlas-data'));
  await assert.rejects(archivePath(resolve('tests/../private.atlas-data')),/repository/);
  assert.match(readFileSync('.gitignore','utf8'),/^\*\.atlas-data$/m);
});

const beforeColumn='DROP INDEX atlas_apple_token_owner; DROP INDEX atlas_apple_unindexed; ALTER TABLE atlas_travelers DROP COLUMN apple_token_hash;';
const beforeUpdates='DROP TRIGGER atlas_keep_pass_update; DROP TRIGGER atlas_forget_pass_update; DROP TABLE atlas_apple_pass_updates;';
const beforeRestore=beforeUpdates+beforeColumn+'DROP TRIGGER atlas_keep_apple_pass; DROP TABLE atlas_apple_passes;';
test('0020 archives preserve orphan settlements without inventing an Apple signing time',async t=>{
  const {db}=await fixture(t);
  db.exec(beforeUpdates);
  let archive='';
  const report=await exportAtlas({source:sourceFromQuery(sqliteQuery(db)),identitySecret:secret,emit:s=>{archive+=s}});
  assert.deepEqual(Object.keys(report),tables.slice(0,tables.indexOf('atlas_apple_pass_updates')));
  assert.equal(JSON.parse(archive.split('\n')[0]).format,'china-atlas/0020/1');
  const target=fresh(t);
  assert.deepEqual(await importAtlas({query:sqliteQuery(target),identitySecret:secret,lines:linesOf(archive)}),report);
  assert.deepEqual(target.prepare('SELECT * FROM atlas_apple_passes').get(),db.prepare('SELECT * FROM atlas_apple_passes').get());
  assert.equal(target.prepare('SELECT count(*) n FROM atlas_apple_pass_updates').get().n,0);
  target.exec("DELETE FROM atlas_entitlements WHERE store='apple'");
  assert.deepEqual({...target.prepare('SELECT * FROM atlas_apple_pass_updates').get()},{purchase_id:'a',signed_at:4});
});
test('0019 archives keep bound Apple purchases through migration 0020',async t=>{
  const {db,room}=await fixture(t);
  db.exec(beforeRestore);
  let archive='';
  const report=await exportAtlas({source:sourceFromQuery(sqliteQuery(db)),identitySecret:secret,emit:s=>{archive+=s}});
  assert.equal(JSON.parse(archive.split('\n')[0]).format,'china-atlas/0019/1');
  const target=service(t,'worker',{ATLAS_IDENTITY_SECRET:secret});
  assert.deepEqual(await importAtlas({query:sqliteQuery(target.db),identitySecret:secret,lines:linesOf(archive)}),report);
  assert.equal(target.db.prepare("SELECT home FROM atlas_entitlements WHERE store='apple'").get().home,room);
  target.db.exec("DELETE FROM atlas_entitlements WHERE store='apple'");
  assert.deepEqual({...target.db.prepare('SELECT * FROM atlas_apple_passes').get()},
    {purchase_id:'a',starts_at:1,duration_ms:2,latest_start:3,settlement:'owned'});
});

test('0018 archives restore before the first StoreKit purchase',async t=>{
  const {db,token,room}=await fixture(t);
  db.exec(beforeRestore);
  db.exec("DELETE FROM atlas_entitlements WHERE store='apple'; DROP TABLE atlas_storekit");
  let archive='';
  const report=await exportAtlas({source:sourceFromQuery(sqliteQuery(db)),identitySecret:secret,emit:s=>{archive+=s}});
  assert.equal(Object.keys(report).length,31);
  assert.equal(JSON.parse(archive.split('\n')[0]).format,'china-atlas/0018/1');
  const target=service(t,'worker',{ATLAS_IDENTITY_SECRET:secret});
  assert.deepEqual(await importAtlas({query:sqliteQuery(target.db),identitySecret:secret,lines:linesOf(archive)}),report);
  assert.equal((await (await target.sync('read',{token})).json()).room,room);
  assert.equal(target.db.prepare('SELECT count(*) n FROM atlas_storekit').get().n,0);
});

test('0015-format archives from before 0018 keep both credentials and restore with no Apple grant',async t=>{
  const {db,room,token,session}=await fixture(t);
  db.exec(beforeRestore);
  db.exec('DROP TABLE atlas_storekit; DROP TABLE atlas_apple_sessions; DROP TABLE atlas_apple_events; DROP TABLE atlas_apple_tokens');
  let archive='';
  const report=await exportAtlas({source:sourceFromQuery(sqliteQuery(db)),identitySecret:secret,emit:s=>{archive+=s}});
  assert.equal(Object.keys(report).length,29);
  assert.equal(JSON.parse(archive.split('\n')[0]).format,'china-atlas/0015/1');
  const target=service(t,'worker',{ATLAS_IDENTITY_SECRET:secret});
  assert.deepEqual(await importAtlas({query:sqliteQuery(target.db),identitySecret:secret,lines:linesOf(archive)}),report);
  for(const key of [token,session])
    assert.equal((await (await target.sync('read',{token:key})).json()).room,room);
  for(const name of ['atlas_apple_tokens','atlas_apple_sessions','atlas_apple_events'])
    assert.equal(target.db.prepare('SELECT COUNT(*) n FROM '+name).get().n,0);
  assert.deepEqual(await (await target.sync('delete',{token})).json(),{deleted:true,removeAppleAccess:true});
});

test('0013 archives restore into a migrated empty target without silently enrolling an existing identity',async t=>{
  const {db,token,room}=await fixture(t);
  db.exec(beforeColumn);
  for(const table of tables.slice(tables.indexOf('atlas_identity_guard')))db.exec('DROP TABLE '+table);
  let archive='';
  const report=await exportAtlas({source:sourceFromQuery(sqliteQuery(db)),identitySecret:secret,emit:s=>{archive+=s}});
  assert.equal(Object.keys(report).length,24);
  const target=service(t,'worker',{ATLAS_IDENTITY_SECRET:secret});
  assert.deepEqual(await importAtlas({query:sqliteQuery(target.db),identitySecret:secret,lines:linesOf(archive)}),report);
  assert.equal((await (await target.sync('read',{token})).json()).room,room);
  assert.equal((await target.sync('create')).status,503);
  assert.equal(target.db.prepare('SELECT * FROM atlas_identity_guard').get(),undefined);
});

test('an incorrect source secret cannot sign a fresh export of a guarded database',async t=>{
  const {db,env}=await fixture(t),wrong=random();
  await assert.rejects(exportAtlas({source:sourceFromQuery(sqliteQuery(db)),identitySecret:wrong,emit:()=>{}}),
    /identity secret does not match/);
  const response=await bridge.fetch(new Request('https://old.example/atlas-export',{
    method:'POST',headers:{Authorization:'Bearer '+env.ATLAS_EXPORT_KEY},body:JSON.stringify({nonce:random()})
  }),{...env,ATLAS_IDENTITY_SECRET:wrong});
  assert.equal(response.status,409);
  assert.equal(await response.text(),'');
});

test('the 0014 archive retains its enrolled guard when restoring into 0015',async t=>{
  const {db,room,token}=await fixture(t);
  db.exec(beforeColumn);
  for(const name of tables.slice(tables.indexOf('atlas_identity_guard')+1))db.exec('DROP TABLE '+name);
  let archive='';
  const report=await exportAtlas({source:sourceFromQuery(sqliteQuery(db)),identitySecret:secret,emit:line=>{archive+=line}});
  assert.equal(Object.keys(report).length,25);
  const target=service(t,'worker',{ATLAS_IDENTITY_SECRET:secret});
  assert.deepEqual(await importAtlas({query:sqliteQuery(target.db),identitySecret:secret,lines:linesOf(archive)}),report);
  assert.equal((await (await target.sync('read',{token})).json()).room,room);
  target.env.ATLAS_IDENTITY_SECRET=random();
  assert.equal((await target.sync('create')).status,503);
});
