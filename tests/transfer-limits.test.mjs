import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import fs,{open,realpath,lstat,unlink} from 'node:fs/promises';
import {syncBuiltinESMExports} from 'node:module';
import {resolve} from 'node:path';
import {workerDB} from './service-fixture.mjs';
import bridge from '../server/export-source.mjs';
import {checkStatement,pageBytes,RowSizeError} from '../server/transfer-limits.mjs';
import {exportAtlas,importAtlas,remoteSource,schemaDatabase,sourceFromQuery,sqliteQuery} from '../deploy/atlas-data.mjs';
import {cloudQuery,exportFile,transfer} from '../deploy/transfer-data.mjs';
import {TransferUnavailable} from '../deploy/transfer-request.mjs';

const random=()=>randomBytes(32).toString('hex');
const identitySecret=random(),env={ATLAS_PRODUCTION_D1_ID:randomUUID(),CLOUDFLARE_ACCOUNT_ID:random().slice(0,32),
  CLOUDFLARE_API_TOKEN:random(),ATLAS_IDENTITY_SECRET:identitySecret,ATLAS_EXPORT_KEY:random()};
const fresh=t=>{const db=schemaDatabase();t.after(()=>db.close());return db};
const restore=(query,text)=>importAtlas({query,identitySecret,lines:async function*(){yield* text.trimEnd().split('\n')}});
async function save(source){
  let text='';
  const report=await exportAtlas({source,identitySecret,emit:line=>{text+=line}});
  return {text,report};
}
function response(results){
  return Response.json({success:true,result:[{success:true,results}]});
}

test('owner can verify a recovered identity value without sending it or asking for rows',async t=>{
  const db=fresh(t),requests=[];
  const send=(url,init)=>{
    requests.push(JSON.parse(init.body));
    assert.ok(!init.body.includes(identitySecret));
    assert.ok(!JSON.stringify(init.headers).includes(identitySecret));
    return bridge.fetch(new Request(url,init),{...env,DB:workerDB(db)});
  };
  assert.deepEqual(await transfer(['verify','sites'],env,send),{});
  await assert.rejects(transfer(['verify','sites'],{...env,ATLAS_IDENTITY_SECRET:random()},send),/does not match/);
  assert.equal(requests.length,2);
  for(const body of requests)assert.deepEqual(Object.keys(body),['nonce']);
  assert.notEqual(requests[0].nonce,requests[1].nonce);
});

test('both transfer directions stay within D1 byte and binding limits, including large UTF-8 values and escaped JSON',async t=>{
  const from=fresh(t),to=fresh(t);
  const add=from.prepare('INSERT INTO atlas_weather(city,payload) VALUES(?,?)');
  const values=['start','雪'.repeat(110000),'水'.repeat(110000),'\ufeff'+ '山'.repeat(650000),null,
    'x'.repeat(1_999_904),'a\n'+'海'.repeat(510000),
    '\u0001'.repeat(105000),'end'];
  values.forEach((value,i)=>add.run('city'+i,value));
  const fill=from.prepare('INSERT INTO inbox VALUES(?,?,?,?,?,?)');
  for(let i=0;i<257;i++)fill.run('id'+i,'kind','detail','','','now');
  const stats={maxSQL:0,maxParams:0,maxString:0,alone:0,cursors:0};
  function rest(db){
    return cloudQuery('production',env,async(_,init)=>{
      const {sql,params}=JSON.parse(init.body);
      assert.ok(init.signal instanceof AbortSignal);
      assert.doesNotMatch(sql,/\b(?:TEMP(?:ORARY)?|BEGIN|COMMIT|SAVEPOINT|unhex)\b/i);
      assert.ok(params.every(p=>typeof p==='string'));
      stats.maxSQL=Math.max(stats.maxSQL,Buffer.byteLength(sql));
      stats.maxParams=Math.max(stats.maxParams,params.length);
      stats.maxString=Math.max(stats.maxString,...params.map(p=>Buffer.byteLength(p)));
      if(sql.endsWith('LIMIT ?')){
        assert.ok(/^[0-9]+$/.test(params.at(-1)));
        if(params.length===2)stats.cursors++;
      }
      const rows=sqliteQuery(db)(sql,params);
      if(Buffer.byteLength(init.body)>pageBytes){
        assert.match(sql,/^INSERT INTO atlas_weather /);
        assert.equal(db.prepare('SELECT changes() n').get().n,1);
        stats.alone++;
      }
      for(const row of rows)for(const cell of Object.values(row))
        if(typeof cell==='string')assert.ok(Buffer.byteLength(cell)<=2_000_000);
      const result=response(rows);
      assert.ok((await result.clone().arrayBuffer()).byteLength<=50_000_000);
      return result;
    },()=>assert.fail('unexpected retry'));
  }
  const {text,report}=await save(sourceFromQuery(rest(from)));
  assert.equal(report.atlas_weather.count,values.length);
  assert.deepEqual(await restore(rest(to),text),report);
  assert.equal((await save(sourceFromQuery(rest(to)))).text===text,true);
  assert.equal(stats.alone,4);
  assert.ok(stats.maxParams<=90&&stats.maxParams>=80&&stats.maxSQL<=100_000&&stats.maxString<=2_000_000);
  assert.ok(stats.cursors>0);
  t.diagnostic(JSON.stringify(stats));
  for(const params of [[null],[2],[true],Array(101).fill('x'),['水'.repeat(666667)]])
    assert.throws(()=>checkStatement('SELECT ?',params),/D1/);
  assert.throws(()=>checkStatement('雪'.repeat(33334),[]),/statement/);
  checkStatement('x'.repeat(100000),Array(100).fill('1'));
});

test('oversize text, BLOBs and combined rows fail before value reads or import writes, with safe diagnostics',async t=>{
  const db=fresh(t),query=sqliteQuery(db);
  const add=db.prepare('INSERT INTO atlas_weather(city,payload,modified) VALUES(?,?,?)');
  add.run('test','sentinel',null);
  const {text}=await save(sourceFromQuery(query));
  const oversized='sensitive'+'旅'.repeat(666667);
  const safe=error=>error instanceof RowSizeError&&error.bytes>2_000_000&&
    /^D1 row limit exceeded in atlas_weather: \d+ bytes \(limit 2000000\)\.$/.test(error.message);
  let calls=0;
  await assert.rejects(restore(()=>{calls++},text.replace('tsentinel','t'+oversized)),safe);
  assert.equal(calls,0);
  for(const [value,extra] of [[oversized,null],[Buffer.alloc(2_000_001),null],['x'.repeat(999999),'y'.repeat(1000001)]]){
    db.exec('DELETE FROM atlas_weather');
    add.run('test',value,extra);
    let fetched=false;
    await assert.rejects(save(sourceFromQuery((sql,p)=>{
      if(sql.includes('FROM atlas_weather')&&!sql.includes('length('))fetched=true;
      return query(sql,p);
    })),safe);
    assert.equal(fetched,false);
    const remote=remoteSource('https://old.example',env.ATLAS_EXPORT_KEY,identitySecret,
      (url,init)=>bridge.fetch(new Request(url,init),{...env,DB:workerDB(db)}));
    await assert.rejects(save(remote),safe);
  }
});

test('BLOBs and non-text bytes in any archive stop before the first destination query',async t=>{
  const db=fresh(t);
  db.exec("INSERT INTO inbox VALUES('first','kind','detail','','','now')");
  const add=db.prepare("INSERT INTO atlas_weather(city,payload) VALUES('private',?)");
  for(const value of [Buffer.from([0,0,254,255]),Buffer.alloc(0),Buffer.alloc(1_999_900,135),
    'a\0b','a\0'+'海'.repeat(510000)]){
    db.exec('DELETE FROM atlas_weather');
    add.run(value);
    const {text}=await save(sourceFromQuery(sqliteQuery(db)));
    let calls=0;
    await assert.rejects(restore(()=>{calls++},text),{
      message:'Unsupported binary or non-text value in atlas_weather.payload. No data written.'
    });
    assert.equal(calls,0);
  }
  db.exec(`DELETE FROM atlas_weather;
    INSERT INTO atlas_play_passes VALUES(CAST(X'FEFF' AS TEXT),1,2,3,'owned')`);
  const {text}=await save(sourceFromQuery(sqliteQuery(db)));
  let calls=0;
  await assert.rejects(restore(()=>{calls++},text),{
    message:'Unsupported binary or non-text value in atlas_play_passes.purchase_id. No data written.'
  });
  assert.equal(calls,0);
});

test('429, 5xx, lost responses and broken JSON back off on both hosts without replaying a committed write',async t=>{
  const from=fresh(t),dest=fresh(t),delays=[];
  from.exec("INSERT INTO atlas_weather(city,payload) VALUES ('a','private'),('b',NULL)");
  const send=async(url,init)=>{
    switch(delays.length){
      case 0:return new Response(null,{status:429});
      case 1:return new Response(null,{status:502});
      case 2:throw Error('lost private response');
      default:return bridge.fetch(new Request(url,init),{...env,DB:workerDB(from)});
    }
  };
  const {text,report}=await save(remoteSource('https://old.example',env.ATLAS_EXPORT_KEY,identitySecret,send,n=>delays.push(n)));
  assert.deepEqual(delays,[250,500,1000]);
  const retries=[],lost=new Set();
  const query=cloudQuery('production',env,async(_,init)=>{
    const {sql,params}=JSON.parse(init.body);
    const result=sqliteQuery(dest)(sql,params);
    if(/^(CREATE|INSERT|DROP)/.test(sql)&&!lost.has(sql)){
      lost.add(sql);
      if(sql.startsWith('CREATE'))return new Response('{');
      if(sql.startsWith('DROP'))return new Response(null,{status:503});
      throw Error('reply dropped after commit');
    }
    return response(result);
  },n=>retries.push(n));
  assert.deepEqual(await restore(query,text),report);
  assert.deepEqual(retries,[250,250,250,250]);
  assert.equal(dest.prepare('SELECT count(*) n FROM atlas_weather').get().n,2);
  const refused=cloudQuery('production',env,async()=>new Response('private',{status:403}),()=>assert.fail('retried 403'));
  await assert.rejects(refused('SELECT 1'),/^Error: Transfer request refused\.$/);
});

test('a failed source binding backs off without returning database diagnostics',async t=>{
  const db=fresh(t),waits=[];
  let reads=0;
  const DB={prepare(sql){
    if(!reads++)throw Error('private database diagnostic');
    return workerDB(db).prepare(sql);
  }};
  const source=remoteSource('https://old.example',env.ATLAS_EXPORT_KEY,identitySecret,
    (url,init)=>bridge.fetch(new Request(url,init),{...env,DB}),n=>waits.push(n));
  assert.ok((await source.names()).includes('atlas_weather'));
  assert.deepEqual(waits,[250]);
});

test('an exhausted export may restart at the same name without replacing an existing archive',async t=>{
  // No file is opened or created. Mock all path and file operations before
  // using the owner-only file adapter with a synthetic external pathname.
  const db=fresh(t),name=resolve('..','synthetic.atlas-data');
  const file={dev:7n,ino:11n,isFile:()=>true};
  let content=null,removed=0;
  t.after(()=>{t.mock.restoreAll();syncBuiltinESMExports()});
  t.mock.method(fs,'realpath',async path=>path);
  t.mock.method(fs,'lstat',async path=>{assert.equal(path,name);return file});
  t.mock.method(fs,'unlink',async path=>{assert.equal(path,name);removed++;content=null});
  t.mock.method(fs,'open',async(path,mode,permissions)=>{
    assert.equal(path,name);
    assert.equal(mode,'wx');
    assert.equal(permissions,0o600);
    if(content!==null)throw Error('already exists');
    content='';
    return {stat:async()=>file,writeFile:async text=>{content+=text},close:async()=>{},sync:async()=>{}};
  });
  syncBuiltinESMExports();
  for(const method of [open,realpath,lstat,unlink])assert.ok(method.mock);
  let down=true;
  const delays=[];
  const source=sourceFromQuery(cloudQuery('production',env,async(_,init)=>{
    const {sql,params}=JSON.parse(init.body);
    if(down&&sql.includes('FROM inbox'))return new Response(null,{status:429});
    return response(sqliteQuery(db)(sql,params));
  },n=>delays.push(n)));
  const run=()=>exportFile(name,source,identitySecret);
  await assert.rejects(run(),TransferUnavailable);
  assert.deepEqual(delays,[250,500,1000]);
  assert.equal(removed,1);
  assert.equal(content,null);
  down=false;
  const report=await run();
  assert.equal(report.inbox.count,0);
  const completed=content;
  await assert.rejects(run(),/already exists/);
  assert.ok(content===completed&&removed===1);
});

test('lost replies to final cleanup are checked against the verified database',async t=>{
  const db=fresh(t),to=fresh(t);
  db.exec("INSERT INTO atlas_weather(city,payload) VALUES('a','test')");
  const {text,report}=await save(sourceFromQuery(sqliteQuery(db)));
  const delays=[];
  const query=cloudQuery('production',env,async(_,init)=>{
    const {sql,params}=JSON.parse(init.body);
    const rows=sqliteQuery(to)(sql,params);
    if(sql.startsWith('DROP'))throw Error('lost response');
    return response(rows);
  },n=>delays.push(n));
  assert.deepEqual(await restore(query,text),report);
  assert.deepEqual(delays,[250,500,1000]);
  await assert.rejects(restore(query,text),/not empty/);
});

test('four failed replies stop the import, then the identical command resumes from its verified prefix',async t=>{
  const from=fresh(t),to=fresh(t),delays=[];
  const add=from.prepare('INSERT INTO inbox VALUES(?,?,?,?,?,?)');
  for(let i=0;i<46;i++)add.run('id'+i,'test','private','','','now');
  const {text,report}=await save(sourceFromQuery(sqliteQuery(from)));
  let unavailable=true,attempts=0;
  const query=cloudQuery('production',env,async(_,init)=>{
    const {sql,params}=JSON.parse(init.body);
    const rows=sqliteQuery(to)(sql,params);
    if(unavailable&&sql.startsWith('INSERT INTO inbox ')){
      attempts++;
      throw Error('lost private response');
    }
    return response(rows);
  },n=>delays.push(n));
  await assert.rejects(restore(query,text),TransferUnavailable);
  assert.deepEqual(delays,[250,500,1000]);
  assert.equal(attempts,4);
  const count=()=>to.prepare('SELECT count(*) n FROM inbox').get().n;
  assert.ok(count()>0&&count()<46);
  unavailable=false;
  assert.deepEqual(await restore(query,text),report);
  assert.equal(count(),46);
});
