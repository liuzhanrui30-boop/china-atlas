import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {migrate,service} from './service-fixture.mjs';
import {ok,playFixture} from './play-fixture.mjs';
import {billingCases,billingFixture} from './play-warning-fixture.mjs';

function mailbox(api) {
  let delivered;
  api.env.ATLAS_EMAIL_SIGN_IN='1';
  api.env.ATLAS_MAILER={send:async item=>{delivered=item}};
  return async(email,token)=>{
    const fields={email,provider:'email',device:crypto.randomUUID(),token};
    const {nonce}=await ok(await api.sync('challenge',fields));
    return {...fields,nonce,code:delivered.code};
  };
}

test('the store migrations preserve part 1 accounts, trips, answered questions and entitlements',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  migrate(db,['0001_trips.sql','0008_accounts.sql']);
  db.exec(`INSERT INTO atlas_travelers(digest,home,room,revision,code,free_used)
    VALUES('digest','home','home',7,'saved trip',4);
    INSERT INTO atlas_entitlements VALUES('other-store','purchase','product','home','active',2000,1000);`);
  const traveler=db.prepare('SELECT * FROM atlas_travelers').get();
  const receipt=db.prepare('SELECT * FROM atlas_entitlements').get();
  migrate(db,['0009_store_checks.sql','0010_store_accounts.sql']);
  assert.deepEqual({...db.prepare('SELECT * FROM atlas_travelers').get()},{...traveler,store_ref:null});
  assert.deepEqual(db.prepare('SELECT * FROM atlas_entitlements').get(),receipt);
});

for(const kind of ['local','worker']){
  test(kind+' checks possible Play billing separately from current membership access',async t=>{
    const {api,token,select}=await billingFixture(t,kind);
    for(const example of billingCases){
      select(example);
      const before=await ok(await api.status(token));
      const review=await ok(await api.sync('prepareDelete',{token}));
      assert.deepEqual(review,{playMember:example.warn},JSON.stringify(example));
      assert.equal(before.member,example.access,JSON.stringify(example));
      assert.deepEqual(await ok(await api.status(token)),before);
    }
  });

  test(kind+' signOut revokes one session and signOutAll revokes only this account’s sessions',async t=>{
    const api=service(t,kind,{ATLAS_IDENTITY_SECRET:crypto.randomUUID()});
    const proof=mailbox(api);
    const login=async(email='visitor@example.org')=>ok(await api.sync('signIn',await proof(email)));
    const one=await login(),two=await login(),three=await login(),other=await login('other@example.org');
    const {room}=await ok(await api.sync('read',one));
    assert.equal((await api.sync('signOutAll',{token:'invalid',home:room})).status,401);
    assert.deepEqual(await ok(await api.sync('signOut',{...one,home:'other'})),{signedOut:true});
    assert.equal((await api.sync('read',one)).status,401);
    assert.equal((await api.status(one.token)).status,401);
    assert.equal((await api.sync('signOutAll',one)).status,401);
    for(const active of [two,three])assert.equal((await ok(await api.sync('read',active))).room,room);
    assert.deepEqual(await ok(await api.sync('signOutAll',two)),{signedOut:true});
    for(const old of [two,three])assert.equal((await api.sync('read',old)).status,401);
    assert.notEqual((await ok(await api.sync('read',other))).room,room);
    assert.equal((await ok(await api.sync('read',await login()))).room,room);
  });

  test(kind+' neither sign-out action revokes a permanent key, even after linking',async t=>{
    const api=service(t,kind,{ATLAS_IDENTITY_SECRET:crypto.randomUUID()});
    const account=await ok(await api.sync('create'));
    for(const action of ['signOut','signOutAll']){
      await ok(await api.sync(action,account));
      assert.equal((await ok(await api.sync('read',account))).room,account.room);
    }
    const proof=mailbox(api),email='linked@example.org';
    await ok(await api.sync('link',await proof(email,account.token)));
    const session=await ok(await api.sync('signIn',await proof(email)));
    await ok(await api.sync('signOut',account));
    assert.equal((await ok(await api.sync('read',session))).room,account.room);
    await ok(await api.sync('signOutAll',account));
    assert.equal((await api.sync('read',session)).status,401);
    assert.equal((await ok(await api.sync('read',account))).room,account.room);
  });

  test(kind+' web email proof never registers or signs in, expires and only permits one deletion',async t=>{
    const api=service(t,kind,{ATLAS_IDENTITY_SECRET:crypto.randomUUID()});
    const {sync,db}=api;
    assert.deepEqual(await ok(await sync('deletionMethods')),{googleClientId:null,email:false});
    const proof=mailbox(api),email='delete@example.org';
    assert.deepEqual(await ok(await sync('deletionMethods')),{googleClientId:null,email:true});
    assert.equal((await sync('prepareDelete',await proof('missing@example.org'))).status,401);
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_travelers').get().n,0);
    const session=await ok(await sync('signIn',await proof(email)));
    const other=await ok(await sync('signIn',await proof('other@example.org')));
    const attempt=await proof(email);
    assert.equal((await sync('prepareDelete',{...attempt,code:'invalid'})).status,401);
    const first=await ok(await sync('prepareDelete',attempt));
    assert.equal(first.playMember,false);
    assert.match(first.deletionToken,/^[a-f0-9]{64}$/);
    assert.equal((await sync('prepareDelete',attempt)).status,401);
    assert.equal((await sync('read',{token:first.deletionToken})).status,401);
    assert.equal((await sync('delete',{...first,...other})).status,400);
    db.exec("UPDATE atlas_challenges SET expires=0 WHERE provider='delete'");
    assert.equal((await sync('delete',first)).status,401);
    assert.equal((await sync('read',session)).status,200);
    const {deletionToken}=await ok(await sync('prepareDelete',await proof(email)));
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_sessions').get().n,2);
    const outcomes=await Promise.all([sync('delete',{deletionToken}),sync('delete',{deletionToken})]);
    assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,401]);
    assert.equal((await sync('read',session)).status,401);
    assert.equal((await sync('read',other)).status,200);
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_travelers').get().n,1);
  });

  test(kind+' a member can delete by email, restore on a new account and keep the prior free balance',async t=>{
    const api=playFixture(t,kind),email='member@example.org';
    const original=await api.accountFor(email);
    await ok(await api.ask(original.token));
    await ok(await api.purchase(original.token));
    const proof=mailbox(api);
    const verified=await ok(await api.sync('prepareDelete',await proof(email)));
    assert.equal(verified.playMember,true);
    assert.equal((await api.status(verified.deletionToken)).status,401);
    assert.deepEqual(await ok(await api.sync('delete',{deletionToken:verified.deletionToken})),{deleted:true});
    assert.equal((await api.status(original.token)).status,401);
    const another=await api.accountFor(email);
    assert.notEqual(another.room,original.room);
    assert.equal((await ok(await api.status(another.token))).member,false);
    api.state.record='acknowledged';
    const result=await ok(await api.purchase(another.token,{action:'restore'}));
    assert.equal(result.member,true);
    assert.equal(result.freeQuestionsLeft,4);
    assert.equal(api.calls.get,2);
  });

  test(kind+' Google web deletion verifies ownership with the original provider subject and a fresh nonce',async t=>{
    const {env,sync,db,jwt,provider}=playFixture(t,kind);
    const aud='web.apps.googleusercontent.com',device=crypto.randomUUID();
    env.ATLAS_GOOGLE_CLIENT_ID='mobile.apps.googleusercontent.com,'+aud;
    env.ATLAS_GOOGLE_WEB_CLIENT_ID='unknown';
    assert.equal((await ok(await sync('deletionMethods'))).googleClientId,null);
    env.ATLAS_GOOGLE_WEB_CLIENT_ID=aud;
    assert.deepEqual(await ok(await sync('deletionMethods')),{googleClientId:aud,email:false});
    const fields={provider:'google',device};
    const challenge=async()=> (await ok(await sync('challenge',fields))).nonce;
    const nonce=await challenge();
    const session=await ok(await sync('signIn',{...fields,nonce,idToken:jwt({aud,nonce})},{provider}));
    const fresh=await challenge();
    const check=claims=>sync('prepareDelete',{...fields,nonce:fresh,idToken:jwt({aud,nonce:fresh,...claims})},{provider});
    assert.equal((await check({nonce})).status,401);
    assert.equal((await check({aud:'unrelated'})).status,401);
    assert.equal((await check({sub:'another-google-user'})).status,401);
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_travelers').get().n,1);
    const last=await challenge();
    const {deletionToken}=await ok(await sync('prepareDelete',{...fields,nonce:last,idToken:jwt({aud,nonce:last})},{provider}));
    assert.deepEqual(await ok(await sync('delete',{deletionToken})),{deleted:true});
    assert.equal((await sync('read',session)).status,401);
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_sessions').get().n,0);
  });
}
