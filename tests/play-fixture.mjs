import {fixtureNow} from './browser-clock.mjs';
import assert from 'node:assert/strict';
import {generateKeyPairSync,randomBytes,sign,verify} from 'node:crypto';
import {service} from './service-fixture.mjs';

export const path='/api/membership/play';
export const notify=path+'/notifications';
const packageName='org.example.chinaatlas',productId='atlas.member';
const subscriber='atlas-push@atlas-test.iam.gserviceaccount.com';
const publisher='atlas-publisher@atlas-test.iam.gserviceaccount.com';
const subscription='projects/atlas-test/subscriptions/atlas';
const audience='https://atlas.example'+notify;
const oauth='https://oauth2.googleapis.com/token';
const base='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/'+packageName;
const day=86400000;
const random=()=>randomBytes(24).toString('hex');
const parse=part=>JSON.parse(Buffer.from(part,'base64url').toString());
const encode=part=>Buffer.from(JSON.stringify(part)).toString('base64url');
export async function ok(res) {
  assert.equal(res.status,200);
  return res.json();
}

// Offline response fixtures model SubscriptionPurchaseV2, Order and Google
// error envelopes. Dates are relative so the recorded access windows stay valid.
function recordings(now) {
  function record(state,days,ack='ACKNOWLEDGED',order='GPA.1111-2222-3333-44444..0'){
    const item={productId,autoRenewingPlan:{autoRenewEnabled:state!=='CANCELED'}};
    if(days!==null)item.expiryTime=new Date(now+days*day).toISOString();
    if(order)item.latestSuccessfulOrderId=order;
    return {kind:'androidpublisher#subscriptionPurchaseV2',subscriptionState:'SUBSCRIPTION_STATE_'+state,
      acknowledgementState:'ACKNOWLEDGEMENT_STATE_'+ack,lineItems:[item]};
  }
  return {
    active:record('ACTIVE',30,'PENDING'),
    acknowledged:record('ACTIVE',30),
    renewed:record('ACTIVE',60,'ACKNOWLEDGED','GPA.1111-2222-3333-44444..1'),
    grace:record('IN_GRACE_PERIOD',3),
    onHold:record('ON_HOLD',10),
    paused:record('PAUSED',3),
    cancelled:{...record('CANCELED',8),canceledStateContext:{userInitiatedCancellation:{}}},
    ended:record('CANCELED',-1),
    expired:record('EXPIRED',-1),
    revoked:record('EXPIRED',15),
    pending:record('PENDING',null,'PENDING',null),
    pendingCancelled:record('PENDING_PURCHASE_CANCELED',null,'PENDING',null),
    // An order can be refunded while the subscription still shows time left.
    refunded:record('ACTIVE',30),
    refundOrder:{orderId:'GPA.1111-2222-3333-44444..0',packageName,state:'REFUNDED'},
    otherPackage:{error:{code:400,message:'The purchase token does not match the package name.',status:'INVALID_ARGUMENT'}},
    forged:{error:{code:404,message:'The purchase token was not found.',status:'NOT_FOUND'}}
  };
}

export function playFixture(t,kind,attach=service) {
  const apiKey=generateKeyPairSync('rsa',{modulusLength:2048});
  const pushKey=generateKeyPairSync('rsa',{modulusLength:2048});
  const kid=random(),access=random();
  const account={client_email:publisher,private_key_id:random(),private_key:apiKey.privateKey.export({type:'pkcs8',format:'pem'})};
  const now=fixtureNow(),records=recordings(now);
  const api=attach(t,kind,{
    ATLAS_IDENTITY_SECRET:random(),DEEPSEEK_API_KEY:'recorded-model',
    ATLAS_PLAY_PACKAGE_NAME:packageName,ATLAS_PLAY_PRODUCT_IDS:'other.allowed, '+productId,
    ATLAS_PLAY_SERVICE_ACCOUNT:JSON.stringify(account),ATLAS_PLAY_PUSH_EMAIL:subscriber,
    ATLAS_PLAY_PUSH_AUDIENCE:audience,ATLAS_PLAY_PUSH_SUBSCRIPTION:subscription
  });
  const purchaseToken=random()+'+/' +random()+'=';
  const state={record:'active',token:purchaseToken,ackStatus:204,oauthStatus:200,orderStatus:200,readStatus:200};
  const calls={oauth:0,keys:0,get:0,order:0,ack:0,model:0};
  const errors=[];
  t.after(()=>assert.deepEqual(errors,[]));
  async function recorded(url,options){
    if(url==='https://www.googleapis.com/oauth2/v3/certs'){
      calls.keys++;
      assert.equal(options.redirect,'error');
      assert.equal(options.headers,undefined);
      const jwk=pushKey.publicKey.export({format:'jwk'});
      return Response.json({keys:[{...jwk,kid,alg:'RS256',use:'sig'}]});
    }
    if(url==='https://api.deepseek.com/chat/completions'){
      calls.model++;
      assert.ok(!options.body.includes(purchaseToken)&&!options.body.includes(access));
      return Response.json({choices:[{finish_reason:'stop',message:{content:'Ask for no sugar.'}}]});
    }
    assert.equal(options.redirect,'error');
    assert.equal(options.referrerPolicy,'no-referrer');
    assert.ok(options.signal instanceof AbortSignal);
    if(url===oauth){
      calls.oauth++;
      assert.equal(options.method,'POST');
      const params=new URLSearchParams(options.body);
      assert.equal(params.get('grant_type'),'urn:ietf:params:oauth:grant-type:jwt-bearer');
      const [header,body,signature]=params.get('assertion').split('.');
      assert.deepEqual(parse(header),{alg:'RS256',typ:'JWT',kid:account.private_key_id});
      assert.ok(verify('RSA-SHA256',Buffer.from(header+'.'+body),apiKey.publicKey,Buffer.from(signature,'base64url')));
      const claims=parse(body);
      assert.equal(claims.iss,publisher);
      assert.equal(claims.aud,oauth);
      assert.equal(claims.scope,'https://www.googleapis.com/auth/androidpublisher');
      assert.ok(claims.exp>claims.iat&&claims.exp-claims.iat<=3600);
      if(state.oauthStatus!==200)return new Response(null,{status:state.oauthStatus});
      return Response.json({access_token:access,token_type:'Bearer',expires_in:3600});
    }
    assert.equal(options.headers.Authorization,'Bearer '+access);
    const token=encodeURIComponent(state.token);
    const record=state.custom??records[state.record];
    const pass=record.productLineItem?.[0];
    if(url===base+'/purchases/'+(pass?'productsv2':'subscriptionsv2')+'/tokens/'+token){
      calls.get++;
      assert.equal(options.method,'GET');
      if(state.beforeRead)await state.beforeRead();
      if(state.readStatus!==200)return new Response(null,{status:state.readStatus});
      return Response.json(record,{status:record.error?.code??200});
    }
    const orderId=pass?record.orderId:record.lineItems[0].latestSuccessfulOrderId;
    if(url===base+'/orders/'+orderId){
      calls.order++;
      assert.equal(options.method,'GET');
      if(state.orderStatus!==200)return new Response(null,{status:state.orderStatus});
      return Response.json(state.order??(state.record==='refunded'?records.refundOrder:{
        orderId,packageName,purchaseToken:state.token,state:'PROCESSED'
      }));
    }
    const item=base+'/purchases/'+(pass?'products/'+pass.productId:'subscriptions/'+productId)+'/tokens/'+token;
    if(pass&&url===item+':consume'){
      calls.consume=(calls.consume??0)+1;
      assert.equal(options.method,'POST');
      return new Response(null,{status:state.consumeStatus??204});
    }
    if(url===item+':acknowledge'){
      calls.ack++;
      assert.equal(options.method,'POST');
      assert.deepEqual(JSON.parse(options.body),{});
      if(state.beforeAck)await state.beforeAck();
      return new Response(null,{status:state.ackStatus});
    }
    assert.fail('Unexpected endpoint in Play fixture');
  }
  const provider=async(...args)=>{
    try{return await recorded(...args)}catch(error){errors.push(error.message);throw error}
  };
  async function accountFor(email) {
    let code;
    api.env.ATLAS_EMAIL_SIGN_IN='1';
    api.env.ATLAS_MAILER={send:async data=>{code=data.code}};
    const fields={provider:'email',email,device:crypto.randomUUID()};
    const {nonce}=await ok(await api.sync('challenge',fields));
    const {token}=await ok(await api.sync('signIn',{...fields,nonce,code}));
    const {room}=await ok(await api.sync('read',{token}));
    return {token,room};
  }
  function jwt(claims={},header={}) {
    const iat=Math.floor(fixtureNow()/1000);
    const data={iss:'https://accounts.google.com',aud:audience,sub:'123456789012345678901',iat,exp:iat+3600,
      email:subscriber,email_verified:true,...claims};
    const unsigned=encode({alg:'RS256',kid,...header})+'.'+encode(data);
    return unsigned+'.'+sign('RSA-SHA256',Buffer.from(unsigned),pushKey.privateKey).toString('base64url');
  }
  const envelope=(type=2,patch={})=>({subscription,message:{messageId:random(),data:Buffer.from(JSON.stringify({
    version:'1.0',packageName,eventTimeMillis:String(fixtureNow()),
    subscriptionNotification:{version:'1.0',notificationType:type,purchaseToken:state.token,subscriptionId:productId},...patch
  })).toString('base64')}});
  const push=(body=envelope(),authorization='Bearer '+jwt())=>api.send(notify,body,{headers:{authorization},provider});
  const purchase=(token,extra={})=>api.send(path,{token,purchaseToken:state.token,...extra},{provider});
  const ask=token=>api.send('/api/plan',{token,language:'en',messages:[{role:'user',content:'Is the tea sweet?'}]},{provider});
  return {...api,accountFor,ask,purchase,push,envelope,jwt,now,calls,state,records,provider,purchaseToken};
}
