import {browserStart,fixtureNow} from './browser-clock.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {appleFixture,ok} from './apple-fixture.mjs';
import {columnsFor,d1Query,tableNames} from '../server/export-source.mjs';
import {workerDB} from './service-fixture.mjs';

const n=(api,table)=>api.db.prepare('SELECT COUNT(*) n FROM '+table).get().n;
const grant=api=>api.db.prepare('SELECT * FROM atlas_apple_tokens ORDER BY rowid').get();
const exchanges=api=>api.calls.filter(c=>c.kind==='token');
const revocations=api=>api.calls.filter(c=>c.kind==='revoke');
const signIn=async(api,opts)=>ok(await api.sync('signIn',await api.proof(opts)));
const assertGone=async(api,session)=>{
  assert.equal((await api.sync('read',session)).status,401);
  for(const name of ['atlas_travelers','atlas_identities','atlas_sessions','atlas_apple_sessions','atlas_apple_tokens','atlas_apple_events'])
    assert.equal(n(api,name),0,name);
};

for(const kind of ['local','worker']){
  test(kind+' accepts a two-minute Apple iat lead but refuses ten minutes and expired tokens',async t=>{
    const api=appleFixture(t,kind),now=Math.floor(fixtureNow()/1000);
    const proof=await api.proof({claims:{iat:now+120}});
    for(const claims of [{iat:now+600,exp:now+900},{iat:now-300,exp:now-1}]){
      assert.equal((await api.sync('signIn',{...proof,idToken:api.token(proof.nonce,claims)})).status,401);
    }
    await ok(await api.sync('signIn',proof));
    await ok(await api.notify(api.event('email-enabled',{claims:{iat:now+120}})));
    assert.equal((await api.notify(api.event('email-enabled',{claims:{iat:now+600}}))).status,401);
  });

  test(kind+' Apple verifies the original nonce and audience and consumes a challenge only once before exchange',async t=>{
    const api=appleFixture(t,kind),proof=await api.proof();
    for(const claims of [{nonce:'wrong'},{aud:'other.app'},{iss:'https://other.invalid'}]){
      const invalid={...proof,idToken:api.token(proof.nonce,claims)};
      assert.equal((await api.sync('signIn',invalid)).status,401);
    }
    assert.equal(exchanges(api).length,0);
    const attempts=await Promise.all([api.sync('signIn',proof),api.sync('signIn',proof)]);
    assert.deepEqual(attempts.map(r=>r.status).sort(),[200,401]);
    const session=await ok(attempts.find(r=>r.ok));
    assert.deepEqual(Object.keys(session),['token']);
    assert.equal((await api.sync('signIn',proof)).status,401);
    assert.deepEqual(exchanges(api).map(c=>c.fields.code),[proof.authorizationCode]);
    assert.equal(n(api,'atlas_apple_sessions'),1);
    const row=grant(api);
    assert.match(row.sealed,/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/);
    const archive=d1Query(workerDB(api.db));
    assert.ok(!(await tableNames(archive)).includes('atlas_apple_tokens'));
    await assert.rejects(columnsFor(archive,'atlas_apple_tokens'),/Unknown table/);
    const download=await ok(await api.send('/api/backup',{action:'download',...session}));
    assert.deepEqual(download.methods,['apple']);
    const visitor=JSON.stringify([download,await ok(await api.sync('read',session)),await ok(await api.status(session.token))]);
    assert.ok(!visitor.includes(row.sealed));
    const tables=api.db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'atlas_%'").all();
    const stored=JSON.stringify(tables.flatMap(({name})=>api.db.prepare('SELECT * FROM '+name).all()));
    for(const value of [proof.idToken,proof.authorizationCode,api.replies.token,'discard-access','person-a',exchanges(api)[0].fields.client_secret])
      assert.ok(!visitor.includes(value)&&!stored.includes(value));
    assert.deepEqual(await ok(await api.sync('delete',session)),{deleted:true});
    assert.deepEqual(revocations(api).map(c=>c.fields.token),[api.replies.token]);
    await assertGone(api,session);
  });

  test(kind+' native Google proofs use the iOS audience exclusively and never change the public web audience',async t=>{
    const api=appleFixture(t,kind),fields={provider:'google',device:crypto.randomUUID(),platform:'ios'};
    const {nonce}=await ok(await api.sync('challenge',fields));
    const login=(patch={},extra={})=>api.sync('signIn',{...fields,...extra,nonce,
      idToken:api.token(nonce,{iss:'https://accounts.google.com',aud:api.google,...patch})});
    for(const bad of [{nonce:'different'},{aud:api.env.ATLAS_GOOGLE_CLIENT_ID},{azp:'other'},{aud:[api.google,'other'],azp:api.google}])
      assert.equal((await login(bad)).status,401);
    assert.equal((await login({aud:api.env.ATLAS_GOOGLE_CLIENT_ID},{platform:undefined})).status,401);
    const session=await ok(await login());
    assert.equal((await login()).status,401);
    assert.equal(n(api,'atlas_apple_sessions'),0);
    assert.equal(exchanges(api).length,0);
    assert.equal((await ok(await api.sync('deletionMethods'))).googleClientId,api.env.ATLAS_GOOGLE_CLIENT_ID);
    delete api.env.ATLAS_GOOGLE_CLIENT_ID;
    assert.equal((await ok(await api.sync('deletionMethods'))).googleClientId,null);
    assert.equal((await api.sync('challenge',{provider:'google'})).status,503);
    delete api.env.ATLAS_GOOGLE_IOS_CLIENT_ID;
    assert.equal((await api.sync('challenge',fields)).status,503);
    await ok(await api.sync('delete',session));
    assert.equal(revocations(api).length,0);
  });

  test(kind+' Apple exchange outages, rejected single-use codes and missing keys still allow sign-in and deletion',async t=>{
    for(const issue of ['down',400,'no-code','no-key','wrong-code','wrong-subject','missing-refresh']){
      const api=appleFixture(t,kind),proof=await api.proof();
      if(issue==='no-code')delete proof.authorizationCode;
      if(issue==='no-key')delete api.env.ATLAS_APPLE_PRIVATE_KEY;
      if(issue==='wrong-code')proof.authorizationCode='different';
      if(issue==='wrong-subject')api.replies.idToken=api.token(proof.nonce,{sub:'different'});
      if(issue==='missing-refresh')delete api.replies.token;
      if(issue==='down'||issue===400)api.replies.exchange=issue;
      const session=await ok(await api.sync('signIn',proof));
      assert.equal(grant(api).sealed,null,issue);
      assert.equal((await api.sync('read',session)).status,200);
      assert.deepEqual(await ok(await api.sync('delete',session)),{deleted:true,removeAppleAccess:true});
      assert.equal(revocations(api).length,0);
      await assertGone(api,session);
    }
  });

  test(kind+' a verified Apple response binds the code when the initial proof has no code hash',async t=>{
    const api=appleFixture(t,kind),proof=await api.proof({claims:{c_hash:undefined}});
    api.replies.idToken=api.token(proof.nonce);
    const session=await ok(await api.sync('signIn',proof));
    assert.ok(grant(api).sealed);
    api.replies.exchange='down';
    const retry=await signIn(api);
    assert.equal(grant(api).sealed,null);
    assert.equal((await api.sync('read',session)).status,200);
    assert.equal((await ok(await api.sync('delete',retry))).removeAppleAccess,true);
  });

  test(kind+' deletes before requesting revocation and suppresses instructions on delayed confirmation',async t=>{
    const api=appleFixture(t,kind),session=await signIn(api);
    const started=Promise.withResolvers(),response=Promise.withResolvers();
    api.replies.revoke=()=>{started.resolve();return response.promise};
    const removing=api.sync('delete',session);
    await started.promise;
    await assertGone(api,session);
    response.resolve(new Response(null,{status:200}));
    assert.deepEqual(await ok(await removing),{deleted:true});
  });

  test(kind+' a failed, delayed or unauthenticatable revocation gives manual instructions after deletion',async t=>{
    for(const issue of ['down',503,'hang','changed-key','tampered','missing-row']){
      const api=appleFixture(t,kind),session=await signIn(api);
      if(issue==='tampered')api.db.exec("UPDATE atlas_apple_tokens SET sealed='x'||sealed");
      else if(issue==='missing-row')api.db.exec('DELETE FROM atlas_apple_tokens');
      else if(issue==='changed-key')api.env.ATLAS_IDENTITY_SECRET='changed-'.repeat(12);
      else api.replies.revoke=issue;
      const result=await ok(await api.sync('delete',session));
      assert.deepEqual(result,{deleted:true,removeAppleAccess:true},issue);
      assert.equal(revocations(api).length,['changed-key','tampered','missing-row'].includes(issue)?0:1);
      await assertGone(api,session);
    }
  });

  test(kind+' swapping sealed grants between Apple identities fails authentication and cannot revoke the other account',async t=>{
    const api=appleFixture(t,kind),a=await signIn(api);
    const first=grant(api);
    const b=await signIn(api,{claims:{sub:'person-b'}});
    assert.notEqual(first.sealed,api.db.prepare('SELECT sealed FROM atlas_apple_tokens WHERE identity<>?').get(first.identity).sealed);
    api.db.prepare('UPDATE atlas_apple_tokens SET sealed=? WHERE identity<>?').run(first.sealed,first.identity);
    assert.equal((await ok(await api.sync('delete',b))).removeAppleAccess,true);
    assert.equal(revocations(api).length,0);
    assert.equal((await api.sync('read',a)).status,200);
    await ok(await api.sync('delete',a));
    assert.equal(revocations(api).length,1);
  });

  test(kind+' web deletion proof revokes linked Apple access with or without a stored refresh token',async t=>{
    for(const revoke of [200,503,'no-token']){
      const api=appleFixture(t,kind);
      const session=await ok(await api.sync('signIn',await api.email()));
      if(revoke==='no-token')api.replies.exchange=400;
      else api.replies.revoke=revoke;
      assert.deepEqual(await ok(await api.sync('link',await api.proof({token:session.token}))),{linked:true});
      const sealed=grant(api).sealed;
      assert.equal(!!sealed,revoke!=='no-token');
      const duplicate=await api.proof({token:session.token});
      assert.equal((await api.sync('link',duplicate)).status,409);
      assert.equal(grant(api).sealed,sealed);
      const {deletionToken}=await ok(await api.sync('prepareDelete',await api.email()));
      assert.equal(revocations(api).length,0);
      const result=await ok(await api.sync('delete',{deletionToken}));
      assert.deepEqual(result,revoke===200?{deleted:true}:{deleted:true,removeAppleAccess:true});
      assert.equal(revocations(api).length,revoke==='no-token'?0:1);
      assert.equal((await api.sync('delete',{deletionToken})).status,401);
      await assertGone(api,session);
    }
  });

  test(kind+' Apple notifications verify the signed envelope, rotate keys and close only the matching Apple sessions',async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.parse(browserStart)});
    const api=appleFixture(t,kind),a=await signIn(api),a2=await signIn(api);
    const b=await signIn(api,{claims:{sub:'person-b'}});
    await ok(await api.sync('link',await api.email(a.token)));
    const email=await ok(await api.sync('signIn',await api.email()));
    const active=async session=>(await api.sync('read',session)).status;
    const event=api.event('consent-revoked',{string:true});
    const pieces=event.split('.');
    pieces[2]=(pieces[2][0]==='A'?'B':'A')+pieces[2].slice(1);
    for(const payload of [pieces.join('.'),api.event('account-deleted',{header:{alg:'none'}}),
      api.event('account-deleted',{claims:{iss:'other'}}),api.event('account-deleted',{claims:{aud:'different'}}),
      api.event('account-deleted',{claims:{iat:undefined}}),api.event('account-deleted',{claims:{jti:''}})])
      assert.equal((await api.notify(payload)).status,401);
    assert.equal((await api.notify(api.event('account-deleted',{claims:{events:'invalid'}}))).status,400);
    for(const name of ['email-disabled','email-enabled'])await ok(await api.notify(api.event(name)));
    assert.equal(await active(a),200);
    assert.equal(n(api,'atlas_apple_events'),0);
    assert.deepEqual(await ok(await api.notify(event)),{});
    for(const session of [a,a2])assert.equal(await active(session),401);
    for(const session of [b,email])assert.equal(await active(session),200);
    const again=await signIn(api);
    await ok(await api.notify(event));
    assert.equal(await active(again),200);
    assert.ok(grant(api).sealed);
    api.replies.kids=[1,2];
    t.mock.timers.tick(61000);
    await ok(await api.notify(api.event('account-deleted',{kid:2})));
    assert.equal(await active(again),401);
    assert.equal(await active(b),200);
    await ok(await api.notify(api.event('account-delete',{sub:'person-b'})));
    assert.equal(await active(b),401);
    assert.equal(await active(email),200);
    assert.equal(n(api,'atlas_apple_sessions'),0);
    assert.equal(n(api,'atlas_apple_events'),3);
    assert.equal(api.calls.filter(c=>c.kind==='keys').length,2);
    assert.equal(revocations(api).length,0);
  });
}
