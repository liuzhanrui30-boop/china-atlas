import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac,randomBytes,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readdirSync} from 'node:fs';
import {Readable} from 'node:stream';
import fs from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {resolve} from 'node:path';
import {sync,feedback} from './origin-source-a779e3b.mjs';
import {migrate,migrations,service,workerDB} from './service-fixture.mjs';
import bridge,{tables,marker} from '../server/export-source.mjs';
import {exportAtlas,importAtlas,remoteSource,sqliteQuery,schemaDatabase} from '../deploy/atlas-data.mjs';
import {transfer} from '../deploy/transfer-data.mjs';
import {tripCode} from '../src/transfer.ts';
import {defaultPreferences,buildTrip} from '../src/planner.ts';

const random=()=>randomBytes(32).toString('hex');
const origin='https://old.example';
const legacy=['inbox','media','translation_limit','atlas_travelers','atlas_limits','atlas_feedback',
  'atlas_weather','atlas_guides','atlas_rates','atlas_forecast_limit'];
const linesOf=text=>async function*(){yield* text.trimEnd().split('\n')};
const zeroes=[0,0,0,null];
async function generated(t,large=false){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const scripts=readdirSync(migrations).filter(f=>/^000[0-7]_.*\.sql$/.test(f)).sort();
  assert.equal(scripts.length,8);
  migrate(db,scripts);
  const DB=workerDB(db),act=data=>sync(DB,data,'sample');
  const owner=await act({action:'create'}),member=await act({action:'create'});
  const code=tripCode(buildTrip(defaultPreferences()));
  await act({action:'push',token:owner.token,revision:0,room:owner.room,code});
  const {invite}=await act({action:'invite',token:owner.token});
  await act({action:'join',token:member.token,invite});
  const read={action:'read',token:member.token},snapshot=await act(read);
  assert.equal(snapshot.members,2);assert.equal(snapshot.revision,1);assert.ok(snapshot.code);
  const {receipt}=await feedback(DB,{action:'create',category:'help',message:'Where is the stop?',consent:true},'sample');
  // The media INSERT is from a779e3b:sites/china-atlas-cloud/worker.mjs.
  db.prepare('INSERT INTO media(id,city,author,title,kind,mime,created) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(randomUUID(),'北京','sample','','photo','image/jpeg',new Date().toISOString());
  db.exec(`
    INSERT INTO inbox VALUES ('sample','feedback','example','','','now');
    INSERT INTO translation_limit VALUES ('period',1);
    INSERT INTO atlas_weather(city,payload) VALUES('empty',''),('absent',NULL);
    INSERT INTO atlas_guides VALUES(1,'1','{}');
    INSERT INTO atlas_rates VALUES('rate','{}',1,9007199254740993);
    INSERT INTO atlas_forecast_limit VALUES('met',1,2);
  `);
  if(large)db.prepare('INSERT INTO atlas_weather(city,payload) VALUES(?,?)').run('large','雪'.repeat(450000));
  const exportKey=random(),env={DB,ATLAS_EXPORT_KEY:exportKey};
  // Even a single write or attempted upgrade of the old service must fail.
  db.exec('PRAGMA query_only=ON');
  const before=db.prepare('SELECT total_changes() n').get().n;
  const send=(url,init)=>bridge.fetch(new Request(url,init),env);
  const source=remoteSource(origin,exportKey,undefined,send);
  return {db,owner,read,snapshot,receipt,source,send,exportKey,env,before};
}
async function save(fixture){
  let text='';
  const report=await exportAtlas({...fixture,emit:line=>{text+=line},pageSize:1});
  assert.deepEqual(Object.keys(report),legacy);
  assert.ok(Object.values(report).every(row=>row.count>0));
  assert.deepEqual(JSON.parse(text.split('\n')[0]),{format:'china-atlas/0007/1'});
  assert.ok(!text.includes(fixture.exportKey)&&!text.includes(fixture.owner.token)&&!text.includes(fixture.receipt));
  const pivot=text.lastIndexOf('{"seal":');
  assert.equal(JSON.parse(text.slice(pivot)).seal,createHmac('sha256',fixture.exportKey)
    .update('atlas-export-seal-0007-v1\n').update(text.slice(0,pivot)).digest('hex'));
  return {text,report};
}
for(const kind of ['local','worker']){
  test(kind+' moves a779e3b read-only, resumes, opens old team requests and links email without changing accounts',async t=>{
    const old=await generated(t,true),{text,report}=await save(old);
    const {db,owner,read,snapshot,receipt,exportKey}=old;
    assert.equal(db.prepare('SELECT total_changes() n').get().n,old.before);
    const mail=[],secret=random();
    const api=service(t,kind,{ATLAS_IDENTITY_SECRET:secret,ATLAS_EMAIL_SIGN_IN:'1',
      ATLAS_MAILER:{send:async message=>mail.push(message)}},target=>{if(kind==='local')migrate(target)});
    const query=sqliteQuery(api.db);
    const restore=(execute,key=exportKey)=>importAtlas({query:execute,exportKey:key,lines:linesOf(text)});
    let calls=0;
    await assert.rejects(restore(()=>{calls++},random()),/ATLAS_EXPORT_KEY mismatch/);
    assert.equal(calls,0);
    await assert.rejects(restore((sql,params)=>{
      const result=query(sql,params);
      if(sql.startsWith('INSERT INTO atlas_travelers '))throw Error('lost write reply');
      return result;
    }),/lost write reply/);
    assert.equal(query('SELECT count(*) n FROM atlas_travelers')[0].n,2);
    assert.equal(query('SELECT count(*) n FROM '+marker)[0].n,1);
    api.db.exec('UPDATE atlas_travelers SET free_used=1');
    await assert.rejects(restore(query),/defaults/);
    api.db.exec('UPDATE atlas_travelers SET free_used=0');
    assert.deepEqual(await restore(query),report);
    for(const table of legacy){
      const names=db.prepare('PRAGMA table_info('+table+')').all().map(c=>c.name);
      const sql='SELECT rowid,'+names.join(',')+' FROM '+table+' ORDER BY rowid';
      const rows=conn=>{const q=conn.prepare(sql);q.setReadBigInts(true);return q.all()};
      assert.deepEqual(rows(api.db),rows(db),table);
    }
    for(const table of tables.filter(name=>!legacy.includes(name)))
      assert.equal(query('SELECT count(*) n FROM '+table)[0].n,0,table);
    for(const row of query('SELECT free_used,question_day,answered_today,store_ref FROM atlas_travelers'))
      assert.deepEqual(Object.values(row),zeroes);
    await assert.rejects(restore(query),/not empty/);
    const request=async data=>{
      const response=await api.send('/api/sync',data);
      assert.equal(response.status,200);
      return response.json();
    };
    assert.deepEqual(await request(read),snapshot);
    assert.deepEqual(await request({action:'read',token:owner.token}),{...snapshot,owner:true});
    assert.equal((await (await api.send('/api/support',{action:'read',receipt})).json()).message,'Where is the stop?');
    const oldDigest=createHash('sha256').update(owner.token).digest('hex');
    assert.equal(query('SELECT digest FROM atlas_travelers WHERE home=?',[owner.room])[0].digest,oldDigest);
    const info=await (await api.status()).json();
    assert.equal(info.signInPaused,undefined);assert.equal(info.signIn.email,true);
    const guard=query('SELECT verifier FROM atlas_identity_guard');
    assert.equal(guard.length,1);
    assert.equal(guard[0].verifier,createHmac('sha256',secret).update(JSON.stringify(['atlas-identity-guard-v1'])).digest('hex'));
    const prove=async token=>{
      const fields={provider:'email',email:'sample@example.org',device:randomUUID(),token};
      const {nonce}=await request({action:'challenge',...fields});
      return {...fields,nonce,code:mail.at(-1).code};
    };
    await request({action:'link',...await prove(owner.token)});
    const session=await request({action:'signIn',...await prove()});
    const reopened=await request({action:'read',token:session.token});
    assert.deepEqual(reopened,{...snapshot,owner:true,temporary:true});
    assert.deepEqual(await request(read),snapshot);
    assert.equal(query('SELECT count(*) n FROM atlas_travelers')[0].n,2);
    assert.equal(query('SELECT home FROM atlas_identities')[0].home,owner.room);
    assert.equal(db.prepare('SELECT total_changes() n').get().n,old.before);
    t.diagnostic('0007 · 10 source tables, 22 empty exportable additions, 2 original accounts, 1 linked email');
  });
}

test('0007 uses only the export credential for proof and authentication, with no downgrade for accounts',async t=>{
  const old=await generated(t),{exportKey,send,env}=old;
  await assert.rejects(remoteSource(origin,random(),undefined,send,()=>{}).names(),/unavailable/i);
  const nonce=random(),response=await send(origin+'/atlas-export',{method:'POST',
    headers:{Authorization:'Bearer '+exportKey},body:JSON.stringify({nonce})});
  const {proof}=await response.json();
  assert.equal(proof,createHmac('sha256',exportKey)
    .update(JSON.stringify(['atlas-export-proof-v1','china-atlas/0007/1',nonce])).digest('hex'));
  await assert.rejects(remoteSource(origin,exportKey,undefined,async()=>Response.json({
    names:legacy,format:'china-atlas/0007/1',proof})).names(),/proof/);
  await assert.rejects(transfer(['verify','sites'],env,send),/no identity secret/);
  for(const key of [undefined,'','0'.repeat(64),random().toUpperCase()]){
    await assert.rejects(exportAtlas({source:old.source,exportKey:key,identitySecret:random(),emit:()=>{}}),/ATLAS_EXPORT_KEY/);
  }
  const {text}=await save(old);
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  await assert.rejects(importAtlas({query:sqliteQuery(db),identitySecret:exportKey,lines:linesOf(text)}),/ATLAS_EXPORT_KEY/);
  assert.equal(db.prepare('SELECT 1 FROM sqlite_master').get(),undefined);
  await importAtlas({query:sqliteQuery(db),exportKey,lines:linesOf(text)});
  assert.equal(db.prepare("SELECT count(*) n FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").get().n,36);
  assert.equal(db.prepare('SELECT count(*) n FROM atlas_apple_passes').get().n,0);
  assert.equal(db.prepare('SELECT count(*) n FROM atlas_apple_pass_updates').get().n,0);
  assert.equal(db.prepare('SELECT count(*) n FROM atlas_travelers WHERE apple_token_hash IS NOT NULL').get().n,0);
  assert.equal(db.prepare('SELECT count(*) n FROM atlas_apple_tokens').get().n,0);
  assert.equal(db.prepare('SELECT accounts FROM atlas_overview WHERE id=1').get().accounts,
    db.prepare('SELECT COUNT(*) n FROM atlas_travelers').get().n);
  const blank=schemaDatabase(),query=sqliteQuery(blank);
  t.after(()=>blank.close());
  await assert.rejects(importAtlas({query:(sql,params)=>{
    const result=query(sql,params);
    if(sql==='PRAGMA table_info(atlas_travelers)')result.find(c=>c.name==='free_used').dflt_value='1';
    return result;
  },exportKey,lines:linesOf(text)}),/defaults/);
  assert.equal(query('SELECT total_changes() n')[0].n,0);
  assert.equal(query('SELECT name FROM sqlite_master WHERE name=?',[marker]).length,0);
  const modern={DB:workerDB(db),ATLAS_EXPORT_KEY:exportKey};
  for(const data of [{nonce},{table:'atlas_travelers'}]){
    const r=await bridge.fetch(new Request(origin+'/atlas-export',{method:'POST',
      headers:{Authorization:'Bearer '+exportKey},body:JSON.stringify(data)}),modern);
    assert.equal(r.status,503);
  }
});

test('0007 CLI exports and imports with one disposable key, rejects unexpected new-table writes',async t=>{
  const old=await generated(t),target=schemaDatabase(),query=sqliteQuery(target);
  t.after(()=>target.close());
  const name=resolve('..','synthetic.atlas-data');
  let text='';
  t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports()});
  t.mock.method(fs,'realpath',async path=>path);
  t.mock.method(fs,'open',async(path,mode,permission)=>{
    assert.equal(path,name);
    if(mode==='wx'){
      assert.equal(permission,0o600);
      return {writeFile:async s=>{text+=s},sync:async()=>{},close:async()=>{}};
    }
    assert.equal(mode,'r');
    return {createReadStream:()=>Readable.from([text]),close:async()=>{}};
  });
  syncBuiltinESMExports();
  const env={ATLAS_EXPORT_KEY:old.exportKey,ATLAS_PRODUCTION_D1_ID:randomUUID(),
    CLOUDFLARE_ACCOUNT_ID:random().slice(0,32),CLOUDFLARE_API_TOKEN:random()};
  const report=await transfer(['export','sites',name],env,old.send);
  assert.deepEqual(Object.keys(report),legacy);
  const send=async(_,init)=>{
    const {sql,params}=JSON.parse(init.body);
    assert.ok(params.every(p=>typeof p==='string'));
    return Response.json({success:true,result:[{success:true,results:query(sql,params)}]});
  };
  target.exec('CREATE TRIGGER unexpected AFTER INSERT ON inbox BEGIN INSERT INTO atlas_daily(day) VALUES(1); END');
  await assert.rejects(transfer(['import','production',name],env,send),/new migration table/);
  assert.equal(query('SELECT count(*) n FROM '+marker)[0].n,1);
  target.exec('DROP TRIGGER unexpected; DELETE FROM atlas_daily');
  assert.deepEqual(await transfer(['import','production',name],env,send),report);
});
