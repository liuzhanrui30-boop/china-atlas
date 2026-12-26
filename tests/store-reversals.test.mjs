import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fixture,day} from './store-server-fixture.mjs';
import {ok} from './play-fixture.mjs';
import {passStart} from './browser-clock.mjs';
import {digest} from '../server/access.mjs';

// Hold a fully signed response, not the request. Changing the next fixture
// must not change the answer already on its way to this delivery.
async function inFlight({provider,send},type){
  const sent=Promise.withResolvers(),resume=Promise.withResolvers();
  const response=send({},{provider:async(url,options)=>{
    const answer=await provider(url,options);
    if(url.includes(type==='pass'?'/transactions/':'/subscriptions/')){
      sent.resolve();
      await resume.promise;
    }
    return answer;
  }});
  await sent.promise;
  return async()=>{resume.resolve();return ok(await response)};
}

for(const kind of ['local','worker']){
  for(const foreignKeys of ['OFF','ON'])test(kind+' delete, restore and delete an Apple pass again with foreign keys '+foreignKeys,async t=>{
    const {api,token,pass,send,notify,metadata,row,now}=await fixture(t,kind);
    const {db}=api,tx=pass();
    db.exec('PRAGMA foreign_keys='+foreignKeys);
    assert.equal(db.prepare('PRAGMA foreign_keys').get().foreign_keys,Number(foreignKeys==='ON'));
    const updates=()=>db.prepare('SELECT * FROM atlas_apple_pass_updates').all().map(r=>({...r}));
    await ok(await send());
    const {purchase_id,starts_at}=metadata();
    await ok(await api.sync('delete',{token}));
    assert.deepEqual(updates(),[{purchase_id,signed_at:now}]);

    const next=await api.accountFor('restored@example.org');
    assert.equal((await ok(await send({token:next.token,action:'restore'}))).member,true);
    const afterRestore=updates();
    tx.signedDate++;
    tx.revocationDate=now;
    await ok(await notify());
    assert.equal(row().state,'refunded');
    await ok(await api.sync('delete',{token:next.token}));
    assert.deepEqual(afterRestore,[]);
    assert.equal(row(),undefined);
    assert.equal(metadata(),undefined);
    assert.deepEqual(updates(),[{purchase_id,signed_at:tx.signedDate}]);
    assert.deepEqual({...db.prepare('SELECT purchase_id,starts_at,settlement FROM atlas_apple_passes').get()},
      {purchase_id,starts_at,settlement:'refunded'});
  });

  for(const type of ['pass','subscription']){
    test(kind+' '+type+' only a newer signed Apple answer can reverse a refund',async t=>{
      const {tx,pass,send,now,metadata,row,record,info,notify,account}=await fixture(t,kind);
      if(type==='pass')pass();
      const before=await ok(await send());
      tx.revocationDate=now;tx.signedDate=now+4;
      await ok(await notify());
      const refunded=row(),timing=metadata();
      assert.equal(refunded.state,'refunded');assert.equal((await info()).member,false);
      delete tx.revocationDate;
      for(const time of [now+3,now+4]){
        tx.signedDate=time;
        await ok(await notify({},'REFUND_REVERSED'));
        assert.deepEqual(row(),refunded);assert.deepEqual(metadata(),timing);
      }
      if(type==='subscription'){
        record.renewal={environment:'Production',originalTransactionId:'12345',signedDate:now+10};
        await ok(await notify({},'REFUND_REVERSED'));
        assert.deepEqual(row(),refunded);assert.deepEqual(metadata(),timing);
        delete record.renewal;
      }
      tx.signedDate=now+5;
      // Neither a stale notification type nor the device's copy determines the result.
      await ok(await notify({},'REFUND'));
      assert.equal(row().state,'active');assert.equal(metadata().signed_at,now+5);
      assert.equal((await info()).member,true);
      assert.equal(row().member_until,before.memberUntil);
      assert.deepEqual((await account()).refundHashes,[await digest('apple\0'+tx.transactionId)]);
      const restored=row();
      await ok(await notify({},'REFUND_REVERSED'));
      assert.deepEqual(row(),restored);
      if(type==='subscription'){
        record.renewal={environment:'Production',originalTransactionId:'12345',signedDate:now+12};
        tx.signedDate=now+4;tx.revocationReason=1;
        await ok(await notify());
        assert.deepEqual(row(),restored);
        tx.signedDate=now+6;
        await ok(await notify());assert.equal(row().state,'refunded');
        delete tx.revocationReason;
        record.status=4;record.renewal.gracePeriodExpiresDate=now+day;
        await ok(await notify());assert.equal(row().state,'refunded');
        tx.signedDate++;
        await ok(await notify());assert.equal(row().state,'grace');
      }
    });

    test(kind+' '+type+' late active and late refund answers cannot overwrite a newer decision',async t=>{
      const f=await fixture(t,kind),{tx,pass,send,notify,now,metadata,row}=f;
      if(type==='pass')pass();
      tx.revocationDate=now;
      assert.equal((await ok(await send())).state,'refunded');
      delete tx.revocationDate;tx.signedDate++;
      const lateActive=await inFlight(f,type);
      tx.revocationDate=now;tx.signedDate++;
      await ok(await notify());
      assert.equal(metadata().signed_at,now+2);
      assert.equal((await lateActive()).state,'refunded');
      assert.equal(row().state,'refunded');
      tx.signedDate++;
      const lateRefund=await inFlight(f,type);
      delete tx.revocationDate;tx.signedDate++;
      await ok(await notify({},'REFUND_REVERSED'));
      assert.equal((await lateRefund()).state,'active');
      assert.equal(row().state,'active');assert.equal(metadata().signed_at,now+4);
      if(type==='pass'){
        assert.equal(metadata().starts_at,tx.purchaseDate);
        assert.equal(row().member_until,tx.purchaseDate+9*day);
      }
    });
  }

  test(kind+' revoked subscriptions recover, upgraded transactions never recover as a refund',async t=>{
    const {tx,record,row,send,now,notify,metadata}=await fixture(t,kind);
    record.status=5;
    assert.equal((await ok(await send())).state,'revoked');
    record.status=1;
    assert.equal((await ok(await send())).state,'revoked');
    tx.signedDate++;
    assert.equal((await ok(await send({action:'restore'}))).member,true);
    tx.isUpgraded=true;tx.revocationDate=now;tx.signedDate++;
    await ok(await notify({},'DID_CHANGE_RENEWAL_PREF'));
    assert.equal(row().state,'replaced');
    delete tx.isUpgraded;delete tx.revocationDate;tx.signedDate++;
    await ok(await notify({},'REFUND_REVERSED'));
    assert.equal(row().state,'replaced');
    record.latest={...tx,transactionId:'12346',productId:'upgrade',purchaseDate:now,signedDate:now+4};
    await ok(await notify());
    assert.equal(row().product_id,'upgrade');assert.equal(row().state,'active');
    assert.equal(metadata().transaction_hash,await digest('apple\0'+'12346'));
  });

  test(kind+' old refunds without a retained signing time require a newer confirmation and keep the paid interval',async t=>{
    const {api,pass,tx,send,now,row,metadata}=await fixture(t,kind);
    pass();
    tx.purchaseDate=now-2*day;
    // Before 0021 a first lookup after refund stored zero dates and deletion
    // discarded the signing time. There is no safe version to compare yet.
    api.db.prepare("INSERT INTO atlas_apple_passes VALUES(?,0,?,0,'refunded')").run(
      await digest('apple\0'+tx.originalTransactionId),7*day);
    const first=await ok(await send({action:'restore'}));
    assert.equal(first.state,'refunded');assert.equal(first.member,false);
    assert.equal(metadata().starts_at,tx.purchaseDate);
    assert.equal((await ok(await send())).state,'refunded');
    tx.signedDate++;
    assert.equal((await ok(await send({action:'restore'}))).member,true);
    assert.equal(row().member_until,tx.purchaseDate+7*day);
    assert.equal(metadata().duration_ms,7*day);
  });

  for(const deleted of [false,true])test(kind+' refunded scheduled pass keeps its interval after reversal, deletion='+deleted,async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.parse(passStart)});
    const {api,token,now,pass,metadata,send,notify,row}=await fixture(t,kind);
    const tx=pass(),date=n=>new Date(now+n*day+8*3600000).toISOString().slice(0,10);
    await ok(await send({startDate:date(7)}));
    await ok(await send({action:'schedule',transactionId:undefined,product:'trip',startsAt:metadata().starts_at,startDate:date(3)}));
    const saved=metadata(),until=row().member_until;
    tx.revocationDate=now;tx.signedDate++;
    await ok(await notify());assert.equal(row().state,'refunded');
    let owner=token;
    if(deleted){
      await ok(await api.sync('delete',{token}));
      assert.equal(row(),undefined);assert.equal(metadata(),undefined);
      owner=(await api.accountFor('new@example.org')).token;
      delete tx.revocationDate;
      tx.signedDate--;
      const stale=await send({token:owner,action:'restore'});
      assert.equal(stale.status,503);assert.equal((await stale.json()).code,'store_retry');
      assert.equal(row(),undefined);
      tx.signedDate++;
    }
    api.env.ATLAS_APPLE_PASS_DAYS='{"trip":21}';
    delete tx.revocationDate;tx.signedDate++;
    const restored=await ok(await send({token:owner,action:'restore',startDate:date(15)}));
    assert.equal(restored.state,'scheduled');assert.equal(restored.member,false);
    assert.equal(row().member_until,until);
    for(const k of ['starts_at','latest_start','duration_ms'])assert.equal(metadata()[k],saved[k]);
    assert.equal(api.db.prepare('SELECT count(*) n FROM atlas_apple_pass_updates').get().n,0);
    t.mock.timers.tick(14*day);
    tx.revocationDate=now;tx.signedDate++;
    await ok(await notify());delete tx.revocationDate;tx.signedDate++;
    await ok(await notify({},'REFUND_REVERSED'));
    assert.equal(row().state,'expired');assert.equal(metadata().starts_at,saved.starts_at);
    assert.equal(row().member_until,until);
  });
}
