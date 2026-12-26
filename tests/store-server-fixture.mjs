import {fixtureNow} from './browser-clock.mjs';
import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {encode,signed,trustTestRoot} from './store-certificates.mjs';
import {playFixture,ok} from './play-fixture.mjs';

const signing=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const bundle='app.chinaatlas.travel',day=86400000,path='/api/membership/apple',prod='https://api.storekit.apple.com';
const sand='https://api.storekit-sandbox.apple.com';
export {day,prod,sand};
const parse=b=>JSON.parse(Buffer.from(b,'base64url'));
const unsigned=data=>'untrusted.'+encode(data)+'.hint';
const statusAccept='application/vnd.atlas.status+json';

export async function fixture(t,kind){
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
  return {api,provider,token,room,who,account,record,tx,now,calls,send,notify,info,row,metadata,pass};
}
