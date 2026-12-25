import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {service} from './service-fixture.mjs';
import {notify,ok,path,playFixture} from './play-fixture.mjs';

const day=86400000;
const rows=db=>db.prepare('SELECT * FROM atlas_entitlements').all();
const locks=db=>db.prepare('SELECT count(*) AS n FROM atlas_store_checks').get().n;
const balance=async(api,token)=>ok(await api.status(token));

for(const kind of ['local','worker']){
  test(kind+' extended status and anonymous help report the enforced per-account question limit',async t=>{
    const api=playFixture(t,kind);
    const {token}=await api.accountFor('allowance@example.org');
    const read=async(accept,signed=false)=>ok(await api.send('/api/plan/status',undefined,{headers:{
      accept,...(signed?{authorization:'Bearer '+token}:{})}}));
    const extended='application/vnd.atlas.status+json';
    const legacy=await balance(api,token);
    assert.ok(!Object.hasOwn(legacy,'dailyQuestionLimit'));
    api.env.ATLAS_DAILY_REQUEST_LIMIT='987';
    for(const [setting,expected] of [[undefined,200],['37',37],[1,1],['0'],['-4'],['1.5'],[true],['bad'],['9007199254740992']]){
      if(setting===undefined)delete api.env.ATLAS_DAILY_QUESTION_LIMIT;
      else api.env.ATLAS_DAILY_QUESTION_LIMIT=setting;
      const publicInfo=await read('application/vnd.atlas.providers+json');
      assert.deepEqual(Object.keys(publicInfo).sort(),expected?['dailyQuestionLimit','providers']:['providers']);
      for(const result of [publicInfo,await read(extended),await read(extended,true)]){
        assert.equal(result.dailyQuestionLimit,expected);
        assert.equal(Object.hasOwn(result,'dailyQuestionLimit'),expected!==undefined);
      }
      if(expected)assert.deepEqual(await balance(api,token),legacy);
    }
    assert.equal(api.calls.get,0);
  });

  test(kind+' advertises only configured subscription products to an identified Play account',async t=>{
    const api=playFixture(t,kind);
    const {token}=await api.accountFor('products@example.org');
    api.env.ATLAS_PLAY_PRODUCT_IDS='one , two,three';
    const {supportedProducts,obfuscatedAccountId}=await ok(await api.send(path,{action:'account',token}));
    assert.match(obfuscatedAccountId,/^[0-9a-f]{64}$/);
    assert.deepEqual(supportedProducts,['one','two','three'].map(product=>({product,type:'subscription'})));
    assert.equal((await api.send(path,{action:'account',token,supportedProducts:[{product:'one',type:'pass'}]})).status,400);
    assert.equal(api.calls.get,0);
    assert.equal(api.calls.ack,0);
  });

  test(kind+' accepts licence-test receipts only with the exact server setting and keeps normal verification',async t=>{
    const api=playFixture(t,kind),{env,accountFor,state,purchase,records,calls,db}=api;
    const owner=await accountFor('tester@example.org'),other=await accountFor('other@example.org');
    const marked=record=>({...record,testPurchase:{}});
    state.custom=marked(records.active);
    const invalid=async res=>{
      assert.equal(res.status,400);
      assert.equal((await res.json()).code,'invalid_purchase');
    };
    for(const value of [undefined,'0','true',' 1','1 ',1,true]){
      if(value===undefined)delete env.ATLAS_PLAY_ALLOW_TEST_PURCHASES;
      else env.ATLAS_PLAY_ALLOW_TEST_PURCHASES=value;
      await invalid(await purchase(owner.token));
    }
    assert.equal((await purchase(owner.token,{allowTestPurchases:true})).status,400);
    assert.equal(calls.ack,0);
    assert.equal(rows(db).length,0);
    env.ATLAS_PLAY_ALLOW_TEST_PURCHASES='1';
    for(const patch of [{packageName:'another.app'},{lineItems:[{productId:'unknown'}]}]){
      state.custom=marked({...records.active,...patch});
      await invalid(await purchase(owner.token));
    }
    assert.equal(rows(db).length,0);
    state.custom=marked(records.active);
    assert.equal((await ok(await purchase(owner.token))).member,true);
    assert.equal(calls.ack,1);
    assert.equal(calls.order,1);
    assert.equal((await purchase(other.token,{action:'restore'})).status,409);
    assert.equal((await balance(api,other.token)).member,false);
    state.custom=marked(records.acknowledged);
    assert.equal((await ok(await purchase(owner.token,{action:'restore'}))).member,true);
    assert.equal(calls.ack,1);
    state.custom=marked(records.onHold);
    await ok(await api.push());
    assert.equal((await balance(api,owner.token)).member,false);
    state.custom=marked(records.renewed);
    env.ATLAS_PLAY_ALLOW_TEST_PURCHASES='0';
    await invalid(await api.push());
    await invalid(await purchase(owner.token,{action:'restore'}));
    assert.equal((await balance(api,owner.token)).member,false);
    state.custom=records.renewed;
    assert.equal((await ok(await purchase(owner.token,{action:'restore'}))).member,true);
    env.ATLAS_PLAY_ALLOW_TEST_PURCHASES='1';
    state.custom=marked(records.refunded);
    state.order=records.refundOrder;
    await ok(await api.push());
    assert.equal(rows(db)[0].state,'refunded');
    assert.equal((await balance(api,owner.token)).member,false);
  });

  test(kind+' missing Play settings give a clear bilingual response without external calls',async t=>{
    const api=service(t,kind);
    let calls=0;
    const provider=()=>{calls++;throw Error('unexpected')};
    for(const language of ['en','zh']){
      const res=await api.send(path,{purchaseToken:'example',language},{provider});
      assert.equal(res.status,503);
      assert.deepEqual(await res.json(),{code:'membership_unavailable',
        error:language==='zh'?'会员服务暂未开放。':'Membership is not available yet.'});
    }
    assert.equal((await api.send(notify,{},{provider})).status,503);
    assert.equal((await api.send(path,undefined,{provider})).status,405);
    assert.equal(calls,0);
  });

  test(kind+' verifies, binds and acknowledges once, restores from a second session and persists no purchase credential',async t=>{
    const api=playFixture(t,kind),{state,accountFor,db,purchase,calls,purchaseToken}=api;
    const a=await accountFor('owner@example.org');
    assert.equal((await api.ask(a.token)).status,200);
    state.beforeAck=async()=>{
      const [row]=rows(db);
      assert.equal(row.home,a.room);
      assert.equal(row.state,'awaiting_ack');
      assert.equal((await balance(api,a.token)).member,false);
    };
    const result=await ok(await purchase(a.token));
    assert.deepEqual(result,{state:'active',member:true,memberUntil:api.now+30*day,freeQuestionsLeft:4});
    assert.equal(calls.get,1);assert.equal(calls.ack,1);
    state.record='acknowledged';
    const second=await accountFor('owner@example.org');
    assert.notEqual(second.token,a.token);
    assert.deepEqual(await ok(await purchase(second.token,{action:'restore'})),result);
    assert.equal(calls.get,2);assert.equal(calls.ack,1);
    const stored=rows(db);
    assert.equal(stored.length,1);
    assert.equal(stored[0].store,'play');assert.equal(stored[0].product_id,'atlas.member');
    assert.equal(stored[0].purchase_id,createHash('sha256').update('play\0'+purchaseToken).digest('hex'));
    assert.equal(stored[0].home,a.room);
    assert.ok(!JSON.stringify([result,stored]).includes(purchaseToken));
    assert.equal(locks(db),0);
    await ok(await api.sync('delete',second));
    assert.equal(rows(db).length,0);
    assert.equal((await api.status(a.token)).status,401);
    await ok(await api.push());
    assert.equal(rows(db).length,0);
  });

  test(kind+' a signed Play account ID can move only after deletion and a fresh successful restore',async t=>{
    const api=playFixture(t,kind),{db,sync,state,accountFor,purchase,records,calls}=api;
    const original=await accountFor('original@example.org');
    const other=await accountFor('other@example.org');
    const review=async account=>ok(await sync('prepareDelete',{token:account.token}));
    const accountId=async()=> (await ok(await api.send(path,{action:'account',token:original.token}))).obfuscatedAccountId;
    const id=await accountId();
    assert.equal(await accountId(),id);
    const identified=(record,owner=id)=>({...record,externalAccountIdentifiers:{obfuscatedExternalAccountId:owner}});
    state.custom=identified(records.active);
    assert.equal((await purchase(other.token,{action:'restore'})).status,409);
    await ok(await purchase(original.token));
    assert.deepEqual(await review(original),{playMember:true});
    assert.deepEqual(await review(other),{playMember:false});
    assert.equal((await purchase(other.token,{action:'restore'})).status,409);
    await ok(await sync('delete',original));
    assert.equal(rows(db).length,0);
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_travelers WHERE store_ref IS NOT NULL').get().n,0);
    const next=await accountFor('new@example.org');
    const restore=account=>purchase(account.token,{action:'restore'});
    state.custom=identified(records.acknowledged,'f'.repeat(64));
    assert.equal((await restore(next)).status,409);
    state.custom=identified(records.acknowledged);
    assert.equal((await purchase(next.token)).status,409);
    state.readStatus=503;
    assert.equal((await restore(next)).status,503);
    assert.equal(rows(db).length,0);
    assert.equal((await balance(api,next.token)).member,false);
    state.readStatus=200;
    const before=calls.get;
    const started=Promise.withResolvers(),release=Promise.withResolvers();
    state.beforeRead=async()=>{started.resolve();await release.promise};
    const restoring=restore(next);
    await started.promise;
    assert.equal((await restore(other)).status,503);
    release.resolve();
    assert.equal((await ok(await restoring)).member,true);
    state.beforeRead=undefined;
    assert.equal(calls.get,before+1);
    assert.equal((await restore(other)).status,409);
    assert.equal(rows(db).length,1);
    assert.equal(rows(db)[0].home,next.room);
    assert.equal((await balance(api,other.token)).member,false);
    assert.equal((await api.status(original.token)).status,401);
    assert.equal((await review(next)).playMember,true);
    state.custom=identified(records.renewed);
    await ok(await api.push());
    assert.equal((await balance(api,next.token)).memberUntil,api.now+60*day);
    state.custom=identified(records.expired);
    await ok(await api.push());
    assert.equal((await review(next)).playMember,false);
    assert.equal(calls.ack,1);
  });

  test(kind+' a purchase without a Play account ID also restores to just one account after deletion',async t=>{
    const api=playFixture(t,kind),{sync,purchase,state,accountFor,db}=api;
    const old=await accountFor('same@example.org');
    await ok(await purchase(old.token));
    await ok(await sync('delete',old));
    const replacement=await accountFor('same@example.org');
    assert.notEqual(replacement.room,old.room);
    state.record='acknowledged';
    assert.equal((await ok(await purchase(replacement.token,{action:'restore'}))).member,true);
    const third=await accountFor('third@example.org');
    assert.equal((await purchase(third.token,{action:'restore'})).status,409);
    assert.deepEqual(rows(db).map(row=>row.home),[replacement.room]);
  });

  test(kind+' notification types never grant or revoke access without a fresh store answer',async t=>{
    const api=playFixture(t,kind),{state,accountFor,purchase,db,envelope,push,calls,now}=api;
    const {token}=await accountFor('state@example.org');
    state.record='pending';
    assert.deepEqual(await ok(await purchase(token)),{state:'pending',member:false,memberUntil:null,freeQuestionsLeft:5});
    assert.equal(calls.ack,0);
    const redelivery=envelope(12);
    let reads=1;
    for(const [record,type,expected,days] of [
      ['active',12,'active',30],['renewed',12,'active',60],['grace',6,'grace',3],
      ['onHold',2,'on_hold',null],['cancelled',3,'cancelled',8],['ended',3,'expired',null],
      ['paused',10,'paused',null],['expired',2,'expired',null],['renewed',13,'active',60],
      ['revoked',12,'expired',null],['pendingCancelled',20,'expired',null]
    ]){
      state.record=record;
      const notice=type===12?redelivery:envelope(type);
      assert.deepEqual(await ok(await push(notice)),{received:true});
      assert.equal(calls.get,++reads,record);
      assert.equal(rows(db)[0].state,expected);
      const info=await balance(api,token);
      assert.equal(info.member,days!==null,record);
      assert.equal(info.memberUntil,days===null?null:now+days*day,record);
    }
    assert.equal(calls.ack,1);
    const voided=envelope(0,{subscriptionNotification:undefined,
      voidedPurchaseNotification:{purchaseToken:state.token,productType:1,refundType:1,orderId:'untrusted'}});
    state.record='acknowledged';
    await ok(await push(voided));
    assert.equal((await balance(api,token)).member,true);
    state.record='refunded';
    await ok(await push(voided));
    assert.equal(calls.get,reads+2);
    assert.equal((await balance(api,token)).member,false);
    assert.equal(rows(db)[0].state,'refunded');
    assert.equal((await ok(await purchase(token,{action:'restore'}))).member,false);
    assert.equal(calls.ack,1);
  });

  test(kind+' rejects forged, wrong-package, wrong-product and wrong-owner purchases without acknowledgement',async t=>{
    const api=playFixture(t,kind),{accountFor,purchase,db,calls,state,records}=api;
    const key=await ok(await api.sync('create'));
    assert.equal((await purchase(key.token)).status,403);
    assert.equal((await purchase('invalid')).status,401);
    const a=await accountFor('first@example.org'),b=await accountFor('second@example.org');
    for(const extra of [{member:true},{purchaseToken:''},{state:'active'},{memberUntil:Date.now()+day},
      {packageName:'elsewhere'},{home:a.room},{productId:'member'},{action:'refund'}]){
      assert.equal((await purchase(a.token,extra)).status,400);
    }
    assert.equal(calls.oauth,0);
    for(const record of ['forged','otherPackage']){
      state.record=record;
      const bad=await purchase(a.token);
      assert.equal(bad.status,400);
      assert.deepEqual(await bad.json(),{code:'invalid_purchase',error:'This purchase could not be verified.'});
    }
    for(const patch of [{packageName:'another.app'},{lineItems:[{productId:'unlisted'}]},{testPurchase:{}}]){
      state.custom={...records.active,...patch};
      assert.equal((await purchase(a.token)).status,400);
    }
    assert.equal(rows(db).length,0);assert.equal(calls.ack,0);
    const {obfuscatedAccountId}=await ok(await api.send(path,{token:a.token,action:'account'}));
    assert.match(obfuscatedAccountId,/^[0-9a-f]{64}$/);
    assert.notEqual(obfuscatedAccountId,a.token);
    state.custom={...records.active,externalAccountIdentifiers:{obfuscatedExternalAccountId:obfuscatedAccountId}};
    assert.equal((await purchase(b.token)).status,409);
    assert.equal(rows(db).length,0);
    await ok(await purchase(a.token));
    const before=calls.get;
    const conflict=await purchase(b.token,{action:'restore'});
    assert.equal(conflict.status,409);
    assert.equal((await conflict.json()).code,'purchase_conflict');
    assert.equal(calls.get,before);assert.equal(calls.ack,1);
    assert.equal((await balance(api,b.token)).member,false);
    assert.equal(rows(db)[0].home,a.room);
  });

  test(kind+' authenticates the Pub/Sub push identity, audience and subscription before any publisher request',async t=>{
    const api=playFixture(t,kind),{state,accountFor,purchase,envelope,push,jwt,calls,env}=api;
    const a=await accountFor('push@example.org');
    await ok(await purchase(a.token));
    state.record='expired';
    const notice=envelope(13);
    const parts=jwt().split('.');
    parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);
    for(const auth of ['',a.token,'Bearer '+a.token,'Bearer '+parts.join('.'),'Bearer '+jwt({iss:'https://example.org'}),
      'Bearer '+jwt({aud:'some-other-audience'}),'Bearer '+jwt({aud:[env.ATLAS_PLAY_PUSH_AUDIENCE]}),
      'Bearer '+jwt({email:'other@atlas-test.iam.gserviceaccount.com'}),'Bearer '+jwt({email_verified:false}),
      'Bearer '+jwt({email_verified:'true'}),'Bearer '+jwt({exp:1}),'Bearer '+jwt({iat:undefined}),
      'Bearer '+jwt({sub:''}),'Bearer '+jwt({},{kid:'other'}),'Bearer '+jwt({},{alg:'none'})]){
      assert.equal((await push(notice,auth)).status,401);
    }
    assert.equal((await push({...notice,subscription:'projects/other/subscriptions/wrong'})).status,403);
    assert.equal((await push(envelope(2,{packageName:'another.app'}))).status,400);
    assert.equal((await push({...notice,message:{data:'invalid!'}})).status,400);
    assert.equal((await push(envelope(2,{subscriptionNotification:undefined,testNotification:{version:'1.0'}}))).status,200);
    assert.equal(calls.get,1);assert.equal(calls.oauth,1);
    assert.equal((await balance(api,a.token)).member,true);
    await ok(await push(notice));
    assert.equal(calls.get,2);
    assert.equal((await balance(api,a.token)).member,false);
    env.ATLAS_PLAY_PUSH_EMAIL='';
    assert.equal((await push(notice)).status,503);
    assert.equal(calls.get,2);
  });

  test(kind+' unavailable OAuth, malformed records and acknowledgement failures cannot grant access',async t=>{
    const api=playFixture(t,kind),{state,accountFor,purchase,db,records,calls}=api;
    const {token}=await accountFor('retry@example.org');
    for(const field of ['oauthStatus','readStatus','orderStatus']){
      state[field]=503;
      assert.equal((await purchase(token)).status,503);
      state[field]=200;
    }
    for(const patch of [{subscriptionState:'SUBSCRIPTION_STATE_UNKNOWN'},{acknowledgementState:'unknown'},
      {lineItems:[{productId:'atlas.member',expiryTime:'tomorrow'}]},{lineItems:null}]){
      state.custom={...records.active,...patch};
      assert.equal((await purchase(token)).status,503);
    }
    state.custom=undefined;
    state.order={orderId:'other-order',state:'PROCESSED'};
    assert.equal((await purchase(token)).status,503);
    state.order=undefined;
    assert.equal(rows(db).length,0);assert.equal(calls.ack,0);
    state.ackStatus=503;
    assert.equal((await purchase(token)).status,503);
    assert.equal((await balance(api,token)).member,false);
    assert.equal(rows(db)[0].state,'awaiting_ack');
    state.ackStatus=204;
    assert.equal((await ok(await purchase(token,{action:'restore'}))).member,true);
    state.readStatus=503;
    assert.equal((await api.push()).status,503);
    assert.equal((await balance(api,token)).member,true);
    assert.equal(locks(db),0);
  });

  test(kind+' incomplete server settings disable verification even for signed-in clients',async t=>{
    const {env,accountFor,purchase,calls,db}=playFixture(t,kind);
    const {token}=await accountFor('settings@example.org');
    for(const name of ['ATLAS_IDENTITY_SECRET','ATLAS_PLAY_PACKAGE_NAME','ATLAS_PLAY_PRODUCT_IDS','ATLAS_PLAY_SERVICE_ACCOUNT']){
      const setting=env[name];
      env[name]='';
      const response=await purchase(token);
      assert.equal(response.status,503);
      assert.equal((await response.json()).code,'membership_unavailable');
      env[name]=setting;
    }
    env.ATLAS_PLAY_SERVICE_ACCOUNT='{}';
    assert.equal((await purchase(token)).status,503);
    assert.equal(rows(db).length,0);
    assert.equal(calls.oauth,0);
  });

  test(kind+' a gone token loses access while an unavailable publisher leaves the verified period intact',async t=>{
    const api=playFixture(t,kind),{state,accountFor,purchase,push,db}=api;
    const {token}=await accountFor('gone@example.org');
    await ok(await purchase(token));
    for(const status of [403,429,503]){
      state.readStatus=status;
      assert.equal((await push()).status,503);
      assert.equal((await balance(api,token)).member,true);
    }
    state.readStatus=410;
    await ok(await push());
    assert.equal((await balance(api,token)).member,false);
    assert.equal(rows(db)[0].state,'expired');
    assert.equal(rows(db)[0].product_id,'atlas.member');
    assert.equal(locks(db),0);
  });

  test(kind+' late responses cannot overwrite a newer Play check or resurrect a deleted account',async t=>{
    const api=playFixture(t,kind),{state,accountFor,purchase,push,db}=api;
    const {token}=await accountFor('late@example.org');
    state.record='acknowledged';
    await ok(await purchase(token));
    state.beforeRead=async()=>{
      state.beforeRead=undefined;
      db.exec('UPDATE atlas_store_checks SET expires=0');
      state.record='expired';
      await ok(await push());
    };
    assert.equal((await purchase(token,{action:'restore'})).status,503);
    assert.equal(rows(db)[0].state,'expired');
    assert.equal((await balance(api,token)).member,false);
    state.record='active';
    state.beforeAck=async()=>{await ok(await api.sync('delete',{token}))};
    assert.equal((await purchase(token)).status,503);
    assert.equal(rows(db).length,0);
    assert.equal(locks(db),0);
  });

  test(kind+' competing claims serialize, replaced tokens cannot move accounts or restore twice',async t=>{
    const api=playFixture(t,kind),{accountFor,purchase,state,db,records,calls,purchaseToken}=api;
    const a=await accountFor('a@example.org'),b=await accountFor('b@example.org');
    const started=Promise.withResolvers(),release=Promise.withResolvers();
    state.beforeRead=async()=>{started.resolve();await release.promise};
    const first=purchase(a.token);
    await started.promise;
    assert.equal((await purchase(b.token)).status,503);
    assert.equal((await api.push()).status,503);
    release.resolve();
    await ok(await first);
    state.beforeRead=undefined;
    assert.equal((await purchase(b.token)).status,409);
    assert.equal(calls.ack,1);
    state.token=crypto.randomUUID();
    state.custom={...records.renewed,linkedPurchaseToken:purchaseToken};
    assert.equal((await purchase(b.token)).status,409);
    await ok(await purchase(a.token));
    assert.deepEqual(rows(db).map(r=>r.state).sort(),['active','replaced']);
    state.token=purchaseToken;
    state.custom=undefined;
    assert.equal((await purchase(a.token,{action:'restore'})).status,400);
    assert.equal((await balance(api,b.token)).member,false);
    assert.equal(locks(db),0);
  });

  test(kind+' paid questions leave the lifetime balance intact while fair use, cost and post-refund access stay enforced',async t=>{
    const api=playFixture(t,kind),{accountFor,purchase,state,ask,env,calls}=api;
    const {token}=await accountFor('limits@example.org');
    await ok(await ask(token));
    await ok(await purchase(token));
    for(let i=0;i<6;i++)await ok(await ask(token));
    assert.equal((await balance(api,token)).freeQuestionsLeft,4);
    env.ATLAS_DAILY_QUESTION_LIMIT=7;
    const extended=await ok(await api.send('/api/plan/status',undefined,{headers:{
      accept:'application/vnd.atlas.status+json',authorization:'Bearer '+token}}));
    assert.equal(extended.dailyQuestionLimit,7);
    assert.equal((await (await ask(token)).json()).code,'fair_use');
    env.ATLAS_DAILY_QUESTION_LIMIT=200;
    env.ATLAS_DAILY_REQUEST_LIMIT=7;
    assert.equal((await (await ask(token)).json()).code,'service_limit');
    assert.equal(calls.model,7);
    env.ATLAS_DAILY_REQUEST_LIMIT=100;
    state.record='refunded';
    await ok(await api.push());
    for(let i=0;i<4;i++)await ok(await ask(token));
    assert.equal((await (await ask(token)).json()).code,'free_limit');
    state.record='renewed';
    await ok(await api.push());
    await ok(await ask(token));
    assert.equal((await balance(api,token)).freeQuestionsLeft,0);
    state.record='expired';
    await ok(await api.push());
    assert.equal((await (await ask(token)).json()).code,'free_limit');
  });
}

for(const kind of ['local','worker'])test(kind+' only the extended status advertises configured Play sales and the current subscription',async t=>{
  const api=playFixture(t,kind);
  const {token,room}=await api.accountFor('status@example.org');
  const status=async(token)=>ok(await api.send('/api/plan/status',undefined,{headers:{
    accept:'application/vnd.atlas.status+json',...(token?{authorization:'Bearer '+token}:{})}}));
  const initial=await status();
  assert.equal(initial.playBilling,true);
  assert.equal(initial.playPasses,false);
  assert.equal(initial.playSubscription,undefined);
  assert.equal((await status(token)).playSubscription,false);
  assert.equal((await balance(api,token)).playBilling,undefined);
  api.env.ATLAS_PLAY_PRODUCT_IDS='';
  assert.equal((await status(token)).playBilling,false);
  api.env.ATLAS_PLAY_PASS_DAYS='{"week":7}';
  const passes=await status(token);
  assert.equal(passes.playBilling,true);
  assert.equal(passes.playPasses,true);
  assert.doesNotMatch(JSON.stringify(passes),/week|supportedProducts|obfuscatedAccountId|private_key|client_email/);
  api.env.ATLAS_PLAY_SERVICE_ACCOUNT='{}';
  api.db.prepare('INSERT INTO atlas_entitlements VALUES(?,?,?,?,?,?,?)').run('play','paused','sample',room,'paused',0,Date.now());
  const held=await status(token);
  assert.equal(held.playBilling,false);
  assert.equal(held.playSubscription,true);
  assert.equal(held.member,false);
  assert.equal(api.calls.get,0);
});
