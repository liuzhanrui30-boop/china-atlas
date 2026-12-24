import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
import ts from 'typescript';
import {legacyService} from '../server/legacy-service.mjs';
import * as api from '../server/api.mjs';
import {config,hostingFor} from '../src/hosting.js';
import {deploymentConfig,workerBytes} from '../deploy/cloudflare.mjs';
import {protectApp} from '../deploy/sign-in-policy.mjs';
import {buildHelp} from '../deploy/store-pages.mjs';
import {migrate,workerDB,service} from './service-fixture.mjs';
import {cityIds} from '../src/catalog.ts';
import {hostedKnows} from '../src/hosted.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {tripCode} from '../src/transfer.ts';
import addresses from '../src/publicConfig.json' with {type:'json'};

const origin='https://atlas.example',old=new URL(addresses.web).origin;
const read=path=>readFileSync(path,'utf8');
const source=read('sites/china-atlas-cloud/worker.mjs').replace(/^export default \{/m,'return {');
const sites=compileFunction(source,['AtlasGateway','FILES','ADMIN_HTML','MEDIA_TAGS'])(api,new Map(),'Editor',{tag:true});
const assets={fetch:req=>new Response(new URL(req.url).pathname)};
const id=crypto.randomUUID(),email='owner@example.org';
const spoof={'oai-authenticated-user-id':'42','oai-authenticated-user-email':email,'oai-authenticated-user-role':'owner'};
const paths=[
  ['GET','/manage'],['GET','/manage/overview'],['GET','/manage/places'],['GET','/api/inbox'],
  ['GET','/api/media'],['HEAD','/api/media'],['GET','/media/'+id],['HEAD','/media/'+id],
  ['POST','/manage/support'],['POST','/manage/guides'],['POST','/manage/login'],
  ['POST','/api/media?title=View&city=Town&author=Atlas&permission=yes'],
  ['POST','/inbox/'+id],['POST','/visibility/'+id+'?tag=private'],['POST','/unpublish/'+id],
];
function setup(t,app,cloud){
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());migrate(db);
  db.prepare("INSERT INTO inbox VALUES (?,'feedback','private','','','now')").run(id);
  db.prepare("INSERT INTO media VALUES (?,'city','author','title','photo','image/jpeg','now','tag')").run(id);
  const env={DB:workerDB(db),ATLAS_OWNER_EMAIL:email,ATLAS_ADMIN_KEY:crypto.randomUUID(),...(cloud?{ASSETS:assets}:{})};
  const send=(path,method='GET',headers={},body)=>app.fetch(new Request(origin+path,{
    method,headers:{origin,'X-Atlas-Admin':'1','Content-Type':'application/json',...headers},
    body:method==='POST'?body??JSON.stringify({action:'list'}):undefined,
  }),env);
  return {env,send,db};
}

for(const cloud of [false,true])test((cloud?'Cloudflare':'Sites')+' owner headers, admin cookies and every protected route',async t=>{
  const app=cloud?(await import('data:text/javascript;base64,'+Buffer.from(await workerBytes('staging')).toString('base64'))).default:sites;
  const {env,send,db}=setup(t,app,cloud);
  const login=async key=>send('/manage/login','POST',spoof,new URLSearchParams({key}));
  for(const flag of [undefined,'','0','1',1,true,{},['chatgpt-sites'],'true','sites','CHATGPT-SITES',' chatgpt-sites','chatgpt-sites ',null,
    ...(cloud?['chatgpt-sites']:[])]){
    if(flag===undefined)delete env.ATLAS_HOSTING;
    else env.ATLAS_HOSTING=flag;
    db.exec('DELETE FROM atlas_limits');
    for(const [method,path] of paths){
      const r=await send(path,method,{...spoof,cookie:'atlas_admin='+env.ATLAS_ADMIN_KEY});
      if(path==='/manage'){
        assert.equal(r.status,200);
        const page=await r.text();
        assert.match(page,/name="key"/);
        assert.equal(r.headers.get('Referrer-Policy'),'same-origin');
        assert.doesNotMatch(page,/signin-with-chatgpt|Editor/);
      }else assert.equal(r.status,path==='/manage/login'?403:404,method+' '+path);
      assert.equal(r.headers.has('Set-Cookie'),false);
    }
    assert.equal(db.prepare('SELECT count(*) n FROM inbox').get().n,1);
    assert.equal(db.prepare('SELECT public_tag FROM media').get().public_tag,'tag');
  }
  env.ATLAS_HOSTING='chatgpt-sites';
  assert.equal((await send('/manage/places','GET',spoof)).status,cloud?404:200);
  if(!cloud)assert.match(await (await send('/manage')).text(),/signin-with-chatgpt/);
  for(const headers of [{'oai-authenticated-user-email':email},{...spoof,'oai-authenticated-user-email':'different@example.org'},
    {...spoof,'oai-authenticated-user-id':' '}]){
    assert.equal((await send('/manage/places','GET',headers)).status,404);
  }
  delete env.ATLAS_HOSTING;
  assert.equal((await send('/manage/login','POST',{...spoof,origin:old},new URLSearchParams({key:env.ATLAS_ADMIN_KEY}))).status,404);
  assert.equal((await send('/manage/login','POST',{origin:'null'},new URLSearchParams({key:env.ATLAS_ADMIN_KEY}))).status,404);
  const a=await login(env.ATLAS_ADMIN_KEY),b=await login(env.ATLAS_ADMIN_KEY);
  assert.equal(a.status,303);
  const cookie=a.headers.get('Set-Cookie'),pair=cookie.split(';')[0];
  assert.match(cookie,/Max-Age=43200; Path=\/; Secure; HttpOnly; SameSite=Strict/);
  assert.ok(!cookie.includes(env.ATLAS_ADMIN_KEY));
  assert.notEqual(cookie,b.headers.get('Set-Cookie'));
  assert.equal((await send('/manage/overview','GET',{cookie:pair})).status,200);
  assert.equal((await send('/manage/support','POST',{cookie:pair,origin:old})).status,403);
  assert.equal((await send('/manage/places','GET',{cookie:pair.replace(/=./,s=>s==='=f'?'=a':'=f')})).status,404);
  assert.equal(await api.adminSession(pair.slice(12),env.ATLAS_ADMIN_KEY,old),false);
  t.mock.timers.enable({apis:['Date'],now:Date.now()+43200000});
  assert.equal((await send('/manage/places','GET',{cookie:pair})).status,404);
  if(cloud){
    assert.equal(await (await send('/china-atlas/trips/')).text(),'/china-atlas/trips/');
    assert.equal((await send('/')).headers.get('Location'),addresses.staging.web+'/');
    assert.equal((await send('/api/unknown')).status,404);
  }
});

test('Node public listener never grants admin, local listener requires the local socket and host',async t=>{
  // Capture both real handlers, with no listener, disk database or media directory.
  const handlers=[],db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const local=createRequire(new URL('../server/media.mjs',import.meta.url));
  const mocks={'node:http':{createServer(fn){handlers.push(fn);return {listen(){}}}},
    'node:sqlite':{DatabaseSync:class{constructor(){return db}}},
    'node:fs':{mkdirSync(){},readFileSync:()=>'Editor'}};
  const code=ts.transpileModule(read('server/media.mjs').replace("new URL('./admin.html',import.meta.url)","'editor'"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText;
  compileFunction(code,['require','process','console','exports'])(name=>mocks[name]??local(name),{env:{}},{log(){}},{});
  for(const [index,handler] of handlers.entries())for(const [method,url] of [...paths,['GET','/']]){
    const req={url,method,socket:{remoteAddress:'192.0.2.1'},headers:{...spoof,host:'localhost:8788',origin:'http://localhost:8788','x-atlas-admin':'1'}};
    const res={setHeader(){},writeHead(status){this.status=status},end(body){this.body=body}};
    await handler(req,res);
    if(index===1)assert.equal(res.status,403,url);
    else if(url==='/api/media'&&method!=='POST')assert.equal(res.body,'[]'); // Public gallery on Node.
    else assert.ok([404,405].includes(res.status),url);
  }
  assert.equal(handlers.length,2);
  for(const [origin,status] of [[old,200],['https://other.example',403]]){
    const res={setHeader(){},writeHead(code){this.code=code},end(){}};
    await handlers[0]({url:'/api/media',method:'GET',headers:{host:'localhost:8787',origin}},res);
    assert.equal(res.code,status);
  }
});

test('origin policy accepts only exact HTTPS origins, the Pages transition and native requests',async t=>{
  const origins='https://other.example, https://app.example:9443, *, null, https://bad.example/path';
  const {send,env}=setup(t,sites,false);
  env.ATLAS_ALLOWED_ORIGINS=origins;
  for(const url of ['/api/sync','/public/media']){
    for(const allowed of [old,origin,'https://other.example','https://app.example:9443']){
      const r=await send(url,'OPTIONS',{origin:allowed});
      assert.equal(r.status,204);
      assert.equal(r.headers.get('Access-Control-Allow-Origin'),allowed);
    }
    for(const denied of ['*','null','http://other.example','https://other.example/','https://app.example',
      'https://other.example.invalid','https://bad.example/path','https://bad.example']){
      assert.equal((await send(url,'OPTIONS',{origin:denied})).status,403);
    }
  }
  for(const kind of ['local','worker']){
    const api=service(t,kind,{ATLAS_ALLOWED_ORIGINS:origins});
    for(const [headers,status] of [[{},200],[{origin:old},200],[{origin:'https://other.example'},200],[{origin:'null'},403]]){
      assert.equal((await api.send('/api/plan/status',undefined,{headers})).status,status);
    }
  }
});

test('targets share web links, API, CSP and fail-closed deployment settings',()=>{
  assert.equal(config.target,'sites');
  assert.throws(()=>deploymentConfig('production',{}),/placeholder/);
  assert.throws(()=>deploymentConfig('sites',{}),/staging or production/);
  const source={...addresses,staging:{web:'https://web.atlas.example.org/china-atlas',cloud:'https://api.atlas.example.org',allowedOrigins:[]}};
  const host=hostingFor('staging',source),uuid=crypto.randomUUID();
  assert.throws(()=>deploymentConfig('staging',{},source),/STAGING_D1_ID/);
  assert.throws(()=>deploymentConfig('staging',{ATLAS_PRODUCTION_D1_ID:uuid,ATLAS_STAGING_D1_ID:uuid},source),/separate databases/);
  const plan=deploymentConfig('staging',{ATLAS_STAGING_D1_ID:uuid},source);
  assert.deepEqual(Object.keys(plan.env),['staging']);
  assert.equal(plan.assets.binding,'ASSETS');
  assert.equal(plan.assets.run_worker_first,true);
  assert.equal(plan.env.staging.r2_buckets[0].binding,'BUCKET');
  assert.equal(plan.env.staging.vars.ATLAS_ALLOWED_ORIGINS,old+',https://web.atlas.example.org');
  assert.deepEqual(plan.env.staging.routes.map(r=>r.pattern),['web.atlas.example.org','api.atlas.example.org']);
  const shell=protectApp('<head></head>',{EXPO_PUBLIC_SYNC_URL:'https://unrelated.example'},host);
  assert.ok(shell.includes(host.cloud)&&!shell.includes('unrelated.example')&&!shell.includes(addresses.cloud));
  buildHelp('dist/s1/test-help',host);
  for(const path of ['support','delete-account'])for(const language of ['','zh/']){
    const page=read('dist/s1/test-help/'+path+'/'+language+'index.html');
    assert.ok(page.includes('connect-src '+host.cloud));
    assert.ok(page.includes('data-api="'+host.cloud+'/api/'));
  }
});

test('only a versioned snapshot enables the added cities, including an actual shared trip',async t=>{
  assert.equal(cityIds.length,41);
  for(const v of [undefined,null,0,false,'1',{},2])assert.equal(cityIds.filter(id=>hostedKnows([id],v)).length,18);
  for(const kind of ['local','worker']){
    const api=service(t,kind);
    const snapshot=await (await api.sync('create',{backup:true})).json();
    assert.equal(snapshot.catalogVersion,1);
    assert.equal(hostedKnows(cityIds,snapshot.catalogVersion),true);
    const trip=buildTrip({...defaultPreferences(),cities:['lhasa'],arrival:'lhasa',departure:'lhasa'});
    const code=tripCode(trip);
    const push=await api.sync('push',{...snapshot,backup:true,code});
    assert.equal(push.status,200);
    const read=await (await api.sync('read',{token:snapshot.token,backup:true})).json();
    assert.equal(read.catalogVersion,1);
    assert.equal(read.code,code);
  }
});

test('native upgrade accepts only the old production endpoint and repins after a successful read',async()=>{
  function load(path,deps,request){
    const code=ts.transpileModule(read('src/'+path+'.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,
      target:ts.ScriptTarget.ES2022}}).outputText;
    const out={};
    compileFunction(code,['require','exports','fetch','process'])(id=>deps[id],out,request,
      {env:{EXPO_PUBLIC_SYNC_URL:'https://unrelated.example/api/sync'}});
    return out;
  }
  const profiles={...addresses,production:{web:'https://app.atlas.example.org/china-atlas',cloud:'https://api.atlas.example.org',allowedOrigins:[]}};
  const previous=addresses.cloud+'/api/sync';
  for(const platform of ['android','ios','web'])for(const target of ['staging','production']){
    const host=hostingFor(target,profiles);
    const endpoints=load('endpoints',{'react-native':{Platform:{OS:platform}},'./hosting':{config:host}});
    assert.equal(endpoints.syncURL,host.cloud+'/api/sync');
    assert.equal(endpoints.supportURL,host.web+'/support/');
    const native=platform!=='web',allowed=native&&target==='production';
    for(const api of [previous,previous+'-other'])for(const ok of [false,true]){
      const secret='a'.repeat(64);
      const saved={api,key:secret,temporary:true,expiresAt:Date.now()+80000};
      let persisted,calls=0;
      const client=load('account',{'react':{useSyncExternalStore:(_,get)=>get()},'./endpoints':endpoints,
        './keyStore':{automaticSignIn:native,readKey:async()=>JSON.stringify(saved),storeKey:data=>{persisted=JSON.parse(data)}}},
        async(url,init)=>{
          calls++;
          assert.equal(url,endpoints.syncURL);
          assert.equal(JSON.parse(init.body).token,secret);
          return Response.json({room:'team',revision:1,owner:true,catalogVersion:1},{status:ok?200:503});
        });
      await client.restoreAccount();
      assert.equal(calls,allowed&&api===previous?1:0);
      if(calls&&ok){
        assert.deepEqual(persisted,{...saved,api:endpoints.syncURL});
        assert.equal(client.useAccount().snapshot.catalogVersion,1);
      }else assert.equal(persisted,undefined);
    }
  }
});

test('maintenance blocks reads and writes, then the old service relays only public APIs without owner privileges',async t=>{
  const {env,send}=setup(t,sites,false);
  env.ATLAS_MAINTENANCE='1';
  for(const [method,path] of [...paths,['POST','/api/sync'],['GET','/public/media']])
    assert.equal((await send(path,method,spoof)).status,503);
  assert.throws(()=>legacyService(addresses.production),/production/);
  const host={cloud:'https://api.atlas.example.org',web:'https://web.atlas.example.org/china-atlas'};
  const relay=legacyService(host,async(url,init)=>{
    assert.equal(url,host.cloud+'/api/sync');
    assert.equal(init.headers.get('Origin'),old);
    assert.equal(init.redirect,'error');
    for(const name of [...Object.keys(spoof),'cookie','x-atlas-admin','cf-connecting-ip'])assert.equal(init.headers.get(name),null);
    assert.deepEqual(await new Response(init.body).json(),{action:'read'});
    return Response.json({},{headers:{'Set-Cookie':'ignore=1'}});
  });
  for(const [method,path] of paths){
    const res=await relay.fetch(new Request(addresses.cloud+path,{method,headers:spoof}));
    assert.equal(res.status,404);
    assert.equal(res.headers.has('Set-Cookie'),false);
  }
  const result=await relay.fetch(new Request(addresses.cloud+'/api/sync',{method:'POST',body:JSON.stringify({action:'read'}),
    headers:{...spoof,origin:old,cookie:'admin=old','x-atlas-admin':'1','cf-connecting-ip':'127.0.0.1'}}));
  assert.equal(result.status,200);
  assert.equal(result.headers.has('Set-Cookie'),false);
  assert.equal((await relay.fetch(new Request(addresses.cloud+'/?invite=ignore'))).headers.get('Location'),host.web+'/');
});

test('old-client relay preserves conditional backup reads and returns the full snapshot after a change',async t=>{
  const target=service(t,'worker');
  const cloud='https://api.atlas.example.org';
  const relay=legacyService({cloud,web:cloud+'/china-atlas'},async(url,init)=>{
    assert.equal(url,cloud+'/api/backup');
    assert.equal(init.headers.get('Origin'),old);
    return sites.fetch(new Request(url,{...init,duplex:'half'}),target.env);
  });
  const {token,backupAccount}=await (await target.sync('create',{backup:true})).json();
  async function read(version){
    const response=await relay.fetch(new Request(addresses.cloud+'/api/backup',{method:'POST',
      headers:{Origin:old,'Content-Type':'application/json'},body:JSON.stringify({token,action:'read',version})}));
    assert.equal(response.status,200);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'),old);
    return response.json();
  }
  const first=await read();
  assert.equal(first.account,backupAccount);
  assert.deepEqual(await read(first.version),{version:first.version,unchanged:true});
  const started=await target.send('/api/backup',{action:'start',version:first.version,token});
  assert.equal(started.status,200);
  const fresh=await read(first.version);
  assert.equal(fresh.enabled,true);
  assert.equal(fresh.account,backupAccount);
  assert.equal(fresh.version,first.version+1);
  assert.deepEqual(await read(fresh.version),{version:fresh.version,unchanged:true});
});
