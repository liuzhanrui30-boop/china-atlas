import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {playStore,purchase,recheckPurchases,restorePurchases,validDate,waitingForPlay} from '../src/billing.ts';
import {billing} from '../modules/atlas-play-billing/index.ts';

function recorded(){
  const events=[],account=crypto.randomUUID().replaceAll('-','').repeat(2);
  const product=crypto.randomUUID(),offerToken=crypto.randomUUID(),purchaseToken=crypto.randomUUID();
  const receipt={product,purchaseToken,type:'pass'};
  const pass={product,type:'pass',offerToken,price:'Price from Play',name:'Name from Play'};
  const subscription={...pass,type:'subscription',product:crypto.randomUUID(),period:'P1M'};
  const allowed=[{product,type:'pass',days:6},{product:subscription.product,type:'subscription'}];
  const data={obfuscatedAccountId:account,today:'2031-01-01',latestDate:'2031-02-28',supportedProducts:allowed};
  const native={isAvailable:()=>true,products:async ids=>{events.push(ids);return [pass,subscription]},
    async buy(...args){events.push(args);return {status:'purchased',purchaseToken}},
    async owned(){events.push('owned');return [receipt,receipt]}};
  const check=async(action,token,selection)=>{
    events.push({action,token,selection});
    if(action==='account')return data;
    return {member:false,state:'scheduled'};
  };
  return {events,account,pass,subscription,allowed,data,native,check,receipt,bridge:playStore(native)};
}

test('the optional local Android module is pinned and never settles, persists or logs purchases',()=>{
  assert.equal(billing,null);
  assert.equal(playStore(null).available,false);
  const root='modules/atlas-play-billing/';
  const config=JSON.parse(readFileSync(root+'expo-module.config.json','utf8'));
  assert.deepEqual(config.platforms,['android']);
  const name=config.android.modules[0];
  const source=readFileSync(root+'android/src/main/java/'+name.replaceAll('.','/')+'.kt','utf8');
  const gradle=readFileSync(root+'android/build.gradle','utf8');
  assert.match(gradle,/com\.android\.billingclient:billing:9\.1\.0/);
  assert.match(gradle,/strictly '9\.1\.0'/);
  for(const method of ['enableAutoServiceReconnection','enablePendingPurchases','enableOneTimeProducts',
    'setObfuscatedAccountId','setOfferToken','queryProductDetailsAsync','queryPurchasesAsync','launchBillingFlow'])
    assert.ok(source.includes(method+'('),method);
  assert.match(source,/oneTimePurchaseOfferDetailsList/);
  assert.match(source,/Events\("purchase"\)/);
  assert.doesNotMatch(source,/acknowledgePurchase|consumeAsync|SharedPreferences|FileOutputStream|println\(|Log\.|sendEvent\([^\n]*[tT]oken/);
});

test('only complete native offers show, with store prices, localized periods and the configured pass duration',async()=>{
  const {pass,subscription,allowed,bridge,native,events}=recorded();
  for(const lang of ['en','zh']){
    const offers=await bridge.products(lang,allowed);
    assert.deepEqual(events.pop(),allowed.map(item=>item.product));
    assert.equal(offers[0].price,pass.price);
    assert.equal(offers[0].duration,lang==='zh'?'6 天':'6 days');
    assert.equal(offers[1].renewal,lang==='zh'?'每 1 个月':'Every month');
    const offer={...subscription,introductory:[{price:'Intro from Play',period:'P2W',cycles:2}]};
    native.products=async()=>[pass,subscription,offer,{...pass,offerToken:''},{...subscription,period:'invalid'},
      {...pass,price:''},{...pass,product:'unlisted'},{...subscription,product:pass.product}];
    const list=await bridge.products(lang,allowed);
    assert.equal(list.length,3);
    assert.match(list[2].renewal,/Intro from Play/);
    assert.equal(list[2].price,subscription.price);
    native.products=async ids=>{events.push(ids);return [pass,subscription]};
  }
  assert.deepEqual(await bridge.products('en',allowed.map(({type,product})=>({type,product}))),[
    {...subscription,renewal:'Every month'}]);
});

test('checkout supplies only the store offer and server account, verifying the token and selected day once',async()=>{
  const {account,pass,allowed,bridge,events,receipt,check,data,native}=recorded();
  const [offer]=await bridge.products('en',allowed);
  events.length=0;
  assert.equal(await purchase(bridge,offer,check,'2031-02-28'),'scheduled');
  assert.deepEqual(events,[{action:'account',token:undefined,selection:undefined},[pass.product,pass.offerToken,account],
    {action:'verify',token:receipt.purchaseToken,selection:{type:'pass',startDate:'2031-02-28'}}]);
  for(const date of ['2031-02-29','2031-03-01','2030-12-31','2031-01-00','tomorrow']){
    assert.equal(validDate(date,data.today,data.latestDate),false);
    await assert.rejects(purchase(bridge,offer,check,date),/invalid_start/);
  }
  allowed[0].days++;
  await assert.rejects(purchase(bridge,offer,check),/membership_unavailable/);
  allowed[0].days--;
  native.buy=async()=>({status:'cancelled'});
  assert.equal(await purchase(bridge,offer,check),'cancelled');
  native.buy=async()=>({status:'pending',purchaseToken:receipt.purchaseToken});
  assert.equal(await purchase(bridge,offer,async(...args)=>args[0]==='account'?data:{member:true,state:'pending'}),'pending');
  native.buy=async()=>({status:'failed',purchaseToken:receipt.purchaseToken});
  await assert.rejects(purchase(bridge,offer,check),/store_retry/);
  native.buy=async()=>({status:'unavailable'});
  await assert.rejects(purchase(bridge,offer,check),/membership_unavailable/);
});

test('already owned verifies only the old item, retries server consumption and never repeats checkout',async()=>{
  const {bridge,allowed,native,receipt,events,data}=recorded();
  const [offer]=await bridge.products('en',allowed);
  events.length=0;
  native.buy=async()=>{events.push('buy');return {status:'failed',alreadyOwned:true}};
  native.owned=async()=>[{...receipt,product:'unrelated',purchaseToken:'other'},receipt];
  const result=await purchase(bridge,offer,async(action,token,selection)=>{
    if(action==='account')return data;
    events.push([action,token,selection]);return {state:'expired',member:false};
  },'2031-01-10');
  assert.equal(result,'released');
  assert.deepEqual(events,['buy',['verify',receipt.purchaseToken,{type:'pass'}]]);
  const expired={product:receipt.product,state:'ended'};
  assert.equal(await waitingForPlay(bridge,[expired]),true);
  native.owned=async()=>[];
  assert.equal(await waitingForPlay(bridge,[expired]),false);
  for(const state of ['scheduled','pending','active'])assert.equal(await waitingForPlay(bridge,[{...expired,state}]),true);
  native.owned=async()=>{throw Error('offline')};
  await assert.rejects(waitingForPlay(bridge,[expired]),/offline/);
});

test('restore deduplicates owned items, rechecking a pass near expiry even with a longer subscription',async()=>{
  const {bridge,check,events,receipt}=recorded();
  const now=Date.now(),status={signedIn:true,identityVerified:true,memberUntil:now+100*86400000};
  assert.equal(await restorePurchases(bridge,check),true);
  assert.deepEqual(events.splice(0),['owned',{action:'restore',token:receipt.purchaseToken,selection:{type:'pass'}}]);
  for(const state of ['active','ended','pending']){
    assert.equal(await recheckPurchases(bridge,{...status,passes:[{state,endsAt:now+1}]},check,now),true);
    assert.deepEqual(events.splice(0),['owned',{action:'verify',token:receipt.purchaseToken,selection:{type:'pass'}}]);
  }
});

test('foregrounding during checkout cannot bind an undated receipt before the selected start',async()=>{
  const {bridge,check,native,allowed,events,receipt}=recorded();
  const [offer]=await bridge.products('en',allowed);
  const entered=Promise.withResolvers(),finish=Promise.withResolvers();
  native.buy=async()=>{entered.resolve();return finish.promise};
  const buying=purchase(bridge,offer,check,'2031-01-11');
  await entered.promise;
  assert.equal(await recheckPurchases(bridge,{signedIn:true,identityVerified:true,memberUntil:null},check),false);
  assert.ok(!events.includes('owned'));
  finish.resolve({status:'purchased',purchaseToken:receipt.purchaseToken});
  assert.equal(await buying,'scheduled');
  assert.equal(events.at(-1).selection.startDate,'2031-01-11');
});

test('annual prices and every introductory stage come from Play without a monthly equivalent',async()=>{
  const {subscription,allowed,bridge,native}=recorded();
  const annual={...subscription,period:'P1Y',price:'Annual price from Play',
    introductory:[{price:'Free stage',period:'P1W',cycles:1},{price:'Intro rate',period:'P3M',cycles:2}]};
  native.products=async()=>[annual,{...annual,period:'P99999999999999999999Y'},
    {...annual,introductory:[null]},{...annual,introductory:{}},
    {...annual,introductory:[{price:'Unconfirmed',period:'P3M',cycles:0}]}];
  for(const lang of ['en','zh']){
    const offers=await bridge.products(lang,allowed);
    assert.equal(offers.length,1);
    assert.equal(offers[0].price,annual.price);
    assert.equal(offers[0].renewal,lang==='zh'?
      'Free stage · 每 1 周 × 1 · Intro rate · 每 3 个月 × 2，之后续订价为 Annual price from Play · 每 1 年':
      'Free stage · Every week × 1 · Intro rate · Every 3 months × 2 · Then renews at Annual price from Play · Every year');
  }
});
