import {day,fail} from './access.mjs';

const issuer='https://oauth2.googleapis.com/token';
const publisher='https://androidpublisher.googleapis.com/androidpublisher/v3/applications/';
const scope='https://www.googleapis.com/auth/androidpublisher';
const encoder=new TextEncoder();
const url64=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const part=value=>url64(encoder.encode(JSON.stringify(value)));
const serviceEmail=value=>typeof value==='string'&&/^[\w.-]+@[\w.-]+\.gserviceaccount\.com$/.test(value);
const unavailable=()=>fail(503,'membership_unavailable');
const retry=()=>fail(503,'store_retry');

export function playSettings(env,push=false) {
  const name=env.ATLAS_PLAY_PACKAGE_NAME;
  const list=String(env.ATLAS_PLAY_PRODUCT_IDS??'').trim();
  const products=list?list.split(',').map(value=>value.trim()):[];
  let passes=env.ATLAS_PLAY_PASS_DAYS??{};
  if(typeof passes==='string'){
    try{passes=JSON.parse(passes.trim()||'{}')}catch{unavailable()}
  }
  const limit=env.ATLAS_PLAY_MAX_START_DAYS??180;
  if(!/^\d+$/.test(String(limit)))unavailable();
  const maxStartDays=Number(limit);
  const productId=id=>/^[A-Za-z0-9][A-Za-z0-9._-]{0,149}$/.test(id);
  if(!passes||typeof passes!=='object'||Array.isArray(passes)||
    !Number.isSafeInteger(maxStartDays)||maxStartDays<0||maxStartDays>180||
    Object.entries(passes).some(([id,days])=>!productId(id)||products.includes(id)||
      !Number.isSafeInteger(days)||days<=0||!Number.isFinite(new Date(Date.now()+(maxStartDays+days)*day).getTime()))||
    !products.length&&!Object.keys(passes).length)unavailable();
  let account=env.ATLAS_PLAY_SERVICE_ACCOUNT;
  if(typeof account==='string'){
    try{account=JSON.parse(account)}catch{unavailable()}
  }
  if(typeof env.ATLAS_IDENTITY_SECRET!=='string'||env.ATLAS_IDENTITY_SECRET.trim().length<32||
    typeof name!=='string'||!/^[A-Za-z]\w*(?:\.[A-Za-z]\w*)+$/.test(name)||
    !products.every(productId)||
    !serviceEmail(account?.client_email)||typeof account.private_key!=='string'||
    !account.private_key.startsWith('-----BEGIN PRIVATE KEY-----'))unavailable();
  const audience=env.ATLAS_PLAY_PUSH_AUDIENCE,sender=env.ATLAS_PLAY_PUSH_EMAIL;
  if(push&&(!serviceEmail(sender)||typeof audience!=='string'||!audience.trim()))unavailable();
  return {name,products,passes,maxStartDays,account,audience,sender,allowTestPurchases:env.ATLAS_PLAY_ALLOW_TEST_PURCHASES==='1'};
}

async function bearer(account,request,signal) {
  const iat=Math.floor(Date.now()/1000);
  const header={alg:'RS256',typ:'JWT',kid:account.private_key_id};
  const body={iss:account.client_email,scope,aud:issuer,iat,exp:iat+3600};
  const unsigned=part(header)+'.'+part(body);
  let signature;
  try{
    const pem=account.private_key.replace('-----BEGIN PRIVATE KEY-----','').replace('-----END PRIVATE KEY-----','').replace(/\s/g,'');
    const bytes=Uint8Array.from(atob(pem),ch=>ch.charCodeAt(0));
    const key=await crypto.subtle.importKey('pkcs8',bytes,{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
    signature=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,encoder.encode(unsigned));
  }catch{unavailable()}
  const response=await request(issuer,{method:'POST',signal,redirect:'error',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/x-www-form-urlencoded'},
    body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion:unsigned+'.'+url64(new Uint8Array(signature))}).toString()});
  if(!response.ok)retry();
  const data=await response.json();
  if(typeof data?.access_token!=='string'||!data.access_token||data.token_type?.toLowerCase()!=='bearer')retry();
  return 'Bearer '+data.access_token;
}

export const validPurchase=value=>typeof value==='string'&&value.length>=1&&value.length<=4096&&
  /^[\x21-\x7e]+$/.test(value)&&!/^\.{1,2}$/.test(value);

const states={
  SUBSCRIPTION_STATE_ACTIVE:'active',
  SUBSCRIPTION_STATE_IN_GRACE_PERIOD:'grace',
  SUBSCRIPTION_STATE_CANCELED:'cancelled',
  SUBSCRIPTION_STATE_ON_HOLD:'on_hold',
  SUBSCRIPTION_STATE_PAUSED:'paused',
  SUBSCRIPTION_STATE_EXPIRED:'expired',
  SUBSCRIPTION_STATE_PENDING:'pending',
  SUBSCRIPTION_STATE_PENDING_PURCHASE_CANCELED:'expired'
};
export const grantsAccess=state=>['active','grace','cancelled'].includes(state);

function readSubscription(settings,data) {
  if(!data||!Object.hasOwn(states,data.subscriptionState)||!Array.isArray(data.lineItems))retry();
  // subscriptionsv2.get scopes the token to the package in the request URL.
  // A normal V2 resource does not echo the package field.
  if(data.packageName!==undefined&&data.packageName!==settings.name)fail(400,'invalid_purchase');
  if(data.testPurchase!==undefined&&!settings.allowTestPurchases)fail(400,'invalid_purchase');
  const lines=data.lineItems.filter(line=>settings.products.includes(line?.productId));
  if(!lines.length)fail(400,'invalid_purchase');
  let state=states[data.subscriptionState];
  const eligible=grantsAccess(state);
  const items=lines.map(line=>{
    const until=typeof line.expiryTime==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(line.expiryTime)
      ?Date.parse(line.expiryTime):NaN;
    if(!Number.isFinite(until)&&eligible)retry();
    return {product:line.productId,until:Number.isFinite(until)?until:0,order:line.latestSuccessfulOrderId};
  });
  const best=items.sort((a,b)=>b.until-a.until)[0];
  if(eligible&&best.until<=Date.now())state='expired';
  const ack=data.acknowledgementState;
  if(grantsAccess(state)&&!['ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED','ACKNOWLEDGEMENT_STATE_PENDING'].includes(ack))retry();
  if(data.linkedPurchaseToken!==undefined&&!validPurchase(data.linkedPurchaseToken))retry();
  return {...best,state,previous:data.linkedPurchaseToken,accountId:data.externalAccountIdentifiers?.obfuscatedExternalAccountId,
    needsAck:ack==='ACKNOWLEDGEMENT_STATE_PENDING'};
}

function readPass(settings,data) {
  if(!data||!Array.isArray(data.productLineItem)||data.productLineItem.length!==1)retry();
  const line=data.productLineItem[0],product=line?.productId;
  if(typeof product!=='string'||!Object.hasOwn(settings.passes,product)||
    data.packageName!==undefined&&data.packageName!==settings.name||
    (data.testPurchaseContext!==undefined||data.testPurchase!==undefined)&&!settings.allowTestPurchases||
    (line.productOfferDetails?.quantity??1)!==1)fail(400,'invalid_purchase');
  const state=data.purchaseStateContext?.purchaseState;
  const base={product,accountId:data.obfuscatedExternalAccountId,until:0};
  if(state==='PENDING')return {...base,state:'pending'};
  if(state==='CANCELLED'||state==='CANCELED')return {...base,state:data.purchaseCompletionTime?'refunded':'cancelled'};
  if(state!=='PURCHASED')retry();
  const ack=data.acknowledgementState;
  if(!['ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED','ACKNOWLEDGEMENT_STATE_PENDING'].includes(ack))retry();
  const time=data.purchaseCompletionTime;
  const completed=typeof time==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(time)?Date.parse(time):NaN;
  if(!Number.isFinite(completed)||completed<=0||completed>Date.now())retry();
  const consumption=line.productOfferDetails?.consumptionState??line.consumptionState;
  if(consumption==='CONSUMPTION_STATE_CONSUMED'||consumption==='CONSUMED')return {...base,state:'expired',consumed:true,completed};
  return {...base,state:'active',order:data.orderId,completed,needsAck:ack==='ACKNOWLEDGEMENT_STATE_PENDING'};
}

// Only the server supplies the package, OAuth credentials and allowed products.
// The raw purchase token lives in this request only. Never propagate Google errors.
export async function readPlay(settings,purchaseToken,request,pass=false) {
  const signal=AbortSignal.timeout(25000);
  const authorization=await bearer(settings.account,request,signal);
  const base=publisher+encodeURIComponent(settings.name);
  const token=encodeURIComponent(purchaseToken);
  const options={method:'GET',redirect:'error',referrerPolicy:'no-referrer',signal,headers:{Authorization:authorization}};
  const response=await request(base+'/purchases/'+(pass?'productsv2':'subscriptionsv2')+'/tokens/'+token,options);
  if(response.status===400)fail(400,'invalid_purchase');
  // A previously verified token may no longer be available after expiry
  // or revocation. Never treat a timeout, permission error or 5xx as expiry.
  if([404,410].includes(response.status))return null;
  if(!response.ok)retry();
  const result=(pass?readPass:readSubscription)(settings,await response.json());
  // A refund can precede expiry. Check the successful order
  // for this line, never an order number supplied by a device or notification.
  if(result.order&&grantsAccess(result.state)){
    if(typeof result.order!=='string'||!/^GPA\.[\d.-]+$/.test(result.order))retry();
    const orderResponse=await request(base+'/orders/'+encodeURIComponent(result.order),options);
    if(!orderResponse.ok)retry();
    const order=await orderResponse.json();
    if(order?.orderId!==result.order||(order.packageName!==undefined&&order.packageName!==settings.name)||
       (order.purchaseToken!==undefined&&order.purchaseToken!==purchaseToken))retry();
    if(order.state==='REFUNDED'||order.state==='CANCELED')result.state='refunded';
    else if(!['PROCESSED','PARTIALLY_REFUNDED'].includes(order.state))retry();
  }
  const url=base+'/purchases/'+(pass?'products':'subscriptions')+'/'+encodeURIComponent(result.product)+'/tokens/'+token;
  return {...result,async acknowledge(){
    const ack=await request(url+':acknowledge',{...options,method:'POST',headers:{...options.headers,'Content-Type':'application/json'},body:'{}'});
    if(!ack.ok)retry();
  },async consume(until){
    if(!pass||!until||until>Date.now())retry();
    const consumed=await request(url+':consume',{...options,method:'POST'});
    if(!consumed.ok)retry();
  }};
}
