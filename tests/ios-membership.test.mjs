import {fixtureNow} from './browser-clock.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {host,load,press,all,text} from './ios-host.mjs';
import {storeCountry} from '../modules/atlas-store-kit/storeCountry.ts';

const settle=()=>new Promise(setImmediate);
const handle=crypto.randomUUID(),endpoint='https://atlas.example/api/plan';
const supportedProducts=[{product:'pass',type:'pass',days:9},{product:'plan',type:'subscription'}];
const account={appAccountToken:handle,supportedProducts,today:'2032-03-01',latestDate:'2032-04-01',refundHashes:['a'.repeat(64)]};
const active={stored:true,state:'active',member:true};
const proof=transactionId=>({transactionId,signedTransactionInfo:'test.'+transactionId+'.proof'});
function fixture(zh=false,choices){
  const calls=[],events={},state={outcome:'purchased',receipt:active,owned:[],refunds:[]};
  const kit={
    products:async ids=>{
      assert.deepEqual(ids,['pass','plan']);
      return [{product:'plan',type:'subscription',name:zh?'会员订阅':'Helper plan',period:'P1M',price:'€6,49'},
        {product:'pass',type:'pass',name:zh?'旅行通行证':'Trip pass',price:'€2,49'},
        {product:'plan',type:'subscription',name:'No period',price:'unknown'},
        {product:'plan',type:'pass',name:'Wrong type',price:'unknown'},
        {product:'wrong',type:'pass',name:'Unlisted',price:'unknown'}];
    },
    buy:async(...args)=>{calls.push(['buy',...args]);return {status:state.outcome,...proof('123')}},
    unfinishedPass:async()=>state.unfinished,
    finish:async id=>{calls.push(['finish',id])},
    owned:async restore=>{calls.push(['owned',restore]);return state.owned.map(id=>typeof id==='string'?proof(id):id)},
    refunds:async(id,hashes)=>{assert.equal(id,handle);assert.deepEqual(hashes,account.refundHashes);return state.refunds},
    refund:async(...args)=>{calls.push(['refund',...args]);return 'submitted'},
    manage:async()=>calls.push(['manage']),
    addListener:(event,cb)=>{events[event]=cb;return {remove(){}}},
  };
  const billing=load('billing.ts',{'../modules/atlas-store-kit':{kit,choices}},async(url,init)=>{
    assert.equal(url,'https://atlas.example/api/membership/apple');
    assert.equal(init.redirect,'error');assert.equal(init.credentials,'omit');
    const data=JSON.parse(init.body);calls.push(data);
    if(data.action==='account')return Response.json(account);
    if(state.receipt instanceof Error)throw state.receipt;
    if(state.receipt instanceof Response)return state.receipt;
    return Response.json(state.receipt);
  });
  const client=load('membershipClient.ts',{'react-native':{AppState:{currentState:'active'}},'./billing':billing,
    './account':{plannerAccess:()=> 'key',myKey:()=> 'key'},'./endpoints':{planURL:endpoint},
    './helperStatus':{readStatus:async()=>({billing:true,playBilling:false,signedIn:true,identityVerified:true,
      memberUntil:fixtureNow()+30*86400000}),verifiedPurchases:()=>calls.push(['refresh'])}});
  const h=host(zh,{width:320,fontScale:2,dark:zh});
  const language=zh?'zh':'en',check=client.checkFor(language);
  const {Membership}=load('Membership.tsx',{...h.bindings,'./billing':billing,'./membershipClient':client,
    './TravelDates':{TravelDates:'TravelDates'},'./endpoints':{privacyURL:'privacy',termsURL:'terms',infoLink:(url,l)=>url+'/'+l},
    './externalLink':{openLink:async link=>calls.push(['open',link])}});
  return {kit,h,Membership,state,calls,billing,client,events,check};
}

test('StoreKit pending, cancellation, failed storage and successful delivery gate finish on a stored server response',async()=>{
  const {billing:b,check,state,calls}=fixture();
  const [plan,pass]=await b.store.products('en',supportedProducts);
  for(const outcome of ['cancelled','pending']){
    state.outcome=outcome;
    assert.equal(await b.purchase(b.store,plan,check),outcome);
    assert.equal(calls.length,2);
    assert.deepEqual(calls.pop(),['buy','plan',handle,'€6,49','P1M']);calls.length=0;
  }
  state.outcome='purchased';
  for(const receipt of [{member:true},new Error('offline')]){
    state.receipt=receipt;
    await assert.rejects(b.purchase(b.store,pass,check,'2032-03-02'));
    assert.deepEqual(calls.at(-1),{action:'verify',token:'key',language:'en',...proof('123'),startDate:'2032-03-02'});
    assert.ok(!calls.some(c=>c[0]==='finish'));
  }
  state.receipt=active;
  assert.equal(await b.purchase(b.store,plan,check),'active');
  assert.deepEqual(calls.slice(-2),[{action:'verify',token:'key',language:'en',...proof('123')},['finish','123']]);
});

test('a missing native proof never reaches the server and never finishes the transaction',async()=>{
  const {billing,check,state,calls,kit}=fixture();
  state.owned=[{transactionId:'123'}];
  await assert.rejects(billing.restorePurchases(billing.store,check),/store_retry/);
  assert.deepEqual(calls,[['owned',true]]);
  kit.buy=async()=>({status:'purchased',transactionId:'123'});
  const [offer]=await billing.store.products('en',supportedProducts);
  await assert.rejects(billing.purchase(billing.store,offer,check));
  assert.equal(calls.length,2);
  assert.equal(calls[1].action,'account');
});

test('an outside StoreKit purchase without a pass account still delivers its proof and finishes after storage',async()=>{
  const {billing,check,state,calls}=fixture(false,{
    unfinishedStart:()=>assert.fail('No account to match a scheduled date'),
    chooseStart:()=>assert.fail('No in-app selection to clear')
  });
  state.owned=['124'];
  state.unfinished=null;
  for(const action of ['verify','restore']){
    assert.equal(await billing.restorePurchases(billing.store,check,action),true);
    assert.deepEqual(calls.splice(0),[['owned',action==='restore'],
      {action,token:'key',language:'en',...proof('124')},['finish','124']]);
  }
});

test('an approved pass recovers its chosen future China day after relaunch without a saved receipt',async()=>{
  const values=new Map(),preferences=load('storePassChoice.ts',{'./storage':{
    read:key=>values.get(key),write:(k,v)=>values.set(k,v),removeKeys:keys=>keys.forEach(k=>values.delete(k))
  }});
  const first=fixture(false,preferences);
  first.state.outcome='pending';
  const b=first.billing,[,pass]=await b.store.products('en',supportedProducts);
  assert.equal(await b.purchase(b.store,pass,first.check,'2032-03-05'),'pending');
  assert.deepEqual([...values.values()],['2032-03-05']);
  const again=fixture(false,preferences);
  again.state.owned=['124'];
  again.state.unfinished={account:handle.toUpperCase(),product:'pass',completed:String(Date.parse('2032-03-03T16:00:00Z'))};
  assert.equal(preferences.unfinishedStart({...again.state.unfinished,account:crypto.randomUUID()}),undefined);
  assert.equal(preferences.unfinishedStart({...again.state.unfinished,completed:String(Date.parse('2032-03-05T01:00:00Z'))}),undefined);
  await again.client.checkOnOpen();
  assert.equal(again.calls[1].startDate,'2032-03-05');
  assert.deepEqual(again.calls[2],['finish','124']);
  assert.equal(values.size,0);
});

test('an Apple clock retry leaves the purchase unfinished until a fresh read confirms storage',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {billing,check,state,calls}=fixture();
  const [offer]=await billing.store.products('en',supportedProducts);
  state.receipt=Response.json({code:'store_retry'},{status:503});
  await assert.rejects(billing.purchase(billing.store,offer,check),/store_retry/);
  assert.ok(!calls.some(c=>c[0]==='finish'));
  state.owned=['123'];state.receipt=active;
  t.mock.timers.tick(15000);await settle();
  assert.deepEqual(calls.slice(-4),[['owned',false],{action:'verify',token:'key',language:'en',...proof('123')},['finish','123'],['refresh']]);
  assert.equal(calls.filter(c=>c[0]==='buy').length,1);
});

test('launch and updates drain unfinished items even for a long membership, only explicit Restore syncs',async()=>{
  const {billing:b,client,events,check,state,calls}=fixture();
  state.owned=['123','123'];
  await client.checkOnOpen();
  assert.deepEqual(calls,[['owned',false],{action:'verify',token:'key',language:'en',...proof('123')},['finish','123'],['refresh']]);
  calls.length=0;state.owned=['124'];events.purchase();await settle();
  assert.deepEqual(calls.slice(0,3),[['owned',false],{action:'verify',token:'key',language:'en',...proof('124')},['finish','124']]);
  calls.length=0;
  assert.equal(await b.restorePurchases(b.store,check),true);
  assert.deepEqual(calls,[['owned',true],{action:'restore',token:'key',language:'en',...proof('124')},['finish','124']]);
});

for(const zh of [false,true]){
  const t=(en,cn)=>zh?cn:en;
  test('Restore explains a live account conflict without exposing the other customer · '+t('en','zh'),async()=>{
    const {h,Membership,state,calls}=fixture(zh);
    const panel=h.mount(Membership);
    const view=()=>panel({member:false,dailyQuestionLimit:37,onRefresh:async()=>({})});
    view();await settle();
    state.owned=['124'];
    state.receipt=Response.json({code:'purchase_conflict',error:'private@example.org'},{status:409});
    press(view(),t('Restore purchases','恢复购买'));await settle();
    assert.match(text(view()),zh?/另一个 China Atlas 账号.*Apple.*Google.*邮箱.*删除/:/another China Atlas account.*Apple.*Google.*email.*delete/);
    assert.doesNotMatch(text(view()),/private@example/);
    assert.ok(!calls.some(c=>c[0]==='finish'));
    panel.unmount();
  });
  test('iPhone offers show store terms and daily allowance before checkout · '+t('en','zh'),async()=>{
    const {h,Membership,calls}=fixture(zh);
    const panel=h.mount(Membership);
    const view=()=>panel({member:false,dailyQuestionLimit:37,onRefresh:async()=>({})});
    view();await settle();
    const rows=all(view()).filter(el=>el.props.accessibilityRole==='radio');
    assert.equal(rows.length,2);
    for(const [i,el] of rows.entries()){
      const label=el.props.accessibilityLabel;
      assert.ok(label.includes('37')&&label.includes(i?'€6,49':'€2,49'));
      assert.ok(label.includes(i?t('Every month','每 1 个月'):t('9 days','9 天')));
      assert.ok(label.includes(i?t('Renews automatically until you cancel.','订阅将自动续订，直至你取消。'):t('No renewal','不会续订')));
      assert.ok(el.props.style.minHeight>=44&&el.props.style.minWidth>=44);
    }
    assert.doesNotMatch(text(view()),/android|google play|安卓|unlisted|wrong type|unknown/i);
    press(view(),t('Read full terms','阅读完整使用条款'));
    assert.deepEqual(calls.at(-1),['open',t('terms/en','terms/zh')]);
    press(view(),t('Terms','条款'));assert.match(text(view()),/37/);
    assert.equal(all(view()).filter(node=>node.props.children===t('Read full terms','阅读完整使用条款')).length,1);
    press(view(),t('Privacy','隐私'));assert.deepEqual(calls.at(-1),['open',t('privacy/en','privacy/zh')]);
    rows[1].props.onPress();press(view(),t('Join','开通会员'));await settle();
    assert.deepEqual(calls.at(-1),['finish','123']);
    press(view(),t('Restore purchases','恢复购买'));await settle();
    assert.deepEqual(calls.at(-1),['owned',true]);
    panel.unmount();
    const missing=h.mount(Membership),unknown=()=>missing({member:false});
    unknown();await settle();assert.equal(all(unknown()).filter(el=>el.props.accessibilityRole==='radio').length,0);
    assert.ok(text(unknown()).includes(t('Restore purchases','恢复购买')));
    missing.unmount();
  });
  test('iPhone management and refund sheets belong to the Apple account · '+t('en','zh'),async()=>{
    const {h,billing,Membership,state,calls}=fixture(zh);
    const status={enabled:true,identityVerified:true,signIn:{},member:true,memberUntil:null,appleSubscription:true,billing:true};
    const access=load('AssistantAccess.tsx',{...h.bindings,'./Membership':{Membership},'./billing':billing,
      './HelperConsent':{ConsentSetting:'ConsentSetting'},'./helperStatus':{useHelperStatus:()=>({status,refresh:async()=>{}})},
      './account':{useAccount:()=>({})},'./identityBridge':{nativeApple:{available:false},nativeGoogle:{}}});
    const settings=h.mount(access.AssistantAccess);
    const view=()=>settings({settings:true});
    const label=t('Manage App Store subscriptions','管理 App Store 订阅');
    press(view(),label);await settle();assert.deepEqual(calls.pop(),['manage']);
    status.appleSubscription=false;assert.ok(!text(view()).includes(label));
    state.refunds=[{transactionId:'202',product:'pass'},{transactionId:'203',product:'plan'}];
    const panel=h.mount(Membership),sheet=()=>panel({member:true,appleSubscription:true,dailyQuestionLimit:37});
    sheet();await settle();
    for(const [name,id] of [[t('Request a pass refund','申请通行证退款'),'202'],[t('Request a subscription refund','申请订阅退款'),'203']]){
      press(sheet(),name);await settle();assert.deepEqual(calls.at(-1),['refund',id,handle,account.refundHashes]);assert.match(text(sheet()),/48/);
    }
    panel.unmount();
  });
  test('web links to the configured iPhone listing with no purchase or restore controls · '+t('en','zh'),()=>{
    const {h,Membership,calls}=fixture(zh);
    h.native.Platform.OS='web';
    const url='https://apps.apple.com/app/id123456',panel=h.mount(Membership);
    const view=appStoreURL=>panel({member:false,appStoreURL});
    const label=t('Buy membership in the iPhone app.','可在 iPhone 应用中购买会员。');
    assert.ok(!text(view()).includes(label));
    const rendered=view(url);
    assert.doesNotMatch(text(rendered),/Join|Get pass|Restore purchases|Android|开通会员|购买通行证|恢复购买|安卓/);
    press(rendered,label);assert.deepEqual(calls,[['open',url]]);panel.unmount();
  });
}

test('Storefront only supplies the transient two-letter country hint and never appears in a body or URL',async()=>{
  const codes=['CHN','USA','GBR','HKG','DEU','XX','bad','000',null],sent=[];
  const access=load('providerAccess.ts',{'../modules/atlas-store-kit':{kit:{country:async()=>codes.shift()},storeCountry},
    './providerChoice':{updateProviders(){}},'./terms':{questionLimit:()=>undefined}},async(url,init)=>{
    assert.equal(url,endpoint+'/status');assert.equal(init.body,undefined);
    sent.push(init.headers['X-Atlas-Play-Country']);return Response.json({});
  });
  while(codes.length)await access.discoverProviders(endpoint);
  assert.deepEqual(sent,['CN','US','GB','HK','DE',undefined,undefined,undefined,undefined]);
});

test('Swift uses verified StoreKit 2 transactions and the foreground scene without finishing on purchase or restore',()=>{
  const swift=readFileSync('modules/atlas-store-kit/apple/AtlasStoreKitModule.swift','utf8');
  for(const name of ['.nonRenewable','.autoRenewable','product.displayPrice','product.displayName','subscriptionPeriod',
    'Transaction.updates','Transaction.unfinished','Transaction.currentEntitlements','.appAccountToken(uuid)',
    'if #available(iOS 17.0, *)','product.purchase(confirmIn: windowScene, options: options)','product.purchase(options: options)',
    'AppStore.showManageSubscriptions(in: scene())','tx.beginRefundRequest(in: scene())','Storefront.current?.countryCode'])
    assert.ok(swift.includes(name),name);
  assert.equal(swift.match(/AppStore\.sync\(/g).length,1);
  assert.ok(swift.includes('if restore { try await AppStore.sync() }'));
  assert.equal(swift.match(/\.finish\(\)/g).length,1);
  assert.match(swift,/pending\.removeValue\(forKey: id\).*await tx\.finish/);
  assert.equal(swift.match(/\.jwsRepresentation/g).length,2);
  assert.match(swift,/case \.verified\(let transaction\) = verification/);
  assert.match(swift,/case \.verified = result/);
  assert.equal(swift.match(/Self\.matches\(tx, uuid, hashes\)/g).length,2);
  assert.ok(swift.includes('SHA256.hash(data: data)')&&swift.includes('hashes.contains(hash)'));
  assert.doesNotMatch(swift,/Transaction\.all|jsonRepresentation|print\(|NSLog|Logger\(/);
});
