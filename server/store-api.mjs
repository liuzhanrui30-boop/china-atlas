import {day,fail} from './access.mjs';
import {appleClockSkewMs,verifyStoreJWS} from './store-jws.mjs';

const unavailable=()=>fail(503,'membership_unavailable');
const retry=()=>fail(503,'store_retry');
const invalid=()=>fail(400,'invalid_purchase');
const text=new TextEncoder();
const encode=b=>btoa(String.fromCharCode(...b)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const part=value=>encode(text.encode(JSON.stringify(value)));
const product=id=>typeof id==='string'&&/^[A-Za-z0-9][A-Za-z0-9._-]{0,99}$/.test(id);
export const transactionId=id=>typeof id==='string'&&/^[1-9]\d{0,30}$/.test(id);
const instant=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000;
const accountToken=value=>typeof value==='string'&&/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value);
const subscription='Auto-Renewable Subscription',pass='Non-Renewing Subscription';
const refunded=tx=>tx.revocationDate!=null||tx.revocationReason!=null;

export function storeSettings(env){
  const bundle=env.ATLAS_APPLE_BUNDLE_ID,issuer=env.ATLAS_APPLE_ISSUER_ID,kid=env.ATLAS_APPLE_STORE_KEY_ID;
  const pem=env.ATLAS_APPLE_STORE_PRIVATE_KEY?.trim().replaceAll('\\n','\n');
  const list=String(env.ATLAS_APPLE_PRODUCT_IDS??'').trim();
  const products=list?list.split(',').map(v=>v.trim()):[];
  const group=env.ATLAS_APPLE_SUBSCRIPTION_GROUP;
  let passes=env.ATLAS_APPLE_PASS_DAYS??{};
  if(typeof passes==='string')try{passes=JSON.parse(passes)}catch{unavailable()}
  const limit=env.ATLAS_APPLE_MAX_START_DAYS??180,maxStartDays=Number(limit);
  if(!/^[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(bundle??'')||!issuer?.trim()||!kid?.trim()||
    !pem?.startsWith('-----BEGIN PRIVATE KEY-----')||env.ATLAS_IDENTITY_SECRET?.trim().length<32||!env.ATLAS_IDENTITY_SECRET||
    !products.every(product)||new Set(products).size!==products.length||products.length&&!transactionId(group)||
    !/^\d+$/.test(String(limit))||!Number.isSafeInteger(maxStartDays)||maxStartDays>180||
    !passes||typeof passes!=='object'||Array.isArray(passes)||!products.length&&!Object.keys(passes).length||
    Object.entries(passes).some(([id,n])=>!product(id)||products.includes(id)||!Number.isSafeInteger(n)||n<=0||
      !instant(Date.now()+(n+maxStartDays)*day)))unavailable();
  return {bundle,issuer,kid,pem,products,group,passes,maxStartDays,sandbox:env.ATLAS_APPLE_ALLOW_SANDBOX==='1'};
}

async function authorization({issuer,kid,pem,bundle}){
  const raw=pem.replace('-----BEGIN PRIVATE KEY-----','').replace('-----END PRIVATE KEY-----','').replace(/\s/g,'');
  const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(raw),c=>c.charCodeAt(0)),
    {name:'ECDSA',namedCurve:'P-256'},false,['sign']);
  const iat=Math.floor(Date.now()/1000);
  const input=part({alg:'ES256',kid,typ:'JWT'})+'.'+part({iss:issuer,iat,exp:iat+300,aud:'appstoreconnect-v1',bid:bundle});
  const sig=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,text.encode(input));
  return 'Bearer '+input+'.'+encode(new Uint8Array(sig));
}

function validate(tx,settings,environment){
  if(tx?.bundleId!==settings.bundle||tx.environment!==environment||!transactionId(tx.transactionId)||
    !transactionId(tx.originalTransactionId)||tx.quantity!==1||tx.inAppOwnershipType!=='PURCHASED'||
    tx.appAccountToken!==undefined&&!accountToken(tx.appAccountToken)||!instant(tx.purchaseDate)||
    !instant(tx.signedDate)||tx.revocationDate!=null&&!instant(tx.revocationDate)||
    tx.isUpgraded!==undefined&&typeof tx.isUpgraded!=='boolean')invalid();
  // A larger difference is inconclusive. Keep the transaction unfinished.
  if(tx.purchaseDate>Date.now()+appleClockSkewMs)retry();
  if(tx.type===pass&&typeof tx.productId==='string'&&Object.hasOwn(settings.passes,tx.productId))return;
  if(tx.type!==subscription||!settings.products.includes(tx.productId)||
    tx.subscriptionGroupIdentifier!==undefined&&tx.subscriptionGroupIdentifier!==settings.group)invalid();
}

// StoreKit may return a previously finished transaction. Its signedDate is
// not a session clock. Require signed evidence on each claim, then match it
// to the exact transaction fetched now, before following any renewal/upgrade.
export async function phoneTransaction(value,id,settings){
  let proof;
  try{proof=await verifyStoreJWS(value,{phone:true})}catch{invalid()}
  if(proof?.transactionId!==id||!transactionId(proof.originalTransactionId)||
    proof.bundleId!==settings.bundle||!product(proof.productId)||!instant(proof.signedDate)||
    !['Production','Sandbox'].includes(proof.environment))invalid();
  if(proof.signedDate>Date.now()+appleClockSkewMs)retry();
  return proof;
}

// Only an authenticated response can supply membership fields.
export async function readStore(settings,id,request,proof){
  const auth=await authorization(settings),signal=AbortSignal.timeout(15000);
  let environment='Production';
  async function get(kind){
    const base=environment==='Production'?'https://api.storekit.apple.com':'https://api.storekit-sandbox.apple.com';
    const res=await request(base+'/inApps/v1/'+kind+'/'+id,{method:'GET',redirect:'error',credentials:'omit',
      referrerPolicy:'no-referrer',cache:'no-store',signal,headers:{Authorization:auth,Accept:'application/json'}});
    if(res.status===200)return res.json();
    if(res.status===400&&(await res.json()).errorCode===4000006)invalid();
    if(res.status===404&&(await res.json()).errorCode===4040010&&kind==='transactions'&&
      environment==='Production'&&settings.sandbox){
      environment='Sandbox';
      return get(kind);
    }
    // Includes transient 4040010 for a previously good ID. Do not write.
    retry();
  }
  const first=await verifyStoreJWS((await get('transactions')).signedTransactionInfo);
  validate(first,settings,environment);
  if(first.transactionId!==id)invalid();
  if(proof&&['transactionId','originalTransactionId','productId','bundleId','environment']
    .some(key=>proof[key]!==first[key]))invalid();
  const original=first.originalTransactionId;
  let account=first.appAccountToken?.toLowerCase();
  let tx=first,state='active',until=0,signed=tx.signedDate;
  if(first.type===subscription){
    const info=await get('subscriptions');
    if(info.environment!==environment||info.bundleId!==settings.bundle||!Array.isArray(info.data))invalid();
    const matches=info.data.filter(g=>g.subscriptionGroupIdentifier===settings.group)
      .flatMap(g=>g.lastTransactions).filter(t=>t?.originalTransactionId===original);
    if(matches.length!==1)retry();
    const latest=matches[0];
    tx=await verifyStoreJWS(latest.signedTransactionInfo);
    validate(tx,settings,environment);
    if(tx.type!==subscription||tx.originalTransactionId!==original||tx.purchaseDate<first.purchaseDate)invalid();
    // An App Store redemption or a later renewal may omit the token. Keep
    // any owner evidence from either Apple response, never from the caller.
    const latestAccount=tx.appAccountToken?.toLowerCase();
    if(account&&latestAccount&&account!==latestAccount)invalid();
    account??=latestAccount;
    signed=tx.signedDate;
    let renewal;
    if(latest.signedRenewalInfo!=null){
      renewal=await verifyStoreJWS(latest.signedRenewalInfo);
      if(renewal.environment!==environment||renewal.originalTransactionId!==original||
        renewal.bundleId!==undefined&&renewal.bundleId!==settings.bundle||
        renewal.productId!==undefined&&renewal.productId!==tx.productId||!instant(renewal.signedDate))invalid();
    }
    if(![1,2,3,4,5].includes(latest.status))retry();
    state=['','active','expired','billing_retry','grace','revoked'][latest.status];
    // Both lookups can describe the same transaction. Never carry a refund
    // or upgrade flag from the old transaction over to its successor.
    const same=first.transactionId===tx.transactionId;
    if(same&&(refunded(first)||first.isUpgraded))signed=Math.max(signed,first.signedDate);
    if(tx.isUpgraded||same&&first.isUpgraded)state='replaced';
    else if(refunded(tx)||same&&refunded(first))state='refunded';
    if(state==='active'||state==='grace'){
      // Only grace depends on renewal information. A later renewal signature
      // cannot make an older transaction refund or reversal newer.
      if(state==='grace'&&renewal)signed=Math.max(signed,renewal.signedDate);
      until=state==='grace'?renewal?.gracePeriodExpiresDate:tx.expiresDate;
      if(!instant(until))retry();
      if(until<=Date.now())state='expired';
    }
  }
  if(first.type===pass&&refunded(tx))state='refunded';
  return {original,account,transaction:tx.transactionId,product:tx.productId,completed:tx.purchaseDate,
    isPass:tx.type===pass,transactionSigned:tx.signedDate,signed,state,until,sandbox:Number(environment==='Sandbox')};
}
