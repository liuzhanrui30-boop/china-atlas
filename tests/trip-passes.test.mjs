import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ok,path,playFixture} from './play-fixture.mjs';

const day=86400000,base=Date.UTC(2030,3,2,8,25),length=9;
const date=n=>new Date(base+n*day).toISOString().slice(0,10);
const start=n=>Date.parse(date(n)+'T00:00:00+08:00');
const id=()=>crypto.randomUUID();
const product='fixture.'+id();
const record=(account,patch={})=>({
  productLineItem:[{productId:product,productOfferDetails:{quantity:1,consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}],
  purchaseStateContext:{purchaseState:'PURCHASED'},acknowledgementState:'ACKNOWLEDGEMENT_STATE_PENDING',
  obfuscatedExternalAccountId:account,orderId:'GPA.1111-2222-3333-44444',
  purchaseCompletionTime:new Date(base).toISOString(),...patch
});
const acknowledged={acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED'};

async function fixture(t,kind){
  t.mock.timers.enable({apis:['Date'],now:base});
  const api=playFixture(t,kind);
  const {state,env,accountFor,purchase,sync,envelope,send,db}=api;
  env.ATLAS_PLAY_PASS_DAYS=JSON.stringify({[product]:length});
  const owner=await accountFor('pass@example.org');
  const {token}=owner;
  const account=()=>send(path,{action:'account',token});
  const {obfuscatedAccountId:accountId}=await ok(await account());
  state.custom=record(accountId);
  const buy=(fields={})=>purchase(token,{type:'pass',...fields});
  const schedule=(startsAt,startDate,who=token)=>send(path,{action:'schedule',token:who,product,startsAt,startDate});
  const notice=(voided=false)=>envelope(0,{subscriptionNotification:undefined,...voided?
    {voidedPurchaseNotification:{purchaseToken:state.token,productType:2,refundType:1}}:
    {oneTimeProductNotification:{purchaseToken:state.token,notificationType:1,sku:'untrusted'}}});
  const info=async(who=token)=>ok(await api.status(who));
  const review=()=>sync('prepareDelete',{token}).then(ok);
  const timing=()=>db.prepare('SELECT * FROM atlas_play_passes').all();
  return {...api,buy,account,owner,accountId,token,info,schedule,notice,review,timing};
}

for(const kind of ['local','worker']){
  test(kind+' independent catalogues, bounded start dates and strict receipt checks',async t=>{
    const {account,env,buy,state,accountId,calls,timing}=await fixture(t,kind);
    const mixed=await ok(await account());
    assert.equal(mixed.today,date(0));assert.equal(mixed.latestDate,date(180));
    assert.equal(mixed.supportedProducts[0].type,'pass');
    assert.equal(mixed.supportedProducts.at(-1).type,'subscription');
    env.ATLAS_PLAY_PRODUCT_IDS='';
    env.ATLAS_PLAY_MAX_START_DAYS='12';
    assert.deepEqual((await ok(await account())).supportedProducts,[{product,type:'pass',days:length}]);
    assert.equal((await ok(await account())).latestDate,date(12));
    const original=env.ATLAS_PLAY_PASS_DAYS;
    for(const value of ['','{}','[1]','invalid',JSON.stringify({[product]:0}),JSON.stringify({[product]:1.5})]){
      env.ATLAS_PLAY_PASS_DAYS=value;
      assert.equal((await account()).status,503);
    }
    env.ATLAS_PLAY_PASS_DAYS=original;
    env.ATLAS_PLAY_PRODUCT_IDS=product;
    assert.equal((await account()).status,503);
    env.ATLAS_PLAY_PRODUCT_IDS='';
    for(const startDate of [date(-1),date(13),'2030-02-30',base,null]){
      const r=await buy({startDate,language:'zh'});
      assert.equal(r.status,400);assert.equal((await r.json()).error,'请选择允许范围内的日期。');
    }
    for(const [patch,status] of [[{packageName:'untrusted'},400],[{productLineItem:[{productId:'unlisted'}]},400],
      [{obfuscatedExternalAccountId:'a'.repeat(64)},409],[{purchaseCompletionTime:undefined},503],
      [{purchaseStateContext:{purchaseState:'UNSPECIFIED'}},503],[{acknowledgementState:'UNKNOWN'},503]]){
      state.custom=record(accountId,patch);
      assert.equal((await buy()).status,status);
    }
    state.custom=record(accountId,{testPurchaseContext:{}});
    for(const value of [undefined,'0',1,'true',' 1']){
      env.ATLAS_PLAY_ALLOW_TEST_PURCHASES=value;
      assert.equal((await buy()).status,400);
    }
    assert.equal(calls.ack,0);assert.deepEqual(timing(),[]);
    env.ATLAS_PLAY_ALLOW_TEST_PURCHASES='1';
    assert.equal((await ok(await buy({startDate:date(12)}))).state,'scheduled');
    assert.equal(calls.ack,1);
  });

  test(kind+' default uses completion, failed acknowledgement grants nothing, replay never extends access',async t=>{
    const {buy,token,info,state,env,calls,timing,db,ask,send,purchaseToken}=await fixture(t,kind);
    t.mock.timers.tick(day);
    state.ackStatus=503;
    assert.equal((await buy()).status,503);
    assert.equal((await info()).member,false);
    state.ackStatus=204;
    const active=await ok(await buy({action:'restore'}));
    assert.equal(active.memberUntil,base+length*day);
    assert.equal(active.passes[0].startsAt,base);
    assert.equal(active.passes[0].state,'active');
    Object.assign(state.custom,acknowledged);
    env.ATLAS_PLAY_PASS_DAYS=JSON.stringify({[product]:length+2});
    assert.equal((await ok(await buy({startDate:date(10)}))).memberUntil,active.memberUntil);
    assert.equal(calls.ack,2);assert.equal(calls.consume,undefined);
    assert.equal((await ask(token)).status,200);
    assert.equal((await info()).freeQuestionsLeft,5);
    assert.equal(timing().length,1);
    assert.ok(!JSON.stringify([active,timing(),db.prepare('SELECT * FROM atlas_entitlements').all()]).includes(purchaseToken));
    for(const action of ['read','download']){
      const data=await ok(await send('/api/backup',{action,token}));
      assert.doesNotMatch(JSON.stringify(data),/membership|pass|purchase|product|memberUntil/i);
    }
  });

  test(kind+' future passes start at China midnight and only the owner can reschedule before then',async t=>{
    const {token,buy,accountFor,ask,info,state,calls,schedule,purchase,review}=await fixture(t,kind);
    const first=await ok(await buy({startDate:date(4)}));
    assert.equal(first.state,'scheduled');assert.equal(first.member,false);
    assert.equal(first.memberUntil,null);assert.equal(calls.ack,1);
    assert.deepEqual(await review(),{playMember:false,playPass:true});
    assert.equal((await ask(token)).status,200);assert.equal((await info()).freeQuestionsLeft,4);
    const other=await accountFor('other@example.org');
    assert.equal((await schedule(start(4),date(5),other.token)).status,400);
    assert.equal((await schedule(start(4),date(181))).status,400);
    assert.equal((await ok(await schedule(start(4),date(6)))).passes[0].endsAt,start(6+length));
    assert.equal((await schedule(start(4),date(9))).status,400);
    Object.assign(state.custom,acknowledged);
    const second=await accountFor('pass@example.org');
    const restored=await ok(await purchase(second.token,{action:'restore',type:'pass'}));
    assert.equal(restored.passes[0].startsAt,start(6));
    assert.equal((await ok(await buy({startDate:date(7)}))).passes[0].startsAt,start(6));
    t.mock.timers.tick(start(6)-base-1);
    assert.equal((await info()).member,false);assert.equal((await info()).nextPassChange,1);
    t.mock.timers.tick(1);
    assert.equal((await info()).member,true);
    assert.equal((await schedule(start(6),date(7))).status,400);
    assert.equal((await ask(token)).status,200);assert.equal((await info()).freeQuestionsLeft,4);
    assert.equal(calls.consume,undefined);
  });

  test(kind+' pending payments wait for completion and notifications only trigger fresh store reads',async t=>{
    const {buy,info,state,push,notice,calls,accountId,review}=await fixture(t,kind);
    state.custom=record(accountId,{purchaseStateContext:{purchaseState:'PENDING'},purchaseCompletionTime:undefined});
    const repeat=notice(),voided=notice(true);
    await ok(await push(repeat));assert.equal(calls.get,0);
    assert.equal((await ok(await buy({startDate:date(3)}))).state,'pending');
    assert.equal((await info()).member,false);assert.equal(calls.ack,0);
    assert.deepEqual(await review(),{playMember:false});
    state.custom=record(accountId);
    await ok(await push(voided));assert.equal(calls.ack,1);
    assert.equal((await info()).passes[0].startsAt,start(3));
    Object.assign(state.custom,acknowledged);
    await ok(await push(repeat));assert.equal(calls.ack,1);
    state.order={orderId:state.custom.orderId,state:'REFUNDED'};
    await ok(await push(voided));assert.equal((await info()).passes,undefined);
    state.order=undefined;
    await ok(await push(repeat));
    t.mock.timers.tick(4*day);
    assert.equal((await info()).member,false);
    assert.equal(calls.get,5);assert.equal(calls.consume,undefined);
    state.token=id();
    state.custom=record(accountId,{purchaseStateContext:{purchaseState:'CANCELLED'},purchaseCompletionTime:undefined});
    const cancelled=await ok(await buy());
    assert.equal(cancelled.member,false);assert.equal(cancelled.state,'cancelled');
    assert.equal(calls.ack,1);
  });

  test(kind+' deletion preserves only digest and timing, restore races bind once without restarting days',async t=>{
    const {owner,token,buy,accountFor,state,db,sync,purchase,timing,accountId,info}=await fixture(t,kind);
    await ok(await buy({startDate:date(5)}));
    const snapshot=timing();
    await ok(await sync('delete',owner));
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_entitlements').get().n,0);
    assert.deepEqual(timing(),snapshot);
    for(const secret of [token,owner.room,state.token,accountId])assert.ok(!JSON.stringify(snapshot).includes(secret));
    const a=await accountFor('new@example.org'),b=await accountFor('second@example.org');
    const restore=who=>purchase(who.token,{action:'restore',type:'pass'});
    assert.equal((await purchase(a.token,{type:'pass'})).status,409);
    Object.assign(state.custom,acknowledged);
    t.mock.timers.tick(6*day);
    const entered=Promise.withResolvers(),release=Promise.withResolvers();
    state.beforeRead=async()=>{entered.resolve();await release.promise};
    const winner=restore(a);
    await entered.promise;
    assert.equal((await restore(b)).status,503);
    release.resolve();
    assert.equal((await ok(await winner)).memberUntil,start(5+length));
    assert.equal((await restore(b)).status,409);
    assert.equal((await info(b.token)).member,false);
    assert.deepEqual(timing(),snapshot);
  });

  test(kind+' changing a future start to today takes effect at server time and freezes the end',async t=>{
    const {schedule,buy,info}=await fixture(t,kind);
    await ok(await buy({startDate:date(9)}));
    t.mock.timers.tick(30000);
    const result=await ok(await schedule(start(9),date(0)));
    assert.equal(result.member,true);assert.equal(result.passes[0].startsAt,base+30000);
    assert.equal(result.memberUntil,base+30000+length*day);
    assert.equal((await schedule(base+30000,date(7))).status,400);
    assert.equal((await schedule(start(9),date(7))).status,400);
    assert.equal((await info()).memberUntil,result.memberUntil);
  });

  test(kind+' a refund after deletion cannot be undone by restoring an older purchased response',async t=>{
    const {owner,buy,push,notice,state,sync,timing,accountFor,purchase,accountId}=await fixture(t,kind);
    await ok(await buy({startDate:date(4)}));
    await ok(await sync('delete',owner));
    state.custom=record(accountId,{purchaseStateContext:{purchaseState:'CANCELLED'}});
    await ok(await push(notice(true)));
    assert.equal(timing()[0].settlement,'refunded');
    const next=await accountFor('replacement@example.org');
    state.custom=record(accountId,acknowledged);
    const result=await ok(await purchase(next.token,{type:'pass',action:'restore'}));
    assert.equal(result.member,false);assert.equal(result.state,'refunded');
  });

  test(kind+' an expired deleted pass can be consumed without recreating an owner',async t=>{
    const {owner,buy,calls,state,sync,timing,accountFor,purchase,db}=await fixture(t,kind);
    await ok(await buy());
    await ok(await sync('delete',owner));
    t.mock.timers.tick(length*day);
    const next=await accountFor('replacement@example.org');
    Object.assign(state.custom,acknowledged);
    const result=await ok(await purchase(next.token,{type:'pass'}));
    assert.equal(result.member,false);assert.equal(result.state,'expired');
    assert.equal(timing()[0].settlement,'consumed');
    assert.equal(calls.consume,1);
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_entitlements').get().n,0);
  });

  test(kind+' expiry retries consumption until confirmed, allows a new purchase and ignores late deliveries',async t=>{
    const {buy,info,state,calls,push,notice,accountId,purchaseToken}=await fixture(t,kind);
    await ok(await buy());
    Object.assign(state.custom,acknowledged);
    const old=notice();
    t.mock.timers.tick(length*day-1);
    await ok(await push(old));assert.equal(calls.consume,undefined);
    t.mock.timers.tick(1);
    assert.equal((await info()).member,false);
    state.consumeStatus=503;
    assert.equal((await buy()).status,503);assert.equal(calls.consume,1);
    assert.equal((await info()).passes[0].state,'ended');
    state.consumeStatus=204;
    await ok(await push(old));assert.equal(calls.consume,2);
    assert.equal((await info()).passes,undefined);
    state.token=id();
    state.custom=record(accountId,{purchaseCompletionTime:new Date(Date.now()).toISOString()});
    const again=await ok(await buy());
    assert.equal(again.memberUntil,base+2*length*day);
    state.token=purchaseToken;state.custom=record(accountId,acknowledged);
    await ok(await push(old));assert.equal(calls.consume,2);
    assert.equal((await info()).memberUntil,again.memberUntil);
  });

  for(const passFirst of [false,true])test(kind+' keeps the later verified end with '+(passFirst?'pass':'subscription')+' first',async t=>{
    const {buy,state,info,purchase,token,review,env}=await fixture(t,kind);
    const passToken=state.token,pass=state.custom;
    const subscribe=async()=>{state.token=id();state.custom=undefined;return ok(await purchase(token))};
    const trip=async()=>{state.token=passToken;state.custom=pass;return ok(await buy())};
    if(passFirst){await trip();await subscribe()}else{await subscribe();await trip()}
    assert.equal((await info()).memberUntil,base+30*day);
    assert.deepEqual(await review(),{playMember:true,playPass:true});
    const second='fixture.'+id();
    env.ATLAS_PLAY_PASS_DAYS=JSON.stringify({[product]:length,[second]:40});
    state.token=id();state.custom={...pass,productLineItem:[{productId:second}]};
    assert.equal((await ok(await buy())).memberUntil,base+40*day);
    assert.equal((await info()).passes.length,2);
  });
}
