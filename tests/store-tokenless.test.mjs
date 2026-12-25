import {test} from 'node:test';
import assert from 'node:assert/strict';
import {digest} from '../server/access.mjs';
import {signed} from './store-certificates.mjs';
import {fixture,day} from './store-server-fixture.mjs';
import {ok} from './play-fixture.mjs';

for(const kind of ['local','worker']){
  for(const type of ['pass','subscription']){
    test(kind+' tokenless '+type+' needs proof and a verified owner, supports refunds and restores after deletion',async t=>{
      const {tx,api,pass,send,notify,calls,token,room,row,metadata,info,account}=await fixture(t,kind);
      if(type==='pass')pass();
      delete tx.appAccountToken;
      const guest='b'.repeat(64);
      api.db.prepare("INSERT INTO atlas_travelers(digest,home,room) VALUES(?,'guest','guest')").run(await digest(guest));
      assert.equal((await send({token:guest})).status,403);
      for(const proof of [undefined,signed(tx,'changed payload'),signed(tx,'wrong root')])
        assert.equal((await send({signedTransactionInfo:proof})).status,400);
      await ok(await notify({},'SUBSCRIBED'));
      assert.equal(calls.length,0);
      assert.equal(row(),undefined);assert.equal(metadata(),undefined);
      const first=await ok(await send());
      assert.equal(first.member,true);assert.equal(first.stored,true);
      assert.equal(row().home,room);
      const original=metadata(),until=row().member_until;
      assert.equal((await ok(await send({action:'restore'}))).member,true);
      assert.deepEqual(metadata(),original);
      const refund=[await digest('apple\0'+tx.transactionId)];
      assert.deepEqual((await account()).refundHashes,refund);
      if(type==='subscription')assert.deepEqual((await info()).subscriptionStores,['apple']);
      else assert.equal(first.passes[0].store,'apple');
      const other=await api.accountFor('second@example.org');
      for(const action of ['verify','restore']){
        const denied=await send({action,token:other.token});
        assert.equal(denied.status,409);assert.equal((await denied.json()).code,'purchase_conflict');
      }
      assert.deepEqual((await account(other.token)).refundHashes,[]);
      await ok(await api.sync('delete',{token}));
      const before=calls.length;
      await ok(await notify({},'DID_RENEW'));
      assert.equal(calls.length,before);
      assert.equal(row(),undefined);assert.equal(metadata(),undefined);
      const restored=await ok(await send({action:'restore',token:other.token}));
      assert.equal(restored.member,true);assert.equal(row().home,other.room);
      assert.equal(row().member_until,until);assert.equal(metadata().starts_at,original.starts_at);
      assert.deepEqual((await account(other.token)).refundHashes,refund);
    });

    test(kind+' simultaneous tokenless '+type+' claims commit exactly one complete binding',async t=>{
      const {api,pass,tx,token,room,send,record,metadata,row}=await fixture(t,kind);
      if(type==='pass')pass();
      delete tx.appAccountToken;
      const other=await api.accountFor('other@example.org');
      const users=[{token,room},other];
      const both=Promise.withResolvers();
      let arrived=0;
      record.wait=()=>{if(++arrived===2)both.resolve();return both.promise};
      const responses=await Promise.all(users.map(({token},i)=>send({token,action:i?'restore':'verify'})));
      assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
      const winner=responses.findIndex(r=>r.status===200);
      assert.equal((await ok(responses[winner])).stored,true);
      assert.equal((await responses[1-winner].json()).code,'purchase_conflict');
      assert.equal(row().home,users[winner].room);
      assert.equal(metadata().purchase_id,row().purchase_id);
      for(const [table,n] of [['atlas_entitlements',1],['atlas_storekit',1],['atlas_apple_passes',0]])
        assert.equal(api.db.prepare('SELECT count(*) n FROM '+table).get().n,n);
    });
  }

  for(const absent of ['first','latest'])test(kind+' checks the token on the other signed subscription transaction when missing from '+absent,async t=>{
    const {api,tx,record,now,send,notify,room,row,account}=await fixture(t,kind);
    const other=await api.accountFor('second@example.org');
    const latest=record.latest={...tx,transactionId:'12346',purchaseDate:now,signedDate:now+1,expiresDate:now+2*day};
    delete (absent==='first'?tx:latest).appAccountToken;
    // A tokenless phone copy must not override the live token in either Apple response.
    const proof=signed({...tx,appAccountToken:undefined});
    assert.equal((await send({token:other.token,signedTransactionInfo:proof})).status,409);
    assert.equal(row(),undefined);
    const result=await ok(await send({signedTransactionInfo:proof}));
    assert.equal(result.member,true);assert.equal(row().home,room);
    assert.equal(row().member_until,latest.expiresDate);
    assert.deepEqual((await account()).refundHashes,[await digest('apple\0'+latest.transactionId)]);
    record.latest={...latest,transactionId:'12347',purchaseDate:now+1,signedDate:now+2,expiresDate:now+5*day};
    delete record.latest.appAccountToken;
    await ok(await notify({},'DID_RENEW'));
    assert.equal(row().home,room);assert.equal(row().member_until,now+5*day);
    assert.equal((await send({action:'restore',token:other.token})).status,409);
  });

  test(kind+' absent is distinct from malformed or conflicting account tokens',async t=>{
    const {tx,api,record,account,send,row}=await fixture(t,kind);
    const other=await api.accountFor('other@example.org');
    const different=(await account(other.token)).appAccountToken;
    record.latest={...tx,appAccountToken:different};
    assert.equal((await send()).status,400);
    for(const value of [null,'','bad',123,false]){
      record.latest={...tx,appAccountToken:value};
      assert.equal((await send()).status,400);
    }
    delete tx.appAccountToken;
    record.latest={...tx,subscriptionGroupIdentifier:'9999'};
    assert.equal((await send()).status,400);
    assert.equal(row(),undefined);
  });
}
