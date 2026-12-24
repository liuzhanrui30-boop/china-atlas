import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {compileFunction} from 'node:vm';
import React from 'react';
import ts from 'typescript';
import {places} from '../src/catalog.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {activityBack} from '../src/backOrder.ts';
import {service} from './service-fixture.mjs';
import {capabilities,storeOffers} from './store-fixture.mjs';
import {billingCases,billingFixture} from './play-warning-fixture.mjs';
import credits from '../src/guidePhotos.json' with {type:'json'};

// Run the screen functions and their event closures without loading a native
// binary. Substitute only the host, unloaded media and unrelated child pages.
function load(file,bindings,request=()=>assert.fail('Unexpected network access')){
  const url=new URL('../src/'+file,import.meta.url), local=createRequire(url);
  const {outputText}=ts.transpileModule(readFileSync(url,'utf8'),{fileName:file,compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,
  }});
  const result={};
  compileFunction(outputText,['exports','require','fetch'],{filename:file})(result,
    id=>Object.hasOwn(bindings,id)?bindings[id]:local(id),request);
  return result;
}

// Keep hook slots per mounted function. Every event below comes from the
// returned React element, including the Edit form and Modal.onRequestClose.
function host(){
  let slots,cursor;
  const hooks={
    ...React,
    useState(initial){
      const values=slots,i=cursor++;
      if(!(i in values))values[i]=typeof initial==='function'?initial():initial;
      return [values[i],value=>{values[i]=typeof value==='function'?value(values[i]):value}];
    },
    useRef(value){return hooks.useState(()=>({current:value}))[0]},
    useMemo:compute=>compute(),useContext:()=>'',
    useEffect(effect){if(!slots[cursor++]){slots[cursor-1]=true;effect()}},
    useLayoutEffect:effect=>effect(),
  };
  const mount=component=>{
    const state=[];
    return props=>{slots=state;cursor=0;return component(props)};
  };
  const native={Platform:{OS:'android'},Keyboard:{dismiss(){}},StyleSheet:{create:s=>s},
    useWindowDimensions:()=>({width:360,height:800,fontScale:1}),PanResponder:{create:panHandlers=>({panHandlers})},
    Animated:{Value:class{interpolate(){return 1}setValue(){}},View:'AnimatedView'},
    ...Object.fromEntries(['Modal','Pressable','View','Image','Text','TextInput','KeyboardAvoidingView','ScrollView'].map(s=>[s,s]))};
  const deps={react:hooks,'react-native':native,'./language':{useLanguage:()=>'en',useTranslate:()=>s=>s}};
  const ui=load('ui.tsx',{...deps,'./icons':{},'react-native-svg':{},'./motion':{mark:()=>({})},
    './theme':{palette:{},size:{},spacing:{},radius:{}},'./useSheetFocus':{useSheetFocus:()=>null},
    './useReducedMotion':{useReducedMotion:()=>true},'react-native-safe-area-context':{useSafeAreaInsets:()=>({top:0,bottom:0})}});
  return {mount,ui,bindings:{...deps,'./ui':ui}};
}
function all(element){
  if(Array.isArray(element))return element.flatMap(all);
  return React.isValidElement(element)?[element,...all(element.props.children)]:[];
}
function press(root,caption){
  const el=all(root).find(e=>e.props.children===caption&&e.props.onPress);
  assert.ok(el&&!el.props.disabled,caption);
  el.props.onPress();
}

test('sign-out clears memory and device storage before a slow response and while offline',async()=>{
  for(const offline of [false,true]){
    const syncURL='https://atlas.example/api/sync',token='a'.repeat(64);
    let saved=JSON.stringify({api:syncURL,key:token});
    const pending=Promise.withResolvers(),calls=[];
    const account=load('account.ts',{
      './endpoints':{syncURL},'./keyStore':{readKey:async()=>saved,storeKey:async value=>{saved=value}},
    },async(url,init)=>{
      assert.equal(url,syncURL);
      const body=JSON.parse(init.body);
      if(body.action==='read'){
        if(offline)throw Error('offline');
        return Response.json({room:'fixture',revision:0,owner:true});
      }
      calls.push({body,keepalive:init.keepalive,credentials:init.credentials,redirect:init.redirect});
      if(offline)throw Error('offline');
      return pending.promise;
    });
    await account.restoreAccount();
    assert.equal(account.myKey(),token);
    let cleared=false;
    const done=account.signOut().then(()=>{cleared=true});
    assert.equal(account.myKey(),'');
    await new Promise(setImmediate);
    const beforeNetwork=cleared;
    pending.resolve(Response.json({signedOut:true}));
    await done;
    assert.equal(beforeNetwork,true);
    assert.equal(saved,undefined);
    assert.deepEqual(calls,[{body:{action:'signOut',token},keepalive:true,credentials:'omit',redirect:'error'}]);
  }
});

function deletionScreen(bindings,account,openLink){
  return load('Cloud.tsx',{...bindings,'./AssistantAccess':{},'./HelperConsent':{},'./SharedReview':{},'./hosted':{},
    './teamRoute':{readRegionalCode:()=>undefined},'./regionStore':{},'./regionPlan':{},'./transfer':{},
    './catalog':{},'./planner':{},'./externalLink':{openLink},'./account':account
  }).Cloud;
}

for(const kind of ['local','worker'])test(kind+' app checks every Play billing state in both languages before showing the delete confirmation',async t=>{
  const {api,token,room,select}=await billingFixture(t,kind);
  const syncURL='https://atlas.example/api/sync';
  const client=load('account.ts',{
    './endpoints':{syncURL},'./keyStore':{readKey:async()=>JSON.stringify({api:syncURL,key:token})}
  },async(url,init)=>{
    assert.equal(url,syncURL);
    const data=JSON.parse(init.body);
    assert.ok(['read','prepareDelete'].includes(data.action));
    return api.send('/api/sync',data);
  });
  await client.restoreAccount();
  for(const zh of [false,true]){
    const {mount,bindings}=host();
    bindings['./language'].useLanguage=()=>zh?'zh':'en';
    let pending;
    const Cloud=deletionScreen(bindings,{...client,useAccount:()=>({snapshot:{room,owner:true,revision:0}}),
      reviewDeletion:()=>pending=client.reviewDeletion()},async()=>{});
    const render=mount(Cloud),view=()=>render({expanded:true,catalog:[]});
    const title=zh?'删除账号和本人创建的路线':'Delete account and owned route';
    const link=zh?'管理 Google Play 订阅':'Manage Google Play subscriptions';
    press(view(),zh?'设置':'Settings');
    for(const example of billingCases){
      select(example);
      assert.ok(!all(view()).some(el=>el.props.children===link));
      pending=undefined;
      press(view(),title);
      assert.ok(pending);
      await pending;
      const captions=all(view()).map(el=>el.props.children).filter(text=>typeof text==='string');
      const confirm=captions.indexOf((zh?'确认 · ':'Confirm · ')+title);
      assert.ok(confirm>=0);
      assert.equal(captions.includes(link),example.warn,JSON.stringify(example));
      assert.equal(captions.some(text=>text.includes(zh?'继续扣费':'keep charging')),example.warn);
      if(example.warn)assert.ok(captions.indexOf(link)<confirm);
      press(view(),'Cancel');
    }
  }
});

test('the account screen checks Play before confirming deletion and follows the billing warning flag',async()=>{
  for(const zh of [false,true])for(const member of [false,true,'unavailable']){
    const {mount,bindings}=host(),calls=[];
    bindings['./language'].useLanguage=()=>zh?'zh':'en';
    const snapshot={room:'home',owner:true,revision:0};
    const Cloud=deletionScreen(bindings,{
        useAccount:()=>({snapshot}),reviewDeletion:async()=>{
          calls.push('review');
          if(member==='unavailable')throw Error('offline');
          return member;
        },
        signOut:async()=>calls.push('signOut'),syncAction:async action=>calls.push(action)
    },async url=>{calls.push(url)});
    const render=mount(Cloud),view=()=>render({expanded:true,catalog:[]});
    const title=zh?'删除账号和本人创建的路线':'Delete account and owned route';
    const link=zh?'管理 Google Play 订阅':'Manage Google Play subscriptions';
    const confirm=(zh?'确认 · ':'Confirm · ')+title;
    const present=caption=>all(view()).some(el=>el.props.children===caption);
    press(view(),zh?'设置':'Settings');
    assert.equal(present(link),false);
    press(view(),title);
    await new Promise(setImmediate);
    assert.deepEqual(calls,['review']);
    assert.equal(present(confirm),member!=='unavailable');
    assert.equal(present(link),member===true);
    const warning=all(view()).some(el=>typeof el.props.children==='string'&&el.props.children.includes(zh?'继续扣费':'keep charging'));
    assert.equal(warning,member===true);
    if(member===true){
      press(view(),link);
      assert.deepEqual(calls,['review','https://play.google.com/store/account/subscriptions']);
    }
    if(member==='unavailable'){
      press(view(),zh?'退出登录':'Sign out');
      assert.equal(calls.at(-1),'signOut');
    }else{
      press(view(),confirm);
      assert.equal(calls.at(-1),'delete');
    }
  }
});

test('each reviewed cover, its one-tap detail and About use the same bilingual credit and links',()=>{
  const local=createRequire(import.meta.url),previous=local.extensions['.jpg'];
  local.extensions['.jpg']=(m,file)=>{m.exports=file.replaceAll('\\','/')};
  try{
    for(const language of ['en','zh']){
      const {mount,ui,bindings}=host();
      bindings['./language'].useLanguage=()=>language;
      const {hasGallery}=load('GuideHeader.tsx',bindings);
      const {GalleryHeader,GalleryCredits}=load('GuideGallery.tsx',{...bindings,'./sightPhotos':{
        sightPhoto:()=>42,sightAttribution:()=>({author:'Earlier cover',license:'CC0'}),
      }});
      const about=all(GalleryCredits({})).filter(el=>el.props.credit);
      assert.equal(about.length,81);
      const links=[];
      const openUrl=url=>links.push(url);
      const zh=language==='zh';
      const rows=Object.entries(credits);
      function check(city,place){
        assert.ok(hasGallery(city));
        const render=mount(GalleryHeader);
        const view=()=>render({city,place,openUrl});
        const next=page=>page.find(e=>e.props.label===(zh?'下一张照片':'Next photo')).props.onPress();
        const originalFirst=['temple-heaven','wall','wulingyuan','nanjing-road','army','chen-clan'].includes(place?.id);
        if(originalFirst){
          const first=all(view());
          assert.equal(first.find(e=>e.type===ui.HeroHeader).props.artwork.props.source,42);
          next(first);
        }
        const gallery=rows.filter(([,p])=>p.city===city&&(!place||p.sightId===place.id));
        if(!originalFirst)assert.ok(gallery[0][1].width>gallery[0][1].height,'Landscape lead for '+gallery[0][0]);
        for(const [id,p] of gallery){
          const caption=zh?p.captionZh:p.captionEn;
          const page=all(view());
          const art=page.find(e=>e.type===ui.HeroHeader).props.artwork;
          assert.ok(art.props.source.endsWith('/assets/guides/'+id+'.jpg'));
          assert.equal(art.props.caption,caption);
          if(id==='beijing-07'&&!place){
            art.props.fail();
            const failed=all(view()).find(e=>e.type===ui.HeroHeader).props.artwork;
            press(failed,'Retry photo');
            assert.equal(all(view()).find(e=>e.type===ui.HeroHeader).props.artwork.props.source,art.props.source);
          }
          assert.ok(!page.some(el=>el.type===ui.Sheet));
          const label=(zh?'照片来源':'Photo credits')+' · '+caption;
          page.find(e=>e.props.accessibilityLabel===label).props.onPress();
          const sheet=all(view()).find(e=>e.type===ui.Sheet);
          const full=all(sheet).find(e=>e.type==='Image');
          assert.equal(full.props.resizeMode,'contain',id);
          assert.equal(full.props.source.uri,art.props.source,id);
          const detail=all(sheet).find(e=>e.props.credit);
          assert.equal(detail.props.caption,caption);
          assert.equal(detail.props.credit.id,id);
          const entry=about.find(e=>e.props.credit.id===id);
          assert.equal(entry.props.credit,detail.props.credit);
          assert.equal(entry.props.caption,caption);
          const lines=all(detail.type(detail.props));
          assert.ok(lines.some(el=>el.props.children===p.author));
          assert.ok(lines.some(el=>el.props.children===p.license));
          for(const link of lines.filter(el=>el.props.accessibilityRole==='link'))link.props.onPress();
          assert.deepEqual(links.splice(0),[p.original,p.terms]);
          sheet.props.onClose();
          next(page);
        }
        if(place)assert.equal(all(view()).find(e=>e.type===ui.HeroHeader).props.artwork.props.source,42);
      }
      for(const city of new Set(rows.map(([,p])=>p.city)))check(city);
      for(const place of places.filter(place=>rows.some(([,p])=>p.sightId===place.id)))check(place.city,place);
      assert.equal(hasGallery('hohhot'),false);
    }
  }finally{
    if(previous)local.extensions['.jpg']=previous;
    else delete local.extensions['.jpg'];
  }
});

test('city and regional museum cards render the same drawn sight when there is no photo',()=>{
  const {bindings}=host();
  const museum=places.find(p=>p.id==='hh-museum');
  const photos={sightPhoto:()=>undefined};
  const {SightArt}=load('SightArt.tsx',{...bindings,'./sightPhotos':photos,
    'react-native-svg':{__esModule:true,default:'Svg',Circle:'Circle',Ellipse:'Ellipse',G:'G',Path:'Path',Rect:'Rect'}});
  const {StopArt}=load('StopArt.tsx',{...bindings,'./SightArt':{SightArt},'./sightPhotos':photos,
    './regionMedia':{images:{nm0:{source:42}},illustrations:{nm3:museum}}});
  for(const stop of [museum,'nm3']){
    const frame=StopArt({stop,style:{width:52,height:56}});
    const child=frame.props.children;
    assert.equal(child.type,SightArt);
    assert.equal(child.props.place,museum);
    const art=SightArt(child.props);
    assert.equal(art.props.testID,'illustration-hh-museum');
    assert.ok(all(art).some(el=>el.type==='Svg'));
    assert.ok(!all(art).some(el=>el.type==='Image'));
  }
  const photo=StopArt({stop:'nm0'});
  assert.equal(photo.type,'Image');
  assert.equal(photo.props.source,42);
});

test('Android Modal and Activity Back use the actual day, edit stack, planner navigation and root state',async()=>{
  assert.equal(JSON.parse(readFileSync('app.json','utf8')).expo.android.predictiveBackGestureEnabled,true);
  const {mount,ui,bindings}=host();
  const {useDayPage}=load('useDayPage.ts',bindings);
  const {DayPage}=load('DayPage.tsx',{...bindings,'./VisitNotices':load('VisitNotices.tsx',bindings),'./BookingWallet':{},'./Navigate':{},'./RegionalOutlook':{},
    './StopArt':{StopArt:'StopArt'},'./sendFile':{},'./sightGuides':{loadSightGuides:async()=>({})}});
  const {Planner}=load('TripPlanner.tsx',{...bindings,'./cityPhotos':{},'./PlanCities':{},'./PlanDates':{},
    './PlanOptions':{},'./PlanReview':{}});
  const stack=[{route:{name:'discover'},depth:0},{route:{name:'trips'},depth:1}];
  let screen={route:{name:'trips'},depth:2,tripView:'itinerary',tripId:'local'};
  const pop=()=>{screen=stack.pop();assert.ok(screen)};
  const navigation={current:undefined};
  const activity=()=>activityBack(screen,{planner:navigation.current?.back,page:pop});
  const source={trip:buildTrip({...defaultPreferences(),start:'2030-05-20'}),catalog:places};
  const selection=mount(()=>useDayPage('city/local',source.trip.days.length));
  const page=mount(DayPage);
  selection()[1](1);
  const props=()=>({source,index:selection()[0],onClose:()=>selection()[1](),onSelect:selection()[1]});
  page(props());
  await Promise.resolve();
  const timeline=mount(page(props()).type);
  const render=()=>timeline(page(props()).props);
  const row=()=>all(render()).find(e=>e.props.testID?.startsWith('day-item-visit:'));
  const edit=()=>all(render()).find(e=>e.type.name==='EditItem');
  const close=sheet=>{
    assert.equal(sheet.type,ui.Sheet);
    const modal=mount(ui.Sheet)(sheet.props);
    assert.equal(modal.type,'Modal');
    modal.props.onRequestClose();
  };
  row().props.onPress();
  assert.equal(row().props['aria-expanded'],true);
  press(render(),'Edit item');
  const editor=mount(edit().type);
  const form=()=>editor(edit().props);
  const field=()=>all(form()).find(e=>e.props.accessibilityLabel==='Start time');
  field().props.onChangeText('10:15');
  press(form(),'Replace visit');
  const picker=()=>all(form()).find(e=>e.type===ui.Sheet&&e.props.title==='Replace visit');
  assert.ok(picker());
  close(picker());
  assert.equal(picker(),undefined);
  assert.equal(field().props.value,'10:15');
  close(form());
  assert.equal(edit(),undefined);
  assert.equal(row().props['aria-expanded'],true);

  // A cancelled edge swipe terminates the day pan. RN does not issue a
  // committed Back on cancellation. Even a late touch release must do nothing.
  const pan=all(render()).find(e=>e.props.testID==='day-page-1').props;
  pan.onStartShouldSetPanResponderCapture({nativeEvent:{touches:[{pageX:1,pageY:140}]}});
  assert.equal(pan.onMoveShouldSetPanResponderCapture(null,{dx:95,dy:1,numberActiveTouches:1}),true);
  pan.onPanResponderTerminate();
  pan.onPanResponderRelease({nativeEvent:{pageX:96,pageY:141}});
  assert.equal(selection()[0],1);
  assert.equal(row().props['aria-expanded'],true);
  assert.equal(screen.depth,2);
  close(render());
  assert.equal(row().props['aria-expanded'],false);
  assert.equal(selection()[0],1);
  close(render());
  assert.equal(selection()[0],undefined);
  assert.equal(screen.depth,2);

  // Start the real planner from the itinerary, then use its published back
  // callback. The final planner step must pop exactly one screen.
  stack.push(screen);screen={route:{name:'plan'},depth:3};
  const planner=mount(Planner);
  const plan=()=>planner({entry:{city:'beijing'},catalog:places,favorites:[],navigation,onBack:pop,toTop(){}});
  press(plan(),'Next');
  assert.equal(plan().props.testID,'plan-step-2');
  assert.equal(activity(),true);
  assert.equal(plan().props.testID,'plan-step-1');
  assert.equal(screen.depth,3);
  assert.equal(activity(),true);
  navigation.current=undefined;
  assert.equal(screen.tripId,'local');
  assert.equal(activity(),true);
  assert.equal(screen.depth,1);
  assert.equal(activity(),true);
  assert.equal(screen.route.name,'discover');
  assert.equal(activity(),false);
  assert.equal(stack.length,0);
});

test('restoring on a new Android device with empty SecureStore finishes signed out without a request',async()=>{
  let reads=0;
  const store=load('keyStore.native.ts',{'expo-secure-store':{getItemAsync:async()=>{reads++;return null}}});
  const account=load('account.ts',{'./keyStore':store,'./endpoints':{syncURL:'/api/sync'},
    react:{useSyncExternalStore:(_,get)=>get()}});
  assert.equal(account.useAccount().restoring,true);
  await account.restoreAccount();
  assert.equal(reads,1);
  assert.deepEqual(account.useAccount(),{restoring:false,remembered:false,offline:false,epoch:0});
  assert.equal(account.myKey(),'');
  assert.equal(account.plannerAccess('/api/plan'),'');
});

test('a bundled notice shows its checked date and opens its source only on request in either language',()=>{
  const notices=JSON.parse(readFileSync('src/notices.json','utf8'));
  for(const [index,lang] of ['en','zh'].entries()){
    const {bindings,mount}=host();
    const {VisitNotices}=load('VisitNotices.tsx',{...bindings,'./language':{useLanguage:()=>lang,useTranslate:()=>s=>s}});
    const opened=[];
    const render=mount(VisitNotices);
    const show=(id,date)=>all(render({visits:[{id,date}],openUrl:url=>opened.push(url)}));
    const items=show('tianmen','2026-12-24');
    const record=notices.find(n=>n.id==='tianmen');
    assert.ok(items.some(e=>e.props.children===record.text[index]));
    const period=index?'2026 年 10 月 13 日起，恢复日期待定':'Since 13 October 2026, no end date announced';
    assert.ok(items.some(e=>e.props.children===(index?'临时调整':'Temporary change')));
    assert.ok(items.some(e=>e.props.children===period));
    assert.ok(!items.some(e=>e.props.accessibilityRole==='link'||e.props.children===record.detail[index]));
    const more=items.find(e=>e.props.accessibilityRole==='button');
    assert.equal(more.props.accessibilityState.expanded,false);
    more.props.onPress();
    const details=show('tianmen','2026-12-24');
    assert.ok(details.some(e=>e.props.children===record.detail[index]));
    assert.ok(details.some(e=>e.props.children===record.caution[index]));
    assert.ok(details.some(e=>e.props.children===(index?'核实于 2026 年 12 月 23 日':'Checked 23 December 2026')));
    const source=details.find(e=>e.props.accessibilityRole==='link');
    assert.equal(source.props.accessibilityLabel,(index?'查看来源':'View source')+' · '+period);
    assert.deepEqual(opened,[]);
    source.props.onPress();
    assert.deepEqual(opened,[record.source]);
    assert.ok(!show('sh-museum','2027-11-15').some(e=>e.props.accessibilityRole==='link'));
  }
});

for(const kind of ['local','worker'])test(kind+' app links a permanent key, restores email sessions and confirms sign-out on the server',async t=>{
  const api=service(t,kind,{ATLAS_IDENTITY_SECRET:crypto.randomUUID()});
  const syncURL='https://atlas.example/api/sync';
  let saved,code,fail=false;
  const bindings={react:{useSyncExternalStore:(_,get)=>get()},'./endpoints':{syncURL},
    './keyStore':{storeDevice:async()=>{},readDevice:async()=>null,readKey:async()=>saved,storeKey:async v=>{saved=v}}};
  const client=()=>load('account.ts',bindings,async(url,init)=>{
    assert.equal(url,syncURL);
    const data=JSON.parse(init.body);
    if(fail&&data.action==='signOutAll')return Response.json({});
    return api.send('/api/sync',data);
  });
  const original=client();
  await original.restoreAccount();
  await original.syncAction('create');
  const permanent=original.myKey(),room=original.useAccount().snapshot.room;
  assert.equal(original.useAccount().temporary,false);
  Object.assign(api.env,{ATLAS_EMAIL_SIGN_IN:'1',ATLAS_MAILER:{send:async v=>{code=v.code}}});
  const address='visitor@example.org';
  const link=await original.challenge('email','en',address);
  await link(code);
  assert.equal(original.myKey(),permanent);
  assert.equal(original.useAccount().temporary,false);
  await original.signOut();
  const session=client();
  await session.restoreAccount();
  const login=await session.challenge('email','zh',address);
  await login(code,true);
  const token=session.myKey();
  assert.notEqual(token,permanent);
  assert.equal(session.useAccount().snapshot.room,room);
  assert.equal(session.useAccount().temporary,true);
  assert.equal(JSON.parse(saved).temporary,true);
  // A pasted session must not be offered as a permanent backup.
  const other=client();
  await other.syncAction('read',token);
  assert.equal(other.useAccount().temporary,true);
  await session.remember(true);
  const restored=client();
  await restored.restoreAccount();
  assert.equal(restored.useAccount().temporary,true);
  assert.equal(restored.plannerAccess('/api/plan'),'');
  assert.equal(restored.plannerAccess(syncURL.replace('/sync','/plan')),token);
  fail=true;
  await assert.rejects(restored.signOutAll(),/unconfirmed/);
  assert.equal(restored.myKey(),token);
  fail=false;
  await restored.signOutAll();
  assert.equal(restored.myKey(),'');
  assert.equal(saved,undefined);
  assert.equal((await api.sync('read',{token})).status,401);
  assert.equal((await api.sync('read',{token:permanent})).status,200);
});

test('only usable sign-in methods appear and the browser identity script waits for a tap',async()=>{
  const {bindings,mount}=host();
  const native=bindings['react-native'].Platform;
  const calls=[];
  const proof=Object.assign(async value=>calls.push(['proof',value]),{nonce:'fixture-nonce'});
  let callback;
  const bridge={nativeGoogle:{available:false},nativeApple:{available:false},googleScript:async()=>{
    calls.push(['script']);
    return {initialize(options){callback=options.callback;calls.push([options.client_id,options.nonce])},
      renderButton(target){assert.equal(target.host,true)}};
  }};
  const {useMethods,VerifiedMethods,canSignIn}=load('AssistantAccess.tsx',{...bindings,
    './helperStatus':{},'./HelperConsent':{},'./Membership':{},'./identityBridge':bridge,
    './account':{useAccount:()=>({}),challenge:async provider=>{calls.push([provider]);return proof},
      googleWebClient:async()=>'public-client'}});
  const android=mount(useMethods)({signIn:{google:true,apple:true,email:false}});
  assert.equal(canSignIn(android),false);
  assert.equal(canSignIn(mount(useMethods)({signIn:{google:false,apple:false,email:true}})),true);
  native.OS='web';
  const web=mount(useMethods),status={signIn:{google:true}};
  assert.equal(canSignIn(web(status)),false);
  await new Promise(setImmediate);
  const methods=web(status);
  assert.equal(canSignIn(methods),true);
  const render=mount(VerifiedMethods),view=()=>render({methods,onDone:()=>calls.push(['done'])});
  assert.ok(!all(view()).some(el=>el.props.children==='Send email code'));
  assert.deepEqual(calls,[]);
  press(view(),'Continue with Google');
  const hostView=all(view()).find(el=>el.props.ref);
  hostView.props.ref.current={host:true};
  await new Promise(setImmediate);
  assert.deepEqual(calls,[['google'],['script'],['public-client','fixture-nonce']]);
  callback({credential:'recorded'});
  await new Promise(setImmediate);
  assert.deepEqual(calls.slice(-2),[['proof','recorded'],['done']]);
});

test('Android membership renders a localized offer only for an identified account and verifies purchases and restores',async()=>{
  const billing=load('billing.ts',{});
  for(const scenario of ['web','unavailable','missing ID','ready']){
    const {bindings,mount}=host(),calls=[];
    bindings['react-native'].Platform.OS=scenario==='web'?'web':'android';
    const store={available:scenario!=='unavailable',
      async products(){calls.push('products');return [{product:'member',type:'subscription',name:'Helper membership',price:'localized offer',renewal:'store renewal terms'}]},
      async buy(offer,id){calls.push(['buy',offer.product,id]);return 'recorded'},
      async owned(){calls.push('owned');return ['recorded']}};
    const checkFor=()=>async(action,receipt)=>{
      calls.push(action);
      return action==='account'?{obfuscatedAccountId:scenario==='missing ID'?'':'server ID',supportedProducts:[{product:'member',type:'subscription'}]}:{member:receipt==='recorded'};
    };
    const {Membership}=load('Membership.tsx',{...bindings,'./billing':{...billing,store},
      './membershipClient':{checkFor},'./externalLink':{},'./endpoints':{}});
    const render=mount(Membership),view=()=>render({member:false,onRefresh:()=>calls.push('refresh')});
    view();await new Promise(setImmediate);
    const captions=all(view()).map(el=>el.props.children);
    assert.ok(captions.includes('Terms')&&captions.includes('Privacy'));
    assert.equal(captions.includes('Join'),scenario==='ready');
    assert.equal(captions.includes('Restore purchases'),scenario==='ready');
    assert.equal(captions.includes('localized offer'),scenario==='ready');
    if(scenario==='ready'){
      assert.ok(captions.includes('store renewal terms'));
      press(view(),'Join');await new Promise(setImmediate);
      assert.ok(all(view()).some(el=>el.props.children==='Membership confirmed.'));
      press(view(),'Restore purchases');await new Promise(setImmediate);
      assert.deepEqual(calls,['account','products','account',['buy','member','server ID'],'verify','refresh','owned','restore','refresh']);
    }else{
      assert.ok(captions.includes(scenario==='web'?'Membership is available in the Android app.':'Membership is coming soon. No payment is needed.'));
      assert.deepEqual(calls,scenario==='missing ID'?['account']:[]);
    }
  }
});

test('no specialist form is reachable, and old local drafts are removed only by confirmed clearing',()=>{
  const app=readFileSync('App.tsx','utf8');
  const trip=readFileSync('src/TripViews.tsx','utf8');
  const form=readFileSync('src/PreviewForms.tsx','utf8');
  const labels=readFileSync('src/zh.json','utf8');
  assert.doesNotMatch([app,trip,form,labels].join('\n'),
    /Request human travel specialist|Request tailored help|申请定制协助|预约人工定制师|EXPO_PUBLIC_CONCIERGE_EMAIL|Request saved on this device|['"]planning['"]/i);
  assert.doesNotMatch(form,/\.\/storage|saveLocally|specialist-requests-v1|local-/);
  assert.equal(app.match(/specialist-requests-v1/g)?.length,1);
  assert.match(app,/opened\?\.type === 'clear'[\s\S]*local request drafts[\s\S]*?onPress=\{\(\) => \{[\s\S]*?removeKeys\(\[.*'specialist-requests-v1'/);
  assert.match(app,/webPreview && opened\?\.type === 'feedback' && <PreviewForm onClose=/);
  for(const [platform,enabled] of [['ios',true],['android',true],['web',false]]){
    const {bindings,mount}=host();
    bindings['react-native'].Platform.OS=platform;
    const {PreviewForm}=load('PreviewForms.tsx',{...bindings,'./sharing':{webPreview:enabled}});
    assert.equal(mount(PreviewForm)({onClose(){}}),null);
  }
});

test('preview feedback never invents a receipt when offline or sent to the wrong page',async()=>{
  const {bindings,mount}=host();
  bindings['react-native'].Platform.OS='web';
  let reply;
  const requests=[];
  const {PreviewForm}=load('PreviewForms.tsx',{...bindings,'./sharing':{webPreview:true}},async(url,init)=>{
    requests.push([url,init.method,JSON.parse(init.body)]);
    if(!reply)throw new TypeError('offline');
    return reply;
  });
  const render=mount(PreviewForm),view=()=>render({onClose(){}});
  const message=()=>all(view()).find(e=>e.props.accessibilityLabel==='What worked or got in your way?');
  message().props.onChangeText('Train times are hard to find.');
  const id=crypto.randomUUID();
  for(reply of [undefined,new Response(null,{status:503}),new Response('<html/>'),
    Response.json({id:'local-123'},{status:201}),Response.json({},{status:201})]){
    press(view(),'Send feedback');
    await new Promise(setImmediate);
    assert.ok(all(view()).some(el=>el.props.children==='Could not send. Your message is still here. Please try again.'));
    assert.ok(!all(view()).some(el=>el.props.children==='Feedback received'));
    assert.equal(message().props.value,'Train times are hard to find.');
  }
  reply=Response.json({id},{status:201});
  press(view(),'Send feedback');
  await new Promise(setImmediate);
  assert.ok(all(view()).some(el=>el.props.children===id));
  assert.ok(all(view()).some(el=>el.props.children==='Feedback received'));
  assert.deepEqual(requests,Array(6).fill(['/api/preview-inbox','POST',
    {kind:'feedback',details:'Train times are hard to find.',email:''}]));
});

for(const lang of ['en','zh'])test('320 px '+lang+' membership lists only priced, supported products in store order',async()=>{
  const zh=lang==='zh',billing=load('billing.ts',{});
  const [sub,pass,long]=storeOffers(zh);
  const join=zh?'开通会员':'Join',buy=zh?'购买通行证':'Get pass';
  const ends=zh?'到期自动结束，不会续订。':'Ends by itself. No renewal.';
  const renew=zh?'订阅将自动续订，可随时在 Google Play 取消。':'Renews automatically until you cancel in Google Play.';
  const {bindings,mount}=host();
  bindings['react-native'].useWindowDimensions=()=>({width:320,height:640,fontScale:1});
  bindings['./language'].useLanguage=()=>lang;
  let products,supported,calls;
  const store={available:true,
    async products(language){calls.push(['list',language]);return products},
    async buy(item,id){calls.push(['buy',item,id]);return 'fixture'},async owned(){return []}};
  const checkFor=()=>async(action,receipt)=>{
    calls.push(action);
    return action==='account'?{obfuscatedAccountId:'server ID',supportedProducts:capabilities(supported)}:{member:receipt==='fixture'};
  };
  const {Membership}=load('Membership.tsx',{...bindings,'./billing':{...billing,store},
    './membershipClient':{checkFor},'./externalLink':{},'./endpoints':{}});
  for(const [catalogue,expected,allowed=expected,revoked=false] of [
    [[],[]],[[sub],[sub]],[[pass],[pass]],[[sub,pass],[sub,pass]],[[long,sub,pass],[long,sub,pass]],
    [[{...sub,price:undefined},{...pass,price:'  '}],[],[sub,pass]],
    [[{...long,price:''},sub],[sub],[long,sub]],
    [[pass,sub],[sub],[sub]],[[pass],[],[sub]],[[pass],[pass],[pass],true],
  ]){
    products=catalogue;supported=allowed.slice().reverse();calls=[];
    const render=mount(Membership),view=()=>render({member:false,onRefresh:()=>calls.push('refresh')});
    view();await new Promise(setImmediate);
    const elements=all(view()),texts=elements.map(el=>el.props.children);
    const radios=()=>all(view()).filter(el=>el.props.accessibilityRole==='radio');
    assert.deepEqual(calls,['account',['list',lang]]);
    assert.equal(radios().length,expected.length);
    assert.equal(texts.includes(ends),expected.some(o=>o.type==='pass'));
    assert.equal(texts.includes(renew),expected.includes(sub));
    assert.equal(texts.includes(join),expected[0]?.type==='subscription');
    assert.equal(texts.includes(buy),expected[0]?.type==='pass');
    assert.ok(texts.includes(zh?'恢复购买':'Restore purchases'));
    for(const item of [sub,pass,long])assert.equal(texts.includes(item.name),expected.includes(item));
    for(const [index,item] of expected.entries()){
      const radio=radios()[index],parts=all(radio);
      const detail=item.type==='pass'?item.duration:item.renewal;
      for(const text of [item.name,item.price,detail,item.type==='pass'?ends:renew].filter(Boolean)){
        assert.ok(radio.props.accessibilityLabel.includes(text));
        assert.ok(parts.some(el=>el.props.children===text&&el.props.numberOfLines===undefined));
      }
      assert.ok(radio.props.style.minHeight>=44&&radio.props.style.minWidth>=44);
      radio.props.onPress();
      assert.deepEqual(radios().map(el=>el.props.accessibilityState.checked),expected.map((_,i)=>i===index));
    }
    if(!expected.length)continue;
    const item=expected.at(-1);
    if(revoked)supported=[sub];
    press(view(),item.type==='pass'?buy:join);await new Promise(setImmediate);
    assert.deepEqual(calls.slice(2),revoked?['account']:['account',['buy',item,'server ID'],'verify','refresh']);
    assert.ok(!all(view()).some(el=>[join,buy].includes(el.props.children)));
  }
});
