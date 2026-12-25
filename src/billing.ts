import {choices,kit} from '../modules/atlas-store-kit';
import type {AppleReceipt,StoreKit} from '../modules/atlas-store-kit/types';
import {billing} from '../modules/atlas-play-billing';
import type {PlayBilling,Receipt} from '../modules/atlas-play-billing/types';

// The store supplies names, prices and renewal terms. The server authorizes
// each ID and product type and supplies the length of each trip pass.
type ProductType='subscription'|'pass';
type Product={product:string;type:ProductType;days?:number};
export type Pass={product:string;store?:'apple'|'play'} & ({state:'pending'}|{
  state:'scheduled'|'active'|'ended';startsAt:number;endsAt:number;today:string;latestDate:string;
});
export type StoreOffer={product:string;name:string;price:string;offerToken?:string;days?:number;period?:string}&(
  {type:'subscription';renewal:string}|{type:'pass';duration?:string}
);
export type Store={
  available:boolean;
  apple?:StoreKit;
  products:(language:'en'|'zh',products:Product[])=>Promise<readonly StoreOffer[]>;
  buy:(offer:StoreOffer,account:string)=>Promise<string|AppleReceipt|undefined|{pending:true}>;
  owned:(restore?:boolean)=>Promise<(Receipt|AppleReceipt|string)[]>;
};
type Action='account'|'verify'|'restore'|'schedule';
type Result={obfuscatedAccountId?:string;appAccountToken?:string;refundHashes?:string[];stored?:boolean;supportedProducts?:Product[];member?:boolean;state?:string;
  passes?:Pass[];today?:string;latestDate?:string};
type Selection={signedTransactionInfo?:string;type?:ProductType;startDate?:string;product?:string;startsAt?:number};
export type Check=(action:Action,purchaseToken?:string,selection?:Selection)=>Promise<Result>;

const present=(value:unknown):value is string=>typeof value==='string'&&!!value.trim();
function periodLabel(value:string|undefined,zh:boolean){
  const match=/^P([1-9]\d*)([DWMY])$/.exec(value??'');
  if(!match)return '';
  const n=Number(match[1]),i='DWMY'.indexOf(match[2]!);
  if(!Number.isSafeInteger(n))return '';
  const unit=['day','week','month','year'][i]!;
  return zh?'每 '+n+' '+['天','周','个月','年'][i]:'Every '+(n===1?unit:n+' '+unit+'s');
}

function passOffer(offer:StoreOffer,days:number|undefined,zh:boolean):StoreOffer|undefined{
  if(!days||!Number.isSafeInteger(days)||days<1||offer.days!==undefined&&offer.days!==days)return;
  return {...offer,type:'pass',days,duration:zh?days+' 天':days+(days===1?' day':' days')};
}

export function playStore(api:PlayBilling|null):Store{
  return {
    get available(){try{return api?.isAvailable()===true}catch{return false}},
    async products(language,allowed){
      if(!api||!allowed.length)return [];
      const offers:StoreOffer[]=[],zh=language==='zh';
      for(const item of await api.products(allowed.map(p=>p.product))){
        const match=allowed.find(p=>p.product===item.product&&p.type===item.type);
        if(!match||!present(item.offerToken)||!present(item.price)||!present(item.name))continue;
        if(item.type==='subscription'){
          const renewal=periodLabel(item.period,zh);
          if(!renewal||item.introductory!==undefined&&!Array.isArray(item.introductory))continue;
          const intro=(item.introductory??[]).map(phase=>{
            const label=periodLabel(phase?.period,zh);
            if(!label||!present(phase.price)||!Number.isSafeInteger(phase.cycles)||phase.cycles<1)return '';
            return phase.price+' · '+label+' × '+phase.cycles;
          });
          if(intro.every(present))offers.push({...item,type:'subscription',renewal:intro.length?
            intro.join(' · ')+(zh?'，之后续订价为 ':' · Then renews at ')+item.price+' · '+renewal:renewal});
        }else{
          const pass=passOffer({...item,type:'pass'},match.days,zh);
          if(pass)offers.push(pass);
        }
      }
      return offers;
    },
    async buy(offer,account){
      if(!api||!offer.offerToken||!/^[a-f0-9]{64}$/.test(account))throw Error('membership_unavailable');
      const event=await api.buy(offer.product,offer.offerToken,account);
      if(event.alreadyOwned)throw Error('already_owned');
      if(event.status==='cancelled')return;
      if(event.status==='unavailable')throw Error('membership_unavailable');
      if((event.status==='purchased'||event.status==='pending')&&present(event.purchaseToken))return event.purchaseToken;
      throw Error('store_retry');
    },
    async owned(){return api?api.owned():[]}
  };
}
export function appleStore(api:StoreKit):Store{
  return {
    apple:api,available:true,
    async products(language,allowed){
      const offers:StoreOffer[]=[],zh=language==='zh';
      for(const item of await api.products(allowed.map(p=>p.product))){
        const match=allowed.find(p=>p.product===item.product&&p.type===item.type);
        if(!match||!present(item.price)||!present(item.name))continue;
        if(item.type==='pass'){
          const pass=passOffer({...item,type:'pass'},match.days,zh);
          if(pass)offers.push(pass);
        }else{
          const renewal=periodLabel(item.period,zh);
          if(renewal)offers.push({...item,type:'subscription',renewal});
        }
      }
      return offers;
    },
    async buy(offer,account){
      if(!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(account))throw Error('membership_unavailable');
      const event=await api.buy(offer.product,account,offer.price,offer.period??'');
      if(event.status==='cancelled')return;
      if(event.status==='pending')return {pending:true};
      if(event.status==='purchased'&&present(event.transactionId)&&present(event.signedTransactionInfo))
        return {transactionId:event.transactionId,signedTransactionInfo:event.signedTransactionInfo};
      throw Error('membership_unavailable');
    },
    owned:(restore=false)=>api.owned(restore)
  };
}
export const store=kit?appleStore(kit):playStore(billing);
export const accountHandle=(result:Result)=>result?.appAccountToken??result?.obfuscatedAccountId;

function complete(offer:StoreOffer){
  return present(offer?.product)&&present(offer.name)&&present(offer.price)&&
    (offer.type==='pass'&&(offer.duration===undefined||present(offer.duration))||offer.type==='subscription'&&present(offer.renewal));
}
export function listedOffer(offer:StoreOffer,account:Result,zh:boolean){
  if(!complete(offer)||!present(accountHandle(account))||!Array.isArray(account.supportedProducts))return;
  const product=account.supportedProducts.find(p=>p?.product===offer.product&&p.type===offer.type);
  if(!product)return;
  return offer.type==='pass'?passOffer(offer,product.days,zh):offer;
}
export function playCheck(url:string,token:string,language:string,current:()=>string,onExpired?:()=>Promise<void>):Check{
  return async(action,purchaseToken,selection)=>{
    if(!token||current()!==token)throw Error('sign_in_required');
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),20000);
    try{
      const r=await fetch(url,{referrerPolicy:'no-referrer',method:'POST',credentials:'omit',redirect:'error',cache:'no-store',
        headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify(url.endsWith('/membership/apple')?
          {action,token,language,transactionId:purchaseToken,...action==='schedule'?selection:{startDate:selection?.startDate,signedTransactionInfo:selection?.signedTransactionInfo}}:
          {action,token,language,purchaseToken,...selection})});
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
export function validDate(value:string,today?:string,latest?:string){
  if(!today||!latest||!/^\d{4}-\d\d-\d\d$/.test(value)||value<today||value>latest)return false;
  const ms=Date.parse(value+'T00:00:00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===value;
}

let checkingOut=false;
export function listenForPurchases(recheck:()=>void){
  if(kit)return kit.addListener('purchase',()=>{if(!checkingOut)recheck()});
  return billing?.addListener('purchase',event=>{
    if(!checkingOut&&event.status==='purchased')recheck();
  });
}

// If Play accepted consume but the response was lost there is no token
// left to resubmit. Only an already-ended item may be cleared from the
// checkout UI on a successful owned() read. This never grants access.
export async function waitingForPlay(bridge:Store,passes:Pass[]){
  if(bridge.apple)return passes.some(p=>p.state!=='ended');
  if(!passes.length)return false;
  if(passes.some(p=>p.state!=='ended'))return true;
  const items=await bridge.owned();
  return items.some(item=>typeof item==='string'||'type' in item&&item.type==='pass'&&passes.some(p=>p.product===item.product));
}

function outcome(result:Result){
  if(result.state==='scheduled'||result.state==='pending')return result.state;
  if(result.state==='cancelled'&&!result.member)return 'cancelled';
  if(['expired','refunded','revoked','replaced','billing_retry'].includes(result.state??''))return 'released';
  return result.member===true?'active':'pending';
}
async function deliver(bridge:Store,check:Check,action:'verify'|'restore',id:string,selection?:Selection){
  if(bridge.apple&&!present(selection?.signedTransactionInfo))throw Error('store_retry');
  const pass=bridge.apple&&choices?await bridge.apple.unfinishedPass(id):undefined;
  const startDate=selection?.startDate??(pass?choices?.unfinishedStart(pass):undefined);
  const result=await check(action,id,startDate?{...selection,startDate}:selection);
  if(bridge.apple){
    if(result.stored!==true)throw Error('store_retry');
    await bridge.apple.finish(id);
    if(pass)choices?.chooseStart(pass.account,pass.product);
  }
  return result;
}

export async function purchase(bridge:Store,offer:StoreOffer,check:Check,startDate?:string){
  if(checkingOut||!bridge.available||!complete(offer))throw Error('membership_unavailable');
  checkingOut=true;
  try{
    // The sheet may have been left open across a settings or account change.
    const account=await check('account');
    if(!listedOffer(offer,account,false))throw Error('membership_unavailable');
    const pass=offer.type==='pass';
    if(pass&&await waitingForPlay(bridge,account.passes??[]))return 'owned';
    if(startDate&&(!pass||!validDate(startDate,account.today,account.latestDate)))throw Error('invalid_start');
    if(bridge.apple&&pass)choices?.chooseStart(accountHandle(account)!,offer.product,startDate);
    let receipt;
    try{receipt=await bridge.buy(offer,accountHandle(account)!)}
    catch(error){
      if(!(error instanceof Error&&error.message==='already_owned'))throw error;
      // Recheck only the item Play says is still owned. Never start a second
      // payment or apply a new choice to the old purchase.
      const owned=(await bridge.owned()).find((item):item is Receipt=>typeof item!=='string'&&'product' in item&&
        item.product===offer.product&&item.type===offer.type);
      if(!owned)throw Error('store_retry');
      return outcome(await check('verify',owned.purchaseToken,{type:owned.type}));
    }
    if(!receipt){
      if(bridge.apple&&pass)choices?.chooseStart(accountHandle(account)!,offer.product);
      return 'cancelled';
    }
    if(typeof receipt!=='string'){
      if('pending' in receipt)return 'pending';
      return outcome(await deliver(bridge,check,'verify',receipt.transactionId,
        {signedTransactionInfo:receipt.signedTransactionInfo,startDate:pass?startDate:undefined}));
    }
    return outcome(await deliver(bridge,check,'verify',receipt,pass?{type:'pass',startDate}:undefined));
  }finally{checkingOut=false}
}

export async function restorePurchases(bridge:Store,check:Check,action:'verify'|'restore'='restore'){
  if(!bridge.available)throw Error('membership_unavailable');
  let active=false,failure,conflict;
  const seen=new Set<string>();
  for(const item of await bridge.owned(action==='restore')){
    if(action==='verify'&&checkingOut)return false;
    const receipt=typeof item==='string'?item:'transactionId' in item?item.transactionId:item.purchaseToken;
    if(seen.has(receipt))continue;
    seen.add(receipt);
    if(!receipt)continue;
    try{
      const selection=typeof item==='string'?undefined:'transactionId' in item?
        {signedTransactionInfo:item.signedTransactionInfo}:{type:item.type};
      const result=await deliver(bridge,check,action,receipt,selection);
      if(result.member===true||result.state==='scheduled')active=true;
    }
    catch(error){
      if(bridge.apple&&action==='restore'&&error instanceof Error&&error.message==='purchase_conflict')conflict=error;
      failure=error;
    }
  }
  if(conflict)throw conflict;
  if(!active&&failure)throw failure;
  return active;
}
type Access={signedIn:boolean;identityVerified:boolean;memberUntil:number|null;passes?:Pass[]};
export async function recheckPurchases(bridge:Store,status:Access,check:Check,now=Date.now()){
  if(checkingOut||!bridge.available||!status.signedIn||!status.identityVerified)return false;
  // The server returns null once access expires, including a missed renewal.
  const soon=now+72*3600000;
  if(!bridge.apple&&status.memberUntil!==null&&status.memberUntil>soon&&
    !status.passes?.some(p=>p.state==='pending'||p.state==='ended'||p.endsAt<=soon))return false;
  return restorePurchases(bridge,check,'verify');
}
