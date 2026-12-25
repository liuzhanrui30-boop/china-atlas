import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {test} from 'node:test';
import {fixtureNow,passStart} from './browser-clock.mjs';
import {helperStatus} from './helper-browser-fixture.mjs';
import {planStatusFixture} from './plan-status-fixture.mjs';
import {ok,playFixture} from './play-fixture.mjs';

const detailed='application/vnd.atlas.status+json',listing='https://apps.apple.com/app/id123456';
const appleKey=generateKeyPairSync('ec',{namedCurve:'prime256v1'}).privateKey.export({format:'pem',type:'pkcs8'}).toString();

for(const kind of ['local','worker'])test(kind+' browser status replies match the signed and guest status handler',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse(passStart)});
  const api=playFixture(t,kind),{env,db}=api;
  const {token,room}=await api.accountFor('status@example.org');
  const compare=async(signed,fixture,options,accept=detailed)=>{
    const headers={accept,...signed?{authorization:'Bearer '+token}:{}};
    const actual=await ok(await api.send('/api/plan/status',undefined,{headers}));
    const reply=fixture({headers:()=>headers},options);
    assert.deepEqual(Object.keys(reply).sort(),Object.keys(actual).sort());
    assert.deepEqual(reply,actual);
  };
  const products=env.ATLAS_PLAY_PRODUCT_IDS;
  Object.assign(env,{ATLAS_APPLE_BUNDLE_ID:'app.example.travel',ATLAS_APPLE_ISSUER_ID:'test-issuer',
    ATLAS_APPLE_STORE_KEY_ID:'test-id',ATLAS_APPLE_STORE_PRIVATE_KEY:appleKey,ATLAS_APPLE_PASS_DAYS:'{"trip":9}'});
  for(const play of [false,true])for(const apple of [false,true])for(const appStoreURL of [undefined,listing]){
    Object.assign(env,{ATLAS_PLAY_PRODUCT_IDS:play?products:'',ATLAS_PLAY_PASS_DAYS:play?'{"trip":7}':'',
      ATLAS_APPLE_ISSUER_ID:apple?'test-issuer':'',ATLAS_APP_STORE_URL:appStoreURL});
    for(const signed of [false,true])await compare(signed,helperStatus,{play,apple,appStoreURL});
  }
  await compare(false,helperStatus,{},'application/vnd.atlas.providers+json');
  await compare(true,helperStatus,{},'application/json');
  env.ATLAS_DAILY_QUESTION_LIMIT='37';
  await compare(true,helperStatus,{apple:true,appStoreURL:listing,dailyQuestionLimit:37});
  delete env.ATLAS_DAILY_QUESTION_LIMIT;

  // A Play pass changes the next refresh time but is never a subscription.
  const now=fixtureNow(),day=86400000,product='trip';
  const latest=Date.parse('2032-05-01T00:00:00+08:00');
  for(const [state,offset] of [['pending',0],['scheduled',2],['active',-1],['ended',-8]]){
    const startsAt=now+offset*day,endsAt=startsAt+7*day,pending=state==='pending';
    db.prepare(`INSERT INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at)
      VALUES('play',?,?,?,?,?,?)`).run(state,product,room,pending?'pending':'active',endsAt,now);
    db.prepare(`INSERT INTO atlas_play_passes(purchase_id,starts_at,duration_ms,latest_start,settlement)
      VALUES(?,?,?,?,?)`).run(state,startsAt,7*day,latest,pending?'pending':'owned');
    const pass=pending?{product,state}:{product,state,startsAt,endsAt,today:'2032-04-03',latestDate:'2032-05-01'};
    await compare(true,helperStatus,{apple:true,appStoreURL:listing,pass,member:state==='active'});
    db.prepare("DELETE FROM atlas_entitlements WHERE store='play' AND purchase_id=?").run(state);
  }

  // Closing either catalogue cannot turn off management of a subscription.
  Object.assign(env,{ATLAS_PLAY_PRODUCT_IDS:'',ATLAS_PLAY_PASS_DAYS:'',ATLAS_APPLE_ISSUER_ID:'',ATLAS_APP_STORE_URL:undefined});
  const memberUntil=Date.UTC(2034,3,10);
  const add=db.prepare(`INSERT INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at)
    VALUES(?,?,'member',?,'active',?,?)`);
  add.run('play','play-id',room,memberUntil,now);
  await compare(true,helperStatus,{play:false,member:true});
  add.run('apple','apple-id',room,memberUntil,now);
  db.prepare(`INSERT INTO atlas_storekit(purchase_id,sandbox,signed_at,purchased_at,transaction_hash)
    VALUES('apple-id',0,?,?,'test-hash')`).run(now,now);
  await compare(true,helperStatus,{play:false,member:true,subscriptions:['play','apple']});
  db.prepare("DELETE FROM atlas_entitlements WHERE store='play'").run();
  await compare(true,helperStatus,{play:false,member:true,subscriptions:['apple']});
  await compare(false,helperStatus,{play:false});

  // The mobile web Terms test switches from no offers to Play without passes.
  await compare(false,planStatusFixture,{enabled:true,email:true});
  env.ATLAS_PLAY_PRODUCT_IDS=products;
  await compare(false,planStatusFixture,{enabled:true,email:true,play:true});
  Object.assign(env,{ATLAS_PLAY_PRODUCT_IDS:'',DEEPSEEK_API_KEY:undefined,ATLAS_EMAIL_SIGN_IN:undefined});
  await compare(false,planStatusFixture,{});
  Object.assign(env,{ATLAS_GOOGLE_CLIENT_ID:'web.apps.googleusercontent.com',ATLAS_EMAIL_SIGN_IN:'1',DEEPSEEK_API_KEY:'recorded-model'});
  await compare(false,helperStatus,{play:false,google:true});
  env.ATLAS_IDENTITY_SECRET=undefined;
  await compare(false,helperStatus,{play:false,google:true,paused:true});
});
