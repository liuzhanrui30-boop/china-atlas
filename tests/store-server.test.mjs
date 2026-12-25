import {passStart,fixtureNow} from './browser-clock.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {encode,signed,trustTestRoot} from './store-certificates.mjs';
import {playFixture,ok} from './play-fixture.mjs';
import {digest,keyed} from '../server/access.mjs';

const signing=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const bundle='app.chinaatlas.travel',day=86400000,path='/api/membership/apple',prod='https://api.storekit.apple.com';
const sand='https://api.storekit-sandbox.apple.com';
const parse=b=>JSON.parse(Buffer.from(b,'base64url'));
const unsigned=data=>'untrusted.'+encode(data)+'.hint';
const statusAccept='application/vnd.atlas.status+json';

function seedLegacy(db,count){
  db.prepare(`WITH RECURSIVE seq(n) AS (VALUES(1) UNION ALL SELECT n+1 FROM seq WHERE n<?)
    INSERT INTO atlas_travelers(digest,home,room,store_ref)
    SELECT 'test-'||n,'home-'||n,'home-'||n,printf('%032x',n) FROM seq`).run(count);
}
const pendingCount=db=>db.prepare(`SELECT COUNT(*) n FROM atlas_travelers
  WHERE store_ref IS NOT NULL AND apple_token_hash IS NULL`).get().n;

async function fixture(t,kind){
  trustTestRoot(t);
  const api=playFixture(t,kind),{env,db}=api;
  Object.assign(env,{ATLAS_APPLE_BUNDLE_ID:bundle,ATLAS_APPLE_ISSUER_ID:'test-issuer',ATLAS_APPLE_STORE_KEY_ID:'test-kid',
    ATLAS_APPLE_STORE_PRIVATE_KEY:signing.privateKey.export({type:'pkcs8',format:'pem'}).toString(),
    ATLAS_APPLE_PRODUCT_IDS:'member,upgrade',ATLAS_APPLE_SUBSCRIPTION_GROUP:'1234',
    ATLAS_APPLE_PASS_DAYS:'{"trip":9}',ATLAS_APPLE_MAX_START_DAYS:'30',ATLAS_DAILY_QUESTION_LIMIT:'3'});
  const {token,room}=await api.accountFor('one@example.org');
  const account=async key=>ok(await api.send(path,{action:'account',token:key??token}));
  const who=await account();
  const now=fixtureNow(),tx={transactionId:'12345',originalTransactionId:'12345',bundleId:bundle,quantity:1,
    type:'Auto-Renewable Subscription',productId:'member',inAppOwnershipType:'PURCHASED',environment:'Production',
    purchaseDate:now-1000,signedDate:now,expiresDate:now+day,appAccountToken:who.appAccountToken.toUpperCase(),
    subscriptionGroupIdentifier:'1234',storefront:'USA',unknown:'tolerated'};
  const record={tx,status:1},calls=[],errors=[];
  const provider=async(url,options)=>{
    try{
      calls.push(url);
      const base=url.startsWith(sand)?sand:prod;
      const route=url.slice(base.length);
      assert.ok(['/inApps/v1/transactions/12345','/inApps/v1/subscriptions/12345'].includes(route));
      assert.equal(options.method,'GET');assert.equal(options.redirect,'error');
      assert.equal(options.credentials,'omit');assert.ok(options.signal instanceof AbortSignal);
      const [h,p,s]=options.headers.Authorization.replace(/^Bearer /,'').split('.');
      assert.deepEqual(parse(h),{alg:'ES256',kid:'test-kid',typ:'JWT'});
      const {iat,exp,...claims}=parse(p);
      assert.deepEqual(claims,{iss:'test-issuer',aud:'appstoreconnect-v1',bid:bundle});
      assert.ok(iat<=fixtureNow()/1000&&exp>iat&&exp-iat<=3600);
      assert.ok(verify('sha256',Buffer.from(h+'.'+p),{key:signing.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(s,'base64url')));
      if(record.wait)await record.wait();
      if(record.error&&base===prod)return Response.json({errorCode:record.error},{status:Math.floor(record.error/10000)});
      if(route.includes('/transactions/'))return Response.json({signedTransactionInfo:signed(tx,record.bad)});
      return Response.json({bundleId:bundle,environment:tx.environment,appAppleId:98765,data:[{subscriptionGroupIdentifier:'1234',
        lastTransactions:[{originalTransactionId:'12345',status:record.status,
          signedTransactionInfo:signed(record.latest??tx,record.badLatest),
          signedRenewalInfo:record.renewal?signed(record.renewal,record.badRenewal):undefined}]}]});
    }catch(e){errors.push(e);throw e}
  };
  t.after(()=>assert.deepEqual(errors,[]));
  const send=(patch={},options={})=>api.send(path,{action:'verify',token,transactionId:'12345',
    ...patch.action==='schedule'?{}:{signedTransactionInfo:signed(tx)},...patch},{provider,...options});
  const notify=(override={},type='REFUND')=>api.send(path+'/notifications',{signedPayload:unsigned({notificationType:type,
    data:type==='TEST'?{}:{signedTransactionInfo:unsigned({...tx,revocationDate:now,expiresDate:1,...override})}})},{provider});
  const info=async()=>ok(await api.send('/api/plan/status',undefined,{headers:{accept:statusAccept,authorization:'Bearer '+token}}));
  const row=()=>db.prepare("SELECT * FROM atlas_entitlements WHERE store='apple'").get();
  const metadata=()=>db.prepare('SELECT * FROM atlas_storekit').get();
  const pass=()=>Object.assign(tx,{type:'Non-Renewing Subscription',productId:'trip',expiresDate:undefined,subscriptionGroupIdentifier:undefined});
  return {api,token,room,who,account,record,tx,now,calls,send,notify,info,row,metadata,pass};
}

for(const kind of ['local','worker']){
  test(kind+' cached StoreKit proof uses signing time, live transactions and renewals use server time',async t=>{
    const {send,tx,record,calls,row,now}=await fixture(t,kind);
    const signedDate=Date.UTC(2020,6,1);
    tx.purchaseDate=signedDate-day;
    const saved={...tx,signedDate,expiresDate:signedDate+day};
    const restore=signedTransactionInfo=>send({action:'restore',signedTransactionInfo});
    for(const proof of [
      signed({...saved,signedDate:Date.UTC(2021,0,1)+1},'expired'),
      signed(tx,'ahead'), // Even two minutes before the leaf's start is too early.
      signed({...saved,signedDate:undefined},'expired'),
      signed({...saved,signedDate:String(signedDate)},'expired')
    ])assert.equal((await restore(proof)).status,400);
    assert.equal(calls.length,0);
    const proof=signed(saved,'expired');
    // Give the API an old signedDate inside the expired leaf as well.
    tx.signedDate=signedDate;
    record.renewal={environment:'Production',originalTransactionId:tx.originalTransactionId,signedDate};
    for(const name of ['bad','badLatest','badRenewal']){
      record[name]='expired';
      assert.equal((await restore(proof)).status,503,name);
      assert.equal(row(),undefined);
      delete record[name];
    }
    assert.equal(calls.length,5);
    tx.signedDate=now;
    assert.equal((await ok(await restore(proof))).member,true);
    assert.equal(row().member_until,tx.expiresDate);
  });

  test(kind+' future proof and future Apple purchase each independently require retry',async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.parse(passStart)});
    const {send,tx,now,calls,row}=await fixture(t,kind);
    const future=now+5*60000+1;
    const proof=signed({...tx,signedDate:future});
    assert.equal((await send({signedTransactionInfo:proof})).status,503);
    assert.equal(calls.length,0);
    tx.purchaseDate=future;
    assert.equal((await send()).status,503);
    assert.equal(calls.length,1);
    assert.equal(row(),undefined);
    t.mock.timers.tick(1);
    assert.equal((await ok(await send({signedTransactionInfo:proof}))).member,true);
  });

  test(kind+' accepts the exact five-minute boundary and retries beyond it',async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.parse(passStart)});
    const {pass,tx,now,send,row,metadata}=await fixture(t,kind);
    pass();
    tx.purchaseDate=tx.signedDate=now+5*60000+1;
    const response=await send();
    assert.equal(response.status,503);
    assert.equal((await response.json()).code,'store_retry');
    assert.equal(row(),undefined);
    t.mock.timers.tick(1);
    assert.equal((await ok(await send())).state,'active');
    assert.equal(metadata().starts_at,fixtureNow());
  });

  for(const type of ['pass','subscription'])test(kind+' '+type+' allows five minutes of clock skew, rejects ten and can retry',async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.parse(passStart)});
    const {pass,tx,now,send,row,metadata}=await fixture(t,kind);
    if(type==='pass')pass();
    tx.purchaseDate=tx.signedDate=now+10*60000;
    const refused=await send();
    assert.equal(refused.status,503);
    assert.equal((await refused.json()).code,'store_retry');
    assert.equal(row(),undefined);
    t.mock.timers.tick(8*60000);
    const result=await ok(await send());
    assert.equal(result.state,'active');assert.equal(result.member,true);
    assert.equal(metadata().purchased_at,tx.purchaseDate);
    if(type==='pass'){
      assert.equal(metadata().starts_at,fixtureNow());
      assert.equal(result.memberUntil,fixtureNow()+9*day);
      t.mock.timers.tick(2*60000);
      await ok(await send({action:'restore'}));
      assert.equal(row().member_until,result.memberUntil);
    }
  });

  test(kind+' Apple verification requires a signed phone transaction and independent signed store fields',async t=>{
    const {send,who,tx,record,calls,row,info,api}=await fixture(t,kind);
    assert.match(who.appAccountToken,/^[0-9a-f-]{36}$/);
    assert.deepEqual(who.supportedProducts[0],{product:'trip',type:'pass',days:9});
    assert.deepEqual((await info()).billingStores,['play','apple']);
    for(const patch of [{transactionId:123},{transactionId:'../x'},{signedTransactionInfo:'bad'},{product:'trip'},{type:'pass'},
      {appAccountToken:who.appAccountToken},{purchaseToken:'12345'},{startDate:undefined,price:'1'}])
      assert.equal((await send(patch)).status,400);
    assert.equal(calls.length,0);
    const goodProof=signed(tx);
    for(const [key,value] of Object.entries({bundleId:'wrong',environment:'Sandbox',quantity:2,type:'Consumable',
      inAppOwnershipType:'FAMILY_SHARED',productId:'unlisted',transactionId:'234',appAccountToken:undefined,subscriptionGroupIdentifier:'456'})){
      const old=tx[key];tx[key]=value;
      const before=calls.length;
      assert.equal((await send({signedTransactionInfo:goodProof})).status,400,key);tx[key]=old;
      assert.equal(calls.length,before+1,key);
    }
    tx.inAppOwnershipType='ASSIGNED';assert.equal((await send()).status,400);tx.inAppOwnershipType='PURCHASED';
    for(const name of ['bad','badLatest']){
      record[name]='changed payload';assert.equal((await send()).status,503);delete record[name];
    }
    assert.equal(row(),undefined);
    const result=await ok(await send());
    assert.equal(result.stored,true);assert.ok(result.member);
    assert.deepEqual((await info()).subscriptionStores,['apple']);
    assert.equal((await info()).playSubscription,false);
    assert.deepEqual(await ok(await api.sync('prepareDelete',{token: (await api.accountFor('one@example.org')).token})),
      {playMember:false,appleSubscription:true});
    assert.ok(!JSON.stringify(row()).includes(who.appAccountToken));
    assert.equal(row().purchase_id.length,64);
    assert.ok((await ok(await api.status((await api.accountFor('other@example.org')).token))).member===false);
  });

  for(const [name,status,patch,expected,member] of [
    ['active',1,{},'active',true],['expired',2,{},'expired',false],['past end',1,{expiresDate:1},'expired',false],
    ['billing retry',3,{},'billing_retry',false],['grace',4,{expiresDate:1},'grace',true],
    ['revoked',5,{},'revoked',false],['refunded',1,{revocationDate:1},'refunded',false],
    ['already upgraded',1,{isUpgraded:true},'replaced',false]
  ])test(kind+' subscription '+name,async t=>{
    const {tx,now,record,send,info,row}=await fixture(t,kind);
    Object.assign(tx,patch);record.status=status;
    if(status===4){
      assert.equal((await send()).status,503);
      record.renewal={environment:'Production',signedDate:now,originalTransactionId:'12345',gracePeriodExpiresDate:now+3*day};
      record.badRenewal='wrong root';assert.equal((await send()).status,503);delete record.badRenewal;
    }
    const result=await ok(await send());
    assert.equal(result.state,expected);assert.equal(result.member,member);assert.equal(result.stored,true);
    assert.equal((await info()).member,member);
    if(status===4)assert.equal(row().member_until,now+3*day);
  });

  test(kind+' ten simultaneous deliveries, upgrade, late status and duplicate notifications keep one original',async t=>{
    const {api,tx,now,record,notify,send,calls,row,info}=await fixture(t,kind);
    await ok(await notify({},'TEST'));await ok(await notify());assert.equal(calls.length,0);
    const results=await Promise.all(Array.from({length:10},()=>send()));
    for(const r of results)assert.equal((await ok(r)).stored,true);
    assert.equal(api.db.prepare('SELECT count(*) n FROM atlas_entitlements').get().n,1);
    const initial=row();
    const notifications=await Promise.all(Array.from({length:10},()=>notify()));
    for(const res of notifications)await ok(res);
    assert.deepEqual(row(),initial);
    record.latest={...tx,transactionId:'12346',productId:'upgrade',purchaseDate:now,signedDate:now+2,expiresDate:now+5*day};
    await ok(await notify());
    const updated=row();assert.equal(updated.product_id,'upgrade');assert.equal(updated.member_until,now+5*day);
    record.latest=undefined;record.status=5;
    await ok(await notify());assert.deepEqual(row(),updated);
    record.latest={...tx,transactionId:'12346',productId:'upgrade',purchaseDate:now,signedDate:now+3};
    await ok(await notify());assert.equal((await info()).member,false);
    record.status=1;await ok(await notify());assert.equal(row().state,'revoked');
    assert.equal(api.db.prepare('SELECT count(*) n FROM atlas_storekit').get().n,1);
  });

  test(kind+' living account owns even undelivered purchases, deletion frees only a new claim',async t=>{
    const {api,token,send,account,row,metadata,notify,calls,record}=await fixture(t,kind);
    const other=await api.accountFor('second@example.org');
    await account(other.token);
    for(const language of ['en','zh']){
      const r=await send({token:other.token,language});
      assert.equal(r.status,409);
      const body=await r.json();
      assert.equal(body.code,'purchase_conflict');
      assert.match(body.error,language==='zh'?/另一个 China Atlas 账号.*Apple.*Google.*邮箱.*删除/:/another China Atlas account.*Apple.*Google.*email.*delete/);
      assert.doesNotMatch(body.error,/@|one\.example/);
    }
    await ok(await send());
    assert.equal((await send({action:'restore',token:other.token})).status,409);
    const start=Promise.withResolvers(),resume=Promise.withResolvers();
    record.wait=()=>{start.resolve();return resume.promise};
    const inFlight=send();
    await start.promise;
    await ok(await api.sync('delete',{token}));
    resume.resolve();assert.equal((await inFlight).status,409);
    assert.equal(row(),undefined);assert.equal(metadata(),undefined);
    const before=calls.length;await ok(await notify());assert.equal(calls.length,before);
    const again=await api.accountFor('one@example.org');await account(again.token);
    assert.equal((await ok(await send({action:'restore',token:again.token}))).member,true);
    assert.equal(row().home,again.room);
    assert.equal((await send({token:other.token})).status,409);
  });

  test(kind+' signed phone evidence is mandatory, bounded, and matched before following renewals',async t=>{
    const {send,row,tx,calls,record,now}=await fixture(t,kind);
    for(const action of ['verify','restore']){
      for(const value of [undefined,'','bad',signed(tx,'wrong root'),signed(tx,'changed payload'),
        signed({...tx,transactionId:'982'}),signed({...tx,bundleId:'other.bundle'})]){
        const response=await send({action,signedTransactionInfo:value});
        assert.equal(response.status,400);
        assert.equal((await response.json()).code,'invalid_purchase');
      }
    }
    assert.equal((await send({signedTransactionInfo:'x'.repeat(36000)})).status,413);
    assert.equal(calls.length,0);
    for(const patch of [{originalTransactionId:'987'},{productId:'upgrade'},{environment:'Sandbox'}]){
      const before=calls.length;
      assert.equal((await send({signedTransactionInfo:signed({...tx,...patch})})).status,400);
      assert.equal(calls.length,before+1);
      assert.equal(row(),undefined);
    }
    // The old device JWS neither expires on a local schedule nor decides access.
    const cached=signed({...tx,signedDate:now-390*day,purchaseDate:now-400*day,expiresDate:now-day});
    record.latest={...tx,transactionId:'222',productId:'upgrade',purchaseDate:now,signedDate:now+1,expiresDate:now+5*day};
    assert.equal((await ok(await send({action:'restore',signedTransactionInfo:cached}))).member,true);
    assert.equal(row().product_id,'upgrade');
    assert.equal(row().member_until,now+5*day);
    record.latest.signedDate++;record.status=5;
    assert.equal((await ok(await send({signedTransactionInfo:signed({...tx,expiresDate:now+50*day})}))).member,false);
    assert.equal(row().state,'revoked');
  });

  test(kind+' Play and Apple issue one stable reference with its digest in the same write',async t=>{
    const {api,account}=await fixture(t,kind);
    const {db,env}=api;
    db.exec(`CREATE TRIGGER require_digest BEFORE UPDATE OF store_ref ON atlas_travelers
      WHEN NEW.store_ref IS NOT NULL AND NEW.apple_token_hash IS NULL
      BEGIN SELECT RAISE(ABORT,'missing digest at issue'); END`);
    const read=room=>db.prepare('SELECT store_ref,apple_token_hash FROM atlas_travelers WHERE home=?').get(room);
    const play=async token=>ok(await api.send('/api/membership/play',{token,action:'account'}));
    const first=await api.accountFor('play-first@example.org');
    const google=await play(first.token),saved=read(first.room);
    assert.match(saved.apple_token_hash,/^[a-f0-9]{64}$/);
    assert.equal(google.obfuscatedAccountId,saved.store_ref+(await keyed(env,'play-account',saved.store_ref)).slice(0,32));
    const apple=await account(first.token);
    assert.equal(saved.apple_token_hash,await digest('apple-account\0'+apple.appAccountToken));
    assert.deepEqual(read(first.room),saved);
    db.prepare('UPDATE atlas_travelers SET apple_token_hash=NULL WHERE home=?').run(first.room);
    assert.equal((await play(first.token)).obfuscatedAccountId,google.obfuscatedAccountId);
    assert.deepEqual(read(first.room),saved);

    const other=await api.accountFor('both@example.org');
    const [a,b,c,d]=await Promise.all([play(other.token),account(other.token),account(other.token),play(other.token)]);
    assert.equal(a.obfuscatedAccountId,d.obfuscatedAccountId);
    assert.equal(b.appAccountToken,c.appAccountToken);
    const issued=read(other.room);
    assert.equal(issued.store_ref,a.obfuscatedAccountId.slice(0,32));
    assert.equal(issued.apple_token_hash,await digest('apple-account\0'+b.appAccountToken));
    assert.equal(pendingCount(db),0);
  });

  test(kind+' a mismatched identity secret cannot issue or backfill store references',async t=>{
    const {api,send,tx,row}=await fixture(t,kind);
    const other=await api.accountFor('pending@example.org');
    const {db,env}=api,secret=env.ATLAS_IDENTITY_SECRET;
    seedLegacy(db,1);
    tx.appAccountToken=crypto.randomUUID();
    env.ATLAS_IDENTITY_SECRET=crypto.randomUUID();
    assert.equal((await api.send('/api/membership/play',{token:other.token,action:'account'})).status,503);
    assert.equal(db.prepare('SELECT store_ref FROM atlas_travelers WHERE home=?').get(other.room).store_ref,null);
    assert.equal((await send({action:'restore'})).status,503);
    assert.equal(pendingCount(db),1);
    assert.equal(row(),undefined);
    env.ATLAS_IDENTITY_SECRET=secret;
    assert.equal((await ok(await send({action:'restore'}))).member,true);
    assert.equal(pendingCount(db),0);
  });

  test(kind+' an unindexed 0019 buyer still owns an undelivered purchase',async t=>{
    const {api,room,token,who,send,row,notify,calls}=await fixture(t,kind);
    const other=await api.accountFor('elsewhere@example.org');
    api.db.prepare('UPDATE atlas_travelers SET apple_token_hash=NULL WHERE home=?').run(room);
    await ok(await notify());assert.equal(calls.length,0);
    assert.equal((await send({action:'restore',token:other.token})).status,409);
    assert.equal(row(),undefined);
    const trace=api.db.prepare('SELECT apple_token_hash FROM atlas_travelers WHERE home=?').get(room);
    assert.equal(trace.apple_token_hash,await digest('apple-account\0'+who.appAccountToken));
    await ok(await api.sync('delete',{token}));
    assert.equal((await ok(await send({token:other.token}))).member,true);
    assert.equal(row().home,other.room);
  });

  test(kind+' a claim checks all 33 pending handles without a client retry',async t=>{
    const {api,send,tx,row,room}=await fixture(t,kind);
    tx.appAccountToken=crypto.randomUUID();
    seedLegacy(api.db,33);
    assert.equal((await ok(await send({action:'restore'}))).member,true);
    assert.equal(pendingCount(api.db),0);
    assert.equal(row().home,room);
  });

  test(kind+' one restore after deletion indexes 20,000 legacy references',async t=>{
    const {api,send,tx,row,token,calls}=await fixture(t,kind);
    const signedTransactionInfo=signed(tx);
    await ok(await api.sync('delete',{token}));
    const claimant=await api.accountFor('new@example.org');
    const request={token:claimant.token,action:'restore',signedTransactionInfo};
    seedLegacy(api.db,20000);
    assert.equal(pendingCount(api.db),20000);
    const start=performance.now();
    const result=await ok(await send(request));
    const elapsed=performance.now()-start;
    assert.equal(result.member,true);
    assert.equal(row().home,claimant.room);
    assert.equal(calls.length,2);
    assert.equal(pendingCount(api.db),0);
    assert.equal(api.db.prepare('SELECT COUNT(DISTINCT apple_token_hash) AS n FROM atlas_travelers').get().n,20000);
    const again=performance.now();
    assert.equal((await ok(await send(request))).member,true);
    t.diagnostic(kind+' 20,000 legacy rows, cold restore '+elapsed.toFixed(1)+' ms, repeat '+(performance.now()-again).toFixed(1)+' ms');
  });

  test(kind+' an old token with no trace can be claimed only after pending handles have been checked',async t=>{
    const {api,send,tx,row}=await fixture(t,kind);
    tx.appAccountToken=crypto.randomUUID();
    seedLegacy(api.db,20001);
    const first=await send({action:'restore'});
    assert.equal(first.status,503);
    assert.equal((await first.json()).code,'store_retry');
    assert.equal(row(),undefined);
    assert.equal(api.db.prepare('SELECT COUNT(*) n FROM atlas_travelers WHERE apple_token_hash IS NULL').get().n,1);
    assert.equal((await ok(await send({action:'restore'}))).member,true);
    assert.equal(pendingCount(api.db),0);
  });

  test(kind+' a failed rebind rolls back all writes and keeps the rescheduled pass intact',async t=>{
    const {api,pass,send,token,now,metadata,row}=await fixture(t,kind);
    const date=n=>new Date(now+n*day+8*3600000).toISOString().slice(0,10);
    pass();
    await ok(await send({startDate:date(6)}));
    await ok(await send({action:'schedule',transactionId:undefined,startsAt:metadata().starts_at,startDate:date(3),product:'trip'}));
    const dates=metadata(),until=row().member_until;
    await ok(await api.sync('delete',{token}));
    const kept=()=>api.db.prepare('SELECT * FROM atlas_apple_passes').get(),original=kept();
    const next=await api.accountFor('fresh@example.org');
    const claim=()=>send({token:next.token,action:'restore',startDate:date(20)});
    api.db.exec("CREATE TRIGGER fail_delivery BEFORE INSERT ON atlas_storekit BEGIN SELECT RAISE(ABORT,'test'); END");
    assert.equal((await claim()).status,503);
    assert.equal(row(),undefined);assert.equal(metadata(),undefined);assert.deepEqual(kept(),original);
    api.db.exec('DROP TRIGGER fail_delivery');
    const result=await ok(await claim());
    assert.equal(result.state,'scheduled');assert.equal(result.member,false);
    assert.equal(row().home,next.room);assert.equal(row().member_until,until);
    assert.equal(metadata().starts_at,dates.starts_at);assert.equal(metadata().latest_start,dates.latest_start);
    assert.equal(kept(),undefined);
  });

  for(const type of ['subscription','pass'])for(const state of ['active','expired','refunded'])
    test(kind+' deletion drops every account link and restores '+state+' '+type,async t=>{
      t.mock.timers.enable({apis:['Date'],now:Date.parse(passStart)});
      const {api,pass,token,room,who,tx,now,send,row,metadata,notify,calls,record,account}=await fixture(t,kind);
      const db=api.db;
      if(type==='pass')pass();
      tx.purchaseDate=now-(state==='expired'?12:3)*day;
      if(state==='expired'){record.status=2;tx.expiresDate=now-day}
      if(state==='refunded')tx.revocationDate=now;
      const original=await ok(await send());
      assert.equal(original.state,state);
      const first=metadata(),until=row().member_until;
      const {store_ref,apple_token_hash}=db.prepare('SELECT store_ref,apple_token_hash FROM atlas_travelers WHERE home=?').get(room);
      assert.ok(store_ref&&apple_token_hash);
      const proof=signed(tx);
      await ok(await api.sync('delete',{token}));
      assert.equal(row(),undefined);assert.equal(metadata(),undefined);
      const gone=[room,token,await digest(token),store_ref,who.appAccountToken,apple_token_hash,proof];
      for(const {name} of db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all()){
        const data=JSON.stringify(db.prepare('SELECT * FROM "'+name+'"').all()).toLowerCase();
        for(const secret of gone)assert.ok(!data.includes(secret.toLowerCase()),name+' retained account material');
      }
      const orphan=db.prepare('SELECT * FROM atlas_apple_passes').all();
      if(type==='subscription')assert.deepEqual(orphan,[]);
      else{
        assert.equal(orphan.length,1);
        assert.deepEqual({...orphan[0]},{purchase_id:first.purchase_id,starts_at:first.starts_at,duration_ms:9*day,
          latest_start:first.latest_start,settlement:state==='expired'?'consumed':state==='refunded'?'refunded':'owned'});
      }
      const before=calls.length;await ok(await notify());assert.equal(calls.length,before);
      const next=await api.accountFor('new@example.org');
      assert.notEqual(next.room,room);
      api.env.ATLAS_APPLE_PASS_DAYS='{"trip":28}';
      if(type==='pass')delete tx.revocationDate; // A stale "owned" answer cannot reset a terminal pass.
      tx.signedDate++;
      const result=await ok(await send({token:next.token,action:'restore',signedTransactionInfo:proof,
        ...type==='pass'?{startDate:new Date(now+4*day).toISOString().slice(0,10)}:{}}));
      assert.equal(row().home,next.room);assert.equal(result.state,state);
      assert.equal(result.member,state==='active');
      const refund=await account(next.token);
      assert.notEqual(refund.appAccountToken,who.appAccountToken);
      assert.deepEqual(refund.refundHashes,state==='active'?[await digest('apple\0'+tx.transactionId)]:[]);
      if(type==='pass'){
        assert.equal(metadata().starts_at,first.starts_at);
        assert.equal(metadata().duration_ms,first.duration_ms);
        assert.equal(metadata().latest_start,first.latest_start);
        assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_apple_passes').get().n,0);
        if(state==='active'){
          assert.equal(result.memberUntil,until);
          assert.equal(result.memberUntil-now,6*day);
          t.mock.timers.tick(7*day);
          const fresh=await api.accountFor('new@example.org');
          await ok(await api.sync('delete',{token:fresh.token}));
          const again=await api.accountFor('another@example.org');
          assert.equal((await ok(await send({token:again.token,action:'restore'}))).state,'expired');
        }
      }
      if(state==='active'&&type==='subscription'){
        record.latest={...tx,transactionId:'12346',purchaseDate:now,expiresDate:now+8*day,signedDate:now+5};
        await ok(await notify({},'DID_RENEW'));
        assert.equal(row().member_until,now+8*day);assert.equal(row().home,next.room);
        record.latest.revocationDate=now;record.latest.signedDate++;
        await ok(await notify());
        assert.equal(row().home,next.room);assert.equal(row().state,'refunded');
      }
    });

  for(const type of ['pass','subscription'])test(kind+' ten different '+type+' claimants get one owner and nine conflicts',async t=>{
    const {api,pass,send,token,metadata,row,tx,notify}=await fixture(t,kind);
    if(type==='pass')pass();
    await ok(await send());
    const original=metadata();
    await ok(await api.sync('delete',{token}));
    const users=await Promise.all(Array.from({length:10},async()=>{
      const token=crypto.randomUUID().replaceAll('-','').repeat(2),home=crypto.randomUUID();
      api.db.prepare('INSERT INTO atlas_travelers(digest,home,room) VALUES(?,?,?)').run(await digest(token),home,home);
      api.db.prepare("INSERT INTO atlas_identities(identity,home,provider) VALUES(?,?,'email')").run(crypto.randomUUID(),home);
      return {token,home};
    }));
    const responses=await Promise.all(users.map(({token},i)=>send({token,action:i%2?'verify':'restore'})));
    assert.deepEqual(responses.map(r=>r.status).sort(),[200,...Array(9).fill(409)]);
    for(const r of responses)if(r.status===409)assert.equal((await r.json()).code,'purchase_conflict');
    const winner=users[responses.findIndex(r=>r.status===200)];
    assert.equal(row().home,winner.home);assert.equal(metadata().starts_at,original.starts_at);
    for(const [table,n] of [['atlas_entitlements',1],['atlas_storekit',1],['atlas_apple_passes',0]])
      assert.equal(api.db.prepare('SELECT COUNT(*) n FROM '+table).get().n,n);
    tx.revocationDate=fixtureNow();tx.signedDate++;
    await ok(await notify());assert.equal(row().state,'refunded');assert.equal(row().home,winner.home);
  });

  test(kind+' server pass dates use the original purchase, freeze duration, reschedule and refund',async t=>{
    const {api,now,pass,send,notify,info,row,metadata}=await fixture(t,kind);
    const tx=pass(),dayAt=n=>new Date(now+n*day+8*3600000).toISOString().slice(0,10);
    assert.equal((await send({startDate:dayAt(40)})).status,400);
    const result=await ok(await send({startDate:dayAt(3)}));
    assert.equal(result.state,'scheduled');assert.ok(!result.member);assert.equal(result.passes[0].store,'apple');
    const first=metadata();
    assert.equal((await ok(await api.sync('prepareDelete',await api.accountFor('one@example.org')))).applePass,true);
    assert.equal(row().member_until,first.starts_at+9*day);
    api.env.ATLAS_APPLE_PASS_DAYS='{"trip":17}';
    tx.signedDate++;await ok(await send({action:'restore'}));
    assert.equal(metadata().duration_ms,9*day);
    const data={action:'schedule',transactionId:undefined,product:'trip',startsAt:first.starts_at,startDate:dayAt(1)};
    await ok(await send(data));
    assert.equal((await send(data)).status,400);
    assert.equal(row().member_until,metadata().starts_at+9*day);
    await ok(await send({...data,startsAt:metadata().starts_at,startDate:dayAt(0)}));
    assert.equal((await info()).member,true);
    tx.revocationDate=now;tx.signedDate++;await ok(await notify());
    assert.equal((await info()).member,false);
    delete tx.revocationDate;tx.signedDate++;await ok(await send());assert.equal(row().state,'refunded');
  });

  test(kind+' an ended non-renewing pass cannot restart on restore',async t=>{
    const {pass,now,send}=await fixture(t,kind);
    pass().purchaseDate=now-11*day;
    const result=await ok(await send({action:'restore'}));
    assert.equal(result.state,'expired');assert.equal(result.member,false);
  });

  test(kind+' sandbox requires the exact flag and 4040010, counts separately and keeps the daily cap',async t=>{
    const {api,token,room,tx,record,send,calls,info,metadata}=await fixture(t,kind);
    tx.environment='Sandbox';record.error=4040010;
    for(const value of [undefined,'0','true',1]){
      api.env.ATLAS_APPLE_ALLOW_SANDBOX=value;
      assert.equal((await send()).status,503);
    }
    assert.ok(calls.every(url=>url.startsWith(prod)));
    api.env.ATLAS_APPLE_ALLOW_SANDBOX='1';
    assert.ok((await ok(await send())).member);
    assert.deepEqual(calls.slice(-3),[prod+'/inApps/v1/transactions/12345',sand+'/inApps/v1/transactions/12345',sand+'/inApps/v1/subscriptions/12345']);
    assert.equal(metadata().sandbox,1);
    api.env.ATLAS_ADMIN_KEY='testing-only-'.repeat(4);
    const metrics=(await api.admin()).operations;
    assert.equal(metrics.sandboxPurchases,1);assert.equal(metrics.sandboxMembers,1);assert.equal(metrics.days[0].members,0);
    api.db.prepare('UPDATE atlas_travelers SET answered_today=3,question_day=? WHERE home=?').run(Math.floor(fixtureNow()/day)*day,room);
    const limit=await api.ask(token);assert.equal(limit.status,429);assert.equal((await limit.json()).code,'fair_use');
    api.env.ATLAS_APPLE_ALLOW_SANDBOX='0';assert.equal((await info()).member,false);
  });

  test(kind+' Apple outage, redirects and non-transaction errors preserve access with retryable notification errors',async t=>{
    const {api,record,calls,send,notify,row}=await fixture(t,kind);
    await ok(await send());const saved=row();
    record.error=4040010;assert.equal((await notify()).status,503);
    api.env.ATLAS_APPLE_ALLOW_SANDBOX='1';
    for(const code of [4040001,4290000,5000000,5000001,4010000,3020000]){
      record.error=code;assert.equal((await notify()).status,503);
    }
    record.error=4000006;assert.equal((await send()).status,400);
    assert.equal((await send({},{provider:async()=>{throw Error('offline')}})).status,503);
    assert.deepEqual(row(),saved);assert.ok(calls.every(url=>url.startsWith(prod)));
    let res;
    for(let i=0;i<61;i++)res=await notify({},'TEST');
    assert.equal(res.status,429);
  });

  test(kind+' one membership across stores and the web address is optional and App Store only',async t=>{
    const {api,token,info,send,tx,notify}=await fixture(t,kind);
    assert.equal((await info()).appStoreURL,undefined);
    api.env.ATLAS_APP_STORE_URL='https://apps.apple.com.example/app/id123';
    assert.equal((await info()).appStoreURL,undefined);
    api.env.ATLAS_APP_STORE_URL='https://apps.apple.com/app/id123';
    assert.equal((await info()).appStoreURL,api.env.ATLAS_APP_STORE_URL);
    await ok(await api.purchase(token));await ok(await send());
    const both=await info();
    assert.ok(both.member&&both.playSubscription&&both.playBilling);
    assert.deepEqual(both.subscriptionStores,['play','apple']);
    tx.revocationDate=fixtureNow();tx.signedDate++;await ok(await notify());
    assert.equal((await info()).member,true);
    assert.deepEqual((await info()).subscriptionStores,['play']);
  });
}
