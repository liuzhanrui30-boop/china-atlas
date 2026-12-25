import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {options,stagingOrigin,loadService,simulate} from './load.mjs';
import {schedule} from './load-traffic.mjs';
import {seed,references} from './load-database.mjs';
import {visit,day,publicHeaders} from './load-model.mjs';
import {monitor} from './load-metrics.mjs';
import {races} from './load-checks.mjs';
import {assertPlan} from './query-plans.mjs';
import {testBundle} from './load-staging.mjs';
import {service,migrate,workerDB} from './service-fixture.mjs';
import {secondary} from './provider-fixture.mjs';
import {agency,settings as agencySettings} from './agency-fixture.mjs';
import {publicAnswer,publicKey} from '../server/public-cache.mjs';
import {legacyService} from '../server/legacy-service.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {sweepBackup,occasionalSweep} from '../server/backup.mjs';
import {hostingFor} from '../src/hosting.js';

test('load modes never accept an arbitrary host, production, Sites or a redirect-shaped URL',()=>{
  const live=hostingFor('production'),stage={...hostingFor('staging'),cloud:'https://stage.example.org'};
  assert.equal(stagingOrigin(stage),'https://stage.example.org');
  for(const url of [live.cloud,live.web,stage.oldCloud,stage.oldWeb,'http://stage.example.org','https://stage.example.org/','https://a:b@stage.example.org']){
    assert.throws(()=>options(['--staging',url]));
    assert.throws(()=>stagingOrigin({...stage,cloud:url}));
  }
  assert.throws(()=>stagingOrigin(stage,{...live,cloud:stage.cloud}));
  assert.throws(()=>options(['--loopback','--staging']));
  assert.equal(options([]).seconds,600);
  assert.deepEqual(options([]).backends,['worker','local']);
  assert.deepEqual(options(['--short','--worker']).backends,['worker']);
  assert.deepEqual(options(['--short','--loopback','--node']).backends,['local']);
  for(const args of [['--worker'],['--node','--short','--worker'],['--short','--node','--staging']])
    assert.throws(()=>options(args));
  assert.equal(options(['--in-process','--short']).seconds,60);
  const full=[...schedule(600)],short=[...schedule(60)];
  assert.equal(full.length,32000);assert.equal(short.length,3200);
  assert.equal(full.filter(x=>x.burst).length,2000);
  assert.equal(short.filter(x=>x.at===30000&&x.burst).length,200);
});

test('query plans reject full scans, aliased scans and scans of covering indexes',t=>{
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());migrate(db);
  const check=sql=>assertPlan(db.prepare.bind(db),sql);
  for(const sql of ['SELECT COUNT(*) FROM atlas_travelers','SELECT x.payload FROM atlas_backup_items x WHERE payload=?',
    'SELECT home FROM atlas_travelers ORDER BY home','DELETE FROM atlas_limits WHERE used=0'])
    assert.throws(()=>check(sql),/Unbounded/);
  check('SELECT * FROM atlas_travelers WHERE home=?');
  check('SELECT * FROM atlas_limits WHERE period<? LIMIT 100');
  check('SELECT * FROM media ORDER BY created DESC LIMIT 1000');
  db.exec('DROP INDEX atlas_media_recent');
  assert.throws(()=>check('SELECT * FROM media ORDER BY created DESC LIMIT 1000'),/Unbounded/);
});

test('the legacy relay preserves the cache bypass after filtering unknown private headers',async t=>{
  const target=service(t,'worker',agencySettings);
  const relay=legacyService({cloud:'https://current.example.org'},async(url,init)=>{
    assert.equal(init.headers.has('x-atlas-unknown'),false);
    assert.equal(init.headers.has('cookie'),false);
    return target.send(new URL(url).pathname,undefined,{headers:Object.fromEntries(init.headers)});
  });
  const get=(path,headers)=>relay.fetch(new Request('https://old.example.org/api/'+path,{headers}));
  assert.match((await get('guide')).headers.get('cache-control'),/^public,/);
  for(const headers of [{'x-atlas-unknown':'private'},{cookie:'private'}]){
    const res=await get('guide',headers);
    assert.equal(res.status,200);
    assert.equal(res.headers.get('cache-control'),'private, no-store');
  }
  const result=await get('support/agency');
  assert.deepEqual(await result.json(),{agency});
  assert.equal(result.headers.get('cache-control'),'private, no-store');
});

test('public cache rejects private requests, private responses, error replies and untrusted cache hits',async()=>{
  const base='https://stage.example.org/api/',request=new Request(base+'guide');
  const store=new Map(),cache={match:async key=>store.get(key)?.clone(),put:async(key,response)=>store.set(key,response)};
  const env={DB:{},referenceCache:cache};
  const response=(body,headers,status=200)=>Response.json(body,{headers:{'Cache-Control':'public, max-age=5',...headers},status});
  for(const path of ['sync','guide?key=test','weather?city=beijing&account=2','rates?amount=10','weather?city=unknown'])
    assert.equal(publicKey(new Request(base+path)),undefined);
  for(const key of ['Cookie','Authorization','X-Atlas-Device','X-Atlas-Admin','X-API-Key','OAI-Authenticated-User-Email','Account']){
    const privateRequest=new Request(base+'guide',{headers:{[key]:'private'}});
    assert.equal(publicKey(privateRequest),undefined);
    const res=await publicAnswer(privateRequest,env,{},async()=>response({secret:true}));
    assert.match(res.headers.get('cache-control'),/no-store/);
  }
  for(const headers of [{'Set-Cookie':'session=private'},{'Cache-Control':'private, no-store'},{Vary:'Authorization'}])
    await publicAnswer(request,env,{},async()=>response({private:true},headers));
  await publicAnswer(request,env,{},async()=>response({},undefined,503));
  const rejected=await publicAnswer(request,env,{},async()=>response({schema:1,version:'1',places:{x:{token:'private'}}}));
  assert.match(rejected.headers.get('cache-control'),/no-store/);
  await publicAnswer(request,env,{},async()=>response({schema:1,version:'1',places:{}},{'X-API-Key':'private'}));
  assert.equal(store.size,0);
  store.set(publicKey(request),response({private:true},{'Set-Cookie':'private','X-Atlas-Fresh':String(Date.now()+5000)}));
  const value=await publicAnswer(request,env,{},async()=>response({public:true}));
  assert.deepEqual(await value.json(),{public:true});
});

for(const kind of ['local','worker']){
  test(kind+' two countries share only guide, rates and weather, never providers or agency settings',async t=>{
    const entries=new Map(),lookups=[],writes=[];
    const referenceCache={
      match:async key=>{lookups.push(key);return entries.get(key)?.clone()},
      put:async(key,res)=>{writes.push(key);entries.set(key,res)}
    };
    const api=service(t,kind,{...agencySettings,...secondary,DEEPSEEK_API_KEY:'recorded-default',
      ATLAS_AI_SECOND_COUNTRIES:'CA',ATLAS_TRUST_PROXY_COUNTRY:'1',referenceCache});
    if(kind==='local')localDatabase(api.db);
    for(const sql of references())api.db.exec(sql);
    const get=(path,edge,extra={})=>api.send(path,undefined,{headers:{
      'cf-ipcountry':edge,'x-forwarded-proto':'https',...extra}});
    const personal=async(path,edge,extra)=>{
      const response=await get(path,edge,extra);
      assert.equal(response.status,200);
      assert.equal(response.headers.get('cache-control'),'private, no-store');
      return response.json();
    };
    for(const path of ['/api/guide','/api/rates','/api/weather?city=beijing']){
      const a=await get(path,'GB'),b=await get(path,'CA');
      assert.match(a.headers.get('cache-control'),/^public,/);
      assert.match(b.headers.get('cache-control'),/^public,/);
      const original=await a.json();
      assert.deepEqual(await b.json(),original);
      for(const name of ['x-atlas-providers','x-atlas-play-country','x-atlas-unknown']){
        assert.deepEqual(await personal(path,'CA',{[name]:'private'}),original);
      }
    }
    assert.equal(entries.size,3);
    assert.equal(lookups.length,6);
    assert.equal(writes.length,3);
    for(const country of ['GB','CA','GB']){
      const canadian=country==='CA';
      api.env.ATLAS_AGENCY_ENABLED=canadian?'0':'1';
      for(const accept of ['application/vnd.atlas.providers+json','application/vnd.atlas.status+json']){
        const {providers}=await personal('/api/plan/status',country,{accept});
        assert.deepEqual(providers.helper.map(p=>p.name),[canadian?secondary.ATLAS_SECOND_NAME:'DeepSeek']);
        assert.deepEqual(providers.text,providers.helper);
        assert.equal(providers.photo.length,canadian?0:1);
      }
      assert.deepEqual(await personal('/api/support/agency',country),{agency:canadian?null:agency});
    }
    const restricted=await personal('/api/plan/status','GB',{accept:'application/vnd.atlas.providers+json',
      'x-atlas-play-country':'CA'});
    assert.deepEqual(restricted.providers.helper.map(p=>p.name),[secondary.ATLAS_SECOND_NAME]);
    api.env.ATLAS_AI_OFF_COUNTRIES='GB';
    const hidden=(await personal('/api/plan/status','GB',{accept:'application/vnd.atlas.providers+json'})).providers;
    assert.deepEqual(hidden.helper,[]);
    assert.deepEqual(hidden.photo,[{id:'primary',name:'DeepSeek'}]);
    assert.deepEqual(hidden.text,hidden.photo);
    assert.deepEqual(await personal('/api/support/agency','GB'),{agency});
    for(const path of ['/api/plan/status','/api/support/agency'])
      assert.equal(publicKey(new Request('https://atlas.example'+path)),undefined);
    assert.equal(lookups.length,6);
    assert.equal(writes.length,3);
  });

  test(kind+' public reference cache separates CORS, credentials, stale refreshes and cities',async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.now()});
    const env={ATLAS_ALLOWED_ORIGINS:'https://a.example,https://b.example'};
    const api=service(t,kind,env);
    if(kind==='local')localDatabase(api.db);
    for(const sql of references())api.db.exec(sql);
    const native=api.db.prepare.bind(api.db);
    let reads=0;
    api.db.prepare=sql=>{
      if(/^SELECT .* FROM atlas_(?:guides|weather|rates) WHERE/i.test(sql))reads++;
      return native(sql);
    };
    const get=(path,headers={})=>api.send(path,undefined,{headers:{'x-forwarded-proto':'https',...headers}});
    for(const path of ['/api/guide','/api/rates','/api/weather?city=beijing','/api/weather?city=shanghai']){
      const before=reads;
      for(const origin of ['https://a.example','https://b.example']){
        const r=await get(path,{origin});
        assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),origin);
      }
      assert.equal(reads,before+1);
      for(const headers of publicHeaders){
        const hit=await get(path,headers);
        assert.equal(hit.status,200);
        assert.match(hit.headers.get('cache-control'),/^public,/);
        assert.equal(reads,before+1,'Browser and edge headers must still hit the same cached response');
      }
      const privateNames=['cookie','authorization','x-api-key','x-atlas-device','x-atlas-other',
        'x-session','x-auth-token','account','x-identity','oai-authenticated-user-email'];
      for(const [index,key] of privateNames.entries()){
        const r=await get(path,{...publicHeaders[index%publicHeaders.length],[key]:'private'});
        assert.match(r.headers.get('cache-control'),/no-store/);
        assert.equal(reads,before+2+index,key+' must bypass shared responses');
      }
    }
    t.mock.timers.tick(61000);
    const before=reads;
    await Promise.all([get('/api/guide'),get('/api/guide')]);
    await new Promise(setImmediate);
    assert.equal(reads,before+1);
  });

  test(kind+' scheduled and unscheduled expiry progress in bounded transactions, preserve live records and invalidate versions',async t=>{
    const api=service(t,kind);
    const {room,token}=await (await api.sync('create')).json();
    const db=api.db,DB=api.env.DB??localDatabase(db);
    const now=Date.now();
    db.prepare('INSERT INTO atlas_backup_state(account,enabled) VALUES(?,1)').run(room);
    const add=db.prepare("INSERT INTO atlas_backup_items VALUES(?,'city',?,0,?,1,NULL)");
    for(let i=0;i<190;i++)add.run(room,String(i),now-91*day);
    add.run(room,'keep',now-day);
    const remaining=()=>db.prepare('SELECT COUNT(*) n FROM atlas_backup_items').get().n;
    await occasionalSweep({DB,ASSETS:{}},now+120000);
    assert.equal(remaining(),191);
    await occasionalSweep({DB},now+120000);
    assert.equal(remaining(),63);
    await occasionalSweep({DB},now+120001);
    assert.equal(remaining(),63);
    assert.equal(await sweepBackup(DB,now),62);
    assert.equal(remaining(),1);
    const v=await (await api.send('/api/backup',{token,action:'read',version:0})).json();
    assert.equal(v.version,2);assert.equal(v.rows[0].id,'keep');
    const pre=await api.send('/api/backup',{token,action:'read',version:2});
    assert.deepEqual(await pre.json(),{version:2,unchanged:true});
  });

  test(kind+' derived overview follows edits, joins, rollback and deletions',async t=>{
    const api=service(t,kind,{ATLAS_ADMIN_KEY:crypto.randomUUID()});
    const a=await (await api.sync('create')).json(),b=await (await api.sync('create')).json();
    const {invite}=await (await api.sync('invite',{token:a.token})).json();
    assert.equal((await api.sync('join',{token:b.token,invite})).status,200);
    api.db.prepare('UPDATE atlas_travelers SET code=? WHERE home=?').run('sample',a.room);
    const counts=async()=>{const {accounts,routes,companions}=await api.admin();return [accounts,routes,companions]};
    assert.deepEqual(await counts(),[2,1,1]);
    api.db.exec('BEGIN; DELETE FROM atlas_travelers; ROLLBACK');
    assert.deepEqual(await counts(),[2,1,1]);
    assert.equal((await api.sync('delete',{token:a.token})).status,200);
    assert.deepEqual(await counts(),[1,0,0]);
  });

  test(kind+' load fixture covers every route and reconciles same-account races and lost replies',async t=>{
    const db=new DatabaseSync(':memory:');t.after(()=>db.close());
    migrate(db);
    for(const sql of seed(5000))db.exec(sql);
    for(const sql of references())db.exec(sql);
    const api=loadService(db,kind),stats=monitor(db),ledger={};
    for(let i=0;i<100;i++){
      const task=visit(i),result=await simulate(api,stats,task,i);
      assert.equal(result.status,200,task.name+' '+result.status);
      ledger[task.name]=(ledger[task.name]??0)+1;
    }
    assert.equal(Object.keys(ledger).length,10);
    const result=await stats.measure('races',()=>races(api,kind,ledger));
    assert.equal(result.value.ceilingExact,true);
    assert.ok(stats.summary().plans>35);
  });
}

test('staging wrapper authenticates, checks the exact host and seed, and meters D1 results without sharing sessions',async t=>{
  const origin='https://stage.example.org';
  const code=await testBundle(origin);
  const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());
  migrate(db);
  for(const sql of seed(5))db.exec(sql);
  const raw=workerDB(db);
  // Only the staging transport is under test here. The synthetic metadata is
  // a sentinel to check summation, never an input to the load report.
  const measured=result=>({...result,meta:{...result.meta,rows_read:7,rows_written:2}});
  const wrap=statement=>({...statement,bind:(...args)=>wrap(statement.bind(...args)),
    run:async()=>measured(await statement.run()),all:async()=>measured(await statement.all())});
  const TEST_DB={prepare:sql=>wrap(raw.prepare(sql)),batch:async steps=>(await raw.batch(steps)).map(measured)};
  const token=crypto.randomUUID().replaceAll('-','').repeat(2);
  const env={ATLAS_TEST_ONLY:'synthetic-s6',TEST_DB,ATLAS_LOAD_TOKEN:token};
  const post=(index,base=origin,key=token)=>worker.fetch(new Request(base+'/__s6',{method:'POST',
    headers:{authorization:'Bearer '+key},body:JSON.stringify({index})}),env);
  assert.equal((await post(0,'https://other.example.org')).status,404);
  assert.equal((await post(0,origin,'wrong')).status,404);
  assert.equal((await post(0)).status,503);
  db.exec("CREATE TABLE s6_fixture(id INTEGER PRIMARY KEY,ready TEXT); INSERT INTO s6_fixture VALUES(1,'synthetic-s6')");
  const {admin,fixture}=await (await post('check')).json();
  assert.equal(fixture,'synthetic-s6');assert.equal(admin.accounts,5);
  assert.equal((await post(-1)).status,400);
  const signIn=Array.from({length:100},(_,i)=>i).find(i=>visit(i).name==='sign-in');
  const data=await (await post(signIn)).json();
  assert.equal(data.status,200);
  assert.deepEqual(data.body,{token:true});
  assert.ok(data.statements>0);
  assert.equal(data.reads,7*data.statements);
  assert.equal(data.writes,2*data.statements);
});
