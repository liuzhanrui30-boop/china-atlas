// Display text comes from the store. The server authorizes each ID and
// product type separately. A device receipt by itself never changes access.
type ProductType='subscription'|'pass';
type Product={product:string;type:ProductType};
export type StoreOffer={product:string;name:string;price:string}&(
  {type:'subscription';renewal:string}|{type:'pass';duration?:string}
);
export type Store={
  available:boolean;
  products:(language:'en'|'zh')=>Promise<readonly StoreOffer[]>;
  buy:(offer:StoreOffer,account:string)=>Promise<string|undefined>;
  owned:()=>Promise<string[]>;
};
export const store:Store={available:false,products:async()=>[],buy:async()=>undefined,owned:async()=>[]};
type Action='account'|'verify'|'restore';
type Result={obfuscatedAccountId?:string;supportedProducts?:Product[];member?:boolean};
export type Check=(action:Action,purchaseToken?:string)=>Promise<Result>;

const present=(value:unknown):value is string=>typeof value==='string'&&!!value.trim();
function complete(offer:StoreOffer){
  return present(offer?.product)&&present(offer.name)&&present(offer.price)&&
    (offer.type==='pass'&&(offer.duration===undefined||present(offer.duration))||offer.type==='subscription'&&present(offer.renewal));
}
export function canSell(offer:StoreOffer,account:Result){
  return complete(offer)&&present(account?.obfuscatedAccountId)&&Array.isArray(account.supportedProducts)&&
    account.supportedProducts.some(p=>p?.product===offer.product&&p.type===offer.type);
}
export function playCheck(url:string,token:string,language:string,current:()=>string,onExpired?:()=>Promise<void>):Check{
  return async(action,purchaseToken)=>{
    if(!token||current()!==token)throw Error('sign_in_required');
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
    try{
      const r=await fetch(url,{referrerPolicy:'no-referrer',method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
        headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({action,token,language,purchaseToken})});
      if(r.status===401){
        if(current()===token)await onExpired?.();
        throw Error('sign_in_required');
      }
      const result=await r.json();
      if(current()!==token)throw Error('sign_in_required');
      if(!r.ok)throw Error(result?.code||'store_retry');
      return result as Result;
    }finally{clearTimeout(timeout)}
  };
}
export async function purchase(bridge:Store,offer:StoreOffer,check:Check){
  if(!bridge.available||!complete(offer))throw Error('membership_unavailable');
  // Capabilities can change while the sheet is open. Never rely on its list.
  const account=await check('account');
  if(!canSell(offer,account))throw Error('membership_unavailable');
  const receipt=await bridge.buy(offer,account.obfuscatedAccountId!);
  if(!receipt)return 'cancelled';
  return (await check('verify',receipt)).member===true?'active':'pending';
}
export async function restorePurchases(bridge:Store,check:Check,action:'verify'|'restore'='restore'){
  if(!bridge.available)throw Error('membership_unavailable');
  let active=false,failure;
  for(const receipt of new Set(await bridge.owned())){
    if(!receipt)continue;
    try{if((await check(action,receipt)).member===true)active=true}
    catch(error){failure=error}
  }
  if(!active&&failure)throw failure;
  return active;
}
type Access={signedIn:boolean;identityVerified:boolean;memberUntil:number|null};
export async function recheckPurchases(bridge:Store,status:Access,check:Check,now=Date.now()){
  if(!bridge.available||!status.signedIn||!status.identityVerified)return false;
  // The server returns null once access expires, including a missed renewal.
  if(status.memberUntil!==null&&status.memberUntil>now+72*3600000)return false;
  return restorePurchases(bridge,check,'verify');
}
