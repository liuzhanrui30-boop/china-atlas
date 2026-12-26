import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {compileFunction} from 'node:vm';
import React from 'react';
import ts from 'typescript';
import {displayDate} from '../src/dates.ts';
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
    useMemo:compute=>compute(),useContext:context=>context._currentValue,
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
  return load('Cloud.tsx',{...bindings,'../assets/mark.png':1,'./AssistantAccess':{},'./HelperConsent':{},'./SharedReview':{},'./hosted':{},
    './teamRoute':{readRegionalCode:()=>undefined},'./regionStore':{},'./regionPlan':{},'./transfer':{},
    './catalog':{},'./planner':{},'./externalLink':{openLink},'./account':account
  }).Cloud;
}

test('account details open on demand and the session warning only appears offline or after sign-out fails',async()=>{
  for(const zh of [false,true])for(const temporary of [false,true]){
    const {mount,bindings}=host();
    bindings['./language'].useLanguage=()=>zh?'zh':'en';
    const account={snapshot:{room:'home',owner:true,revision:0},temporary,offline:false};
    const render=mount(deletionScreen(bindings,{useAccount:()=>account,signOutAll:async()=>{throw Error('offline')}}));
    const view=()=>render({expanded:true,catalog:[]});
    const has=text=>all(view()).some(el=>el.props.children===text);
    const detail=temporary?(zh?'本次登录最长有效期为 30 天。':'This sign-in lasts up to 30 days.'):
      (zh?'登录密钥永久有效，退出登录后仍可使用。请妥善备份。':'Your sign-in key is permanent. Keep a copy even after you sign out.');
    const warning=zh?'登录可能仍然有效，最长 30 天。联网后请在所有设备上退出登录。':'You may stay signed in for up to 30 days. Sign out on all devices when online.';
    const local=zh?'行程、预订、备注和未同步的更改会保留在本机。':'Trips, bookings, notes and unsynced changes stay on this device.';
    press(view(),zh?'设置':'Settings');
    assert.ok(has(zh?'退出登录':'Sign out'));
    assert.ok(has(zh?'删除账号':'Delete account'));
    assert.ok(!has(detail)&&!has(warning)&&!has(local));
    press(view(),zh?'登录说明':'Sign-in details');
    assert.ok(has(detail)&&!has(warning)&&has(local));
    press(view(),zh?'收起登录说明':'Hide sign-in details');
    assert.ok(!has(detail)&&!has(local));
    press(view(),zh?'在所有设备上退出登录':'Sign out on all devices');
    await new Promise(setImmediate);
    assert.ok(has(warning));
    press(view(),zh?'完成':'Done');
    press(view(),zh?'设置':'Settings');
    assert.ok(!has(warning));
    account.offline=true;
    assert.ok(has(warning));
  }
});

test('backup settings expose just the current status until opened, in both languages',()=>{
  for(const zh of [false,true]){
    const {mount,bindings}=host(),events=[];
    const state={enabled:false,status:'off',notes:false,ask:value=>events.push(value),
      change:value=>events.push(value),download:()=>events.push('download'),retry:()=>events.push('retry')};
    bindings['./language'].useLanguage=()=>zh?'zh':'en';
    const {BackupSettings}=load('Backup.tsx',{...bindings,react:{...bindings.react,useSyncExternalStore:()=>state},
      './account':{},'./endpoints':{},'./storage':{},'./storageEvents':{},'./sendFile':{},
      './backupDevice':{copies:()=>[]},'./backupSync':{},'./backupSchema':{}});
    const render=mount(BackupSettings),view=()=>render({});
    const row=()=>all(view()).find(el=>el.props.accessibilityRole==='button');
    const label=()=>row().props.accessibilityLabel;
    assert.equal(label(),zh?'行程备份 · 已关闭':'Trip backup · Off');
    assert.equal(row().props.accessibilityState.expanded,false);
    assert.equal(all(view()).filter(el=>el.props.onPress).length,1);
    row().props.onPress();
    assert.equal(row().props.accessibilityState.expanded,true);
    press(view(),zh?'备份行程':'Back up trips');
    Object.assign(state,{enabled:true,status:'failed',message:'limit'});
    assert.equal(label(),zh?'行程备份 · 备份失败':'Trip backup · Failed');
    press(view(),zh?'重试备份':'Retry backup');
    Object.assign(state,{status:'saved',message:undefined});
    assert.equal(label(),zh?'行程备份 · 已备份':'Trip backup · Backed up');
    state.skipped=[{name:'North',reason:'passport'}];
    assert.equal(label(),zh?'行程备份 · 已备份，1 项未备份':'Trip backup · Backed up, 1 item left out');
    const details=()=>all(view()).some(el=>el.props.children===(zh?'North · 疑似护照号码':'North · Looks like a passport number'));
    assert.ok(details());
    row().props.onPress();assert.ok(!details());
    row().props.onPress();state.skipped=[];
    const toggle=()=>all(view()).find(el=>el.props.accessibilityRole==='switch');
    assert.equal(toggle().props.accessibilityState.checked,false);
    toggle().props.onPress();state.notes=true;toggle().props.onPress();
    press(view(),zh?'下载我的数据':'Download my data');
    press(view(),zh?'停止备份':'Stop backup');
    assert.deepEqual(events,['consent','retry','include','exclude','download','stop']);
    row().props.onPress();state.status='waiting';
    assert.equal(label(),zh?'行程备份 · 等待中':'Trip backup · Waiting');
    assert.equal(all(view()).filter(el=>el.props.onPress).length,1);
  }
});

test('S3c local trip forms accept phone and ticket prose and flag document numbers before saving',()=>{
  const {mount,bindings}=host();
  for(const [file,component,props,caption] of [
    ['RenameTrip.tsx','RenameTrip',{title:'Trip'},'Save'],
    ['StayCard.tsx','StayCard',{value:''},'Save hotel address'],
  ]){
    const render=mount(load(file,bindings)[component]),view=()=>render(props);
    if(component==='StayCard')press(view(),'Add hotel address');
    for(const [value,disabled] of [['Passport: ABC123',true],['Ticket 987654321',false],['Guide +86 138 1234 5678',false]]){
      all(view()).find(e=>e.type==='TextInput').props.onChangeText(value);
      assert.equal(!!all(view()).find(e=>e.props.children===caption).props.disabled,disabled,component);
    }
  }
});

test('a delayed sign-out failure warns only for the session that just ended on this device',async()=>{
  for(const outcome of ['offline','invalid','success','revoked','new sign-in','permanent key']){
    const syncURL='https://atlas.example/api/sync',pending=Promise.withResolvers();
    const temporary=outcome!=='permanent key';
    const account=load('account.ts',{
      './endpoints':{syncURL},'./keyStore':{readKey:async()=>JSON.stringify({api:syncURL,key:'a'.repeat(64),temporary}),storeKey:async()=>{}},
      react:{useSyncExternalStore:(_,read)=>read()},
    },async(url,init)=>{
      const {action}=JSON.parse(init.body);
      if(action==='read')return Response.json({room:'fixture',revision:0,owner:true,temporary});
      assert.equal(action,'signOut');
      return pending.promise;
    });
    await account.restoreAccount();
    const {mount,bindings}=host();
    const render=mount(deletionScreen(bindings,account));
    const view=()=>render({expanded:true,catalog:[]});
    const warned=()=>all(view()).some(el=>typeof el.props.children==='string'&&el.props.children.startsWith('Signed out on this device.'));
    press(view(),'Settings');
    press(view(),'Sign out');
    await new Promise(setImmediate);
    assert.equal(account.myKey(),'');
    assert.equal(warned(),false);
    if(outcome==='new sign-in')await account.syncAction('read','b'.repeat(64));
    if(outcome==='success')pending.resolve(Response.json({signedOut:true}));
    else if(outcome==='revoked')pending.resolve(new Response(null,{status:401}));
    else if(outcome==='invalid')pending.resolve(Response.json({}));
    else pending.reject(Error('offline'));
    await new Promise(setImmediate);
    assert.equal(warned(),outcome==='offline'||outcome==='invalid',outcome);
  }
});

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
    const title=zh?'删除账号':'Delete account';
    const link=zh?'管理 Google Play 订阅':'Manage Google Play subscriptions';
    const consequences=zh?'删除账号将移除个人备份、你拥有的共享行程和旅伴访问权限。已另存的副本与本机行程保留。操作不可撤销。':
      'Deletion removes your account, personal backups and the shared trip you own, including team access. Other people’s saved copies and local trips remain. This cannot be undone.';
    press(view(),zh?'设置':'Settings');
    for(const example of billingCases){
      select(example);
      assert.ok(!all(view()).some(el=>el.props.children===link));
      assert.ok(!all(view()).some(el=>el.props.children===consequences));
      pending=undefined;
      press(view(),title);
      assert.ok(pending);
      await pending;
      const captions=all(view()).map(el=>el.props.children).filter(text=>typeof text==='string');
      const confirm=captions.indexOf((zh?'确认 · ':'Confirm · ')+title);
      assert.ok(confirm>=0);
      assert.equal(captions.filter(text=>text===consequences).length,1);
      assert.equal(captions.filter(text=>text.includes(zh?'个人备份':'personal backups')).length,1);
      assert.ok(captions.indexOf(consequences)<confirm);
      assert.equal(captions.includes(link),example.warn,JSON.stringify(example));
      assert.equal(captions.some(text=>text.includes(zh?'继续扣费':'keep charging')),example.warn);
      if(example.warn)assert.ok(captions.indexOf(link)<confirm);
      press(view(),'Cancel');
      assert.ok(!all(view()).some(el=>el.props.children===consequences));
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
          return {subscription:member,pass:false};
        },
        signOut:async()=>calls.push('signOut'),syncAction:async action=>calls.push(action)
    },async url=>{calls.push(url)});
    const render=mount(Cloud),view=()=>render({expanded:true,catalog:[]});
    const title=zh?'删除账号':'Delete account';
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

test('guide content appears with its caption before JPEG decode and stays available without the gallery chunk',async()=>{
  for(const offline of [false,true]){
    const {mount,ui,bindings}=host();
    const part=Promise.withResolvers();
    const {GuideHeader}=load('GuideHeader.tsx',{...bindings,'./chunks':{chunk:()=>part.promise}});
    const render=mount(GuideHeader),body=React.createElement('GuideActions');
    const view=()=>all(render({city:'taipei',title:'Taipei',image:42,children:body,onBack(){}}));
    const pending=view();
    assert.equal(pending.find(e=>e.type===ui.HeroHeader).props.image,undefined);
    assert.ok(!pending.includes(body));
    if(offline)part.reject(Error('offline'));
    else part.resolve({GalleryHeader:'GalleryHeader'});
    await new Promise(setImmediate);
    const ready=view();
    assert.ok(ready.includes(body));
    assert.ok(ready.some(e=>e.type===(offline?ui.HeroHeader:'GalleryHeader')));
  }
});

test('single sight photos keep both captions without a counter, while galleries count and advance',t=>{
  const local=createRequire(import.meta.url);
  for(const ext of ['.jpg','.png']){
    const previous=local.extensions[ext];
    local.extensions[ext]=(m,file)=>{m.exports=file.replaceAll('\\','/')};
    t.after(()=>{if(previous)local.extensions[ext]=previous;else delete local.extensions[ext]});
  }
  for(const language of ['en','zh']){
    const {mount,bindings,ui}=host(),zh=language==='zh';
    bindings['./language'].useLanguage=()=>language;
    const {GalleryHeader}=load('GuideGallery.tsx',bindings);
    const counter=root=>all(root).filter(e=>e.type===ui.T&&Array.isArray(e.props.children)&&e.props.children.includes(' / '))
      .map(e=>e.props.children.join(''));
    const next=zh?'下一张照片':'Next photo';
    for(const id of ['jiuzhaigou','huanglong','badaling','tiananmen-square']){
      const place=places.find(p=>p.id===id),photo=Object.values(credits).find(p=>p.sightId===id);
      const caption=zh?photo.captionZh:photo.captionEn;
      const render=mount(GalleryHeader),view=()=>render({city:place.city,place});
      const bar=all(view()).find(e=>e.props.testID==='guide-caption');
      assert.ok(all(bar).some(e=>e.props.children===caption),id);
      assert.deepEqual(counter(bar),[],id);
      assert.ok(!all(bar).some(e=>e.props.label===next),id);
      all(bar).find(e=>e.props.accessibilityLabel===(zh?'照片来源':'Photo credits')+' · '+caption).props.onPress();
      const sheet=all(view()).find(e=>e.type===ui.Sheet);
      assert.ok(all(sheet).some(e=>e.props.caption===caption),id);
      assert.deepEqual(counter(sheet),[],id);
    }
    const render=mount(GalleryHeader),city='beijing',count=Object.values(credits).filter(p=>p.city===city).length;
    const first=render({city});
    assert.deepEqual(counter(first),['1 / '+count]);
    all(first).find(e=>e.props.label===next).props.onPress();
    const second=render({city});
    assert.deepEqual(counter(second),['2 / '+count]);
    const bar=all(second).find(e=>e.props.testID==='guide-caption');
    all(bar).find(e=>e.props.accessibilityLabel?.startsWith(zh?'照片来源 · ':'Photo credits · ')).props.onPress();
    assert.deepEqual(counter(all(render({city})).find(e=>e.type===ui.Sheet)),['2 / '+count]);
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
      const {GalleryHeader,GalleryCredits,SightCredit}=load('GuideGallery.tsx',{...bindings,'./sightPhotos':{
        sightPhoto:()=>42,sightAttribution:()=>({author:'Earlier cover',license:'CC0'}),
      }});
      const about=all(GalleryCredits({})).filter(el=>el.props.credit);
      assert.equal(about.length,Object.keys(credits).length);
      const links=[];
      const openUrl=url=>links.push(url);
      const zh=language==='zh';
      const rows=Object.entries(credits);
      function check(city,place){
        assert.ok(hasGallery(city));
        const render=mount(GalleryHeader);
        const drawing=React.createElement('Drawing',{testID:'illustration-'+place?.id});
        const view=()=>render({city,place,openUrl,artwork:drawing});
        const next=page=>page.find(e=>e.props.label===(zh?'下一张照片':'Next photo')).props.onPress();
        const originalFirst=['temple-heaven','wall','wulingyuan','nanjing-road','army','chen-clan'].includes(place?.id);
        if(originalFirst){
          const first=all(view());
          assert.equal(first.find(e=>e.type===ui.HeroHeader).props.artwork.props.source,42);
          next(first);
        }
        const gallery=rows.filter(([,p])=>p.city===city&&(!place||p.sightId===place.id));
        if(place){
          const credit=SightCredit({place,openUrl,children:'original'});
          if(originalFirst)assert.equal(credit,'original');
          else{
            assert.equal(credit.props.credit.id,gallery[0][0]);
            assert.equal(credit.props.caption,zh?gallery[0][1].captionZh:gallery[0][1].captionEn);
          }
        }
        if(!originalFirst){
          // These reviewed vertical leads use the marked crop. All other leads remain landscape.
          const portraits=['chengdu-92','harbin-09','dali-15','tianjin-01','qingdao-02','luoyang-13','yanji-04','yinchuan-47','kashgar-90','taipei-05'];
          const [id,lead]=gallery[0];
          assert.equal(lead.width>lead.height,!portraits.includes(id),id);
        }
        for(const [id,p] of gallery){
          const caption=zh?p.captionZh:p.captionEn;
          const page=all(view());
          const art=page.find(e=>e.type===ui.HeroHeader).props.artwork;
          assert.ok(art.props.source.endsWith('/assets/guides/'+id+'.jpg'));
          assert.equal(art.props.caption,caption);
          if(place?.outing){
            art.props.fail();
            const failed=all(view());
            assert.equal(failed.find(e=>e.type===ui.HeroHeader).props.artwork,drawing);
            assert.ok(!failed.some(e=>e.props.testID==='guide-caption'));
            press(failed,'Retry photo');
            assert.equal(all(view()).find(e=>e.type===ui.HeroHeader).props.artwork.props.source,art.props.source);
          }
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
          const credit=(zh?p.creditZh:p.creditEn)??p.author;
          assert.ok(credit.includes(p.author)&&lines.some(el=>el.props.children===credit),id);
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
      assert.equal(hasGallery('hohhot'),true);
      assert.equal(hasGallery(undefined),false);
      const museum=places.find(place=>place.id==='hh-museum');
      const art=React.createElement('Drawing');
      const page=mount(GalleryHeader)({city:'hohhot',place:museum,openUrl,artwork:art});
      assert.equal(page.props.artwork,art);
      assert.equal(SightCredit({place:museum,openUrl,children:art}),art);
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
  const {SightArt}=load('SightArt.tsx',{...bindings,'./sightPhotos':photos,'./DiscoverPhoto':{DiscoverPhoto:'Photo'},
    'react-native-svg':{__esModule:true,default:'Svg',Circle:'Circle',Ellipse:'Ellipse',G:'G',Path:'Path',Rect:'Rect'}});
  const {StopArt}=load('StopArt.tsx',{...bindings,'./SightArt':{SightArt},'./sightPhotos':photos,'./DiscoverPhoto':{DiscoverPhoto:'Photo'},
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
  const {Planner}=load('TripPlanner.tsx',{...bindings,'./DiscoverPhoto':{DiscoverPhoto:'Photo'},'./PlanCities':{},'./PlanDates':{},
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
    const period=index?'2026年10月13日起，恢复日期待定':'Since Oct 13, 2026, no end date announced';
    assert.ok(items.some(e=>e.props.children===(index?'临时调整':'Temporary change')));
    assert.ok(items.some(e=>e.props.children===period));
    assert.ok(!items.some(e=>e.props.accessibilityRole==='link'||e.props.children===record.detail[index]));
    const more=items.find(e=>e.props.accessibilityRole==='button');
    assert.equal(more.props.accessibilityState.expanded,false);
    more.props.onPress();
    const details=show('tianmen','2026-12-24');
    assert.ok(details.some(e=>e.props.children===record.detail[index]));
    assert.ok(details.some(e=>e.props.children===record.caution[index]));
    assert.ok(details.some(e=>e.props.children===(index?'核实于 2026年12月25日':'Checked Dec 25, 2026')));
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
  const bridge={nativeGoogle:{isAvailable:()=>false},nativeApple:{available:false},googleScript:async()=>{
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

test('Google needs an enabled server, a public web audience and a supported Android phone or browser',async()=>{
  for(const [platform,enabled,available,client,shown] of [
    ['android',true,true,'client',true],['android',true,false,'client',false],
    ['android',false,true,'client',false],['android',true,true,undefined,false],
    ['web',true,false,undefined,false],['web',false,true,'client',false],['ios',true,true,'client',false]
  ]){
    const {bindings,mount}=host();
    bindings['react-native'].Platform.OS=platform;
    const {useMethods}=load('AssistantAccess.tsx',{...bindings,'./account':{googleWebClient:async()=>client},
      './helperStatus':{},'./HelperConsent':{},'./Membership':{},
      './identityBridge':{nativeGoogle:{isAvailable:()=>available}}});
    const render=mount(useMethods),status={signIn:{google:enabled,email:true}};
    assert.equal(render(status).google,false);
    await new Promise(setImmediate);
    const methods=render(status);
    assert.equal(methods.google,shown);assert.equal(methods.email,true);
  }
});

test('Android sends only the Google credential for its unmodified nonce and never retries cancellation',async()=>{
  for(const status of ['token','cancelled','unavailable','failed']){
    const {bindings,mount}=host(),calls=[];
    const nonce=crypto.randomUUID(),token=crypto.randomUUID(),client='client';
    const proof=Object.assign(async(v,keep)=>calls.push([v,keep]),{nonce});
    const identity={nativeGoogle:{signIn:async(id,value)=>{calls.push([id,value]);return {status,token}}}};
    const {VerifiedMethods}=load('AssistantAccess.tsx',{...bindings,'./account':{useAccount:()=>({}),challenge:async()=>proof},
      './helperStatus':{},'./HelperConsent':{},'./Membership':{},'./identityBridge':identity});
    const methods={web:client,google:true,email:true,unavailable:()=>{methods.google=false}};
    const render=mount(VerifiedMethods),screen=()=>render({methods,onDone:()=>calls.push('done')});
    const button=all(screen()).find(e=>e.props.children==='Continue with Google');
    button.props.onPress();button.props.onPress();
    await new Promise(setImmediate);
    assert.deepEqual(calls,[[client,nonce],...status==='token'?[[token,true],'done']:[]]);
    const labels=all(screen()).map(el=>el.props.children).filter(c=>typeof c==='string');
    assert.ok(labels.includes('Send email code'));
    assert.equal(labels.includes('Continue with Google'),status!=='unavailable');
    assert.equal(labels.includes('Google is unavailable. Try email instead.'),['unavailable','failed'].includes(status));
    assert.ok(!labels.join(' ').includes(token));
  }
});

test('a slow Google callback cannot send a credential after switching to email',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {bindings,mount}=host();
  bindings['react-native'].Platform.OS='web';
  let callback,proofs=0;
  const proof=Object.assign(async()=>{proofs++},{nonce:crypto.randomUUID()});
  const {VerifiedMethods}=load('AssistantAccess.tsx',{...bindings,'./account':{useAccount:()=>({}),challenge:async()=>proof},
    './helperStatus':{},'./HelperConsent':{},'./Membership':{},'./identityBridge':{
      googleScript:async()=>({initialize:options=>{callback=options.callback},renderButton(){}})
    }});
  const render=mount(VerifiedMethods),screen=()=>render({methods:{web:'client',email:true,google:true}});
  press(screen(),'Continue with Google');
  all(screen()).find(e=>e.props.ref).props.ref.current={};
  await new Promise(setImmediate);
  const suggest=()=>all(screen()).some(el=>el.props.children==='Google is taking a while. Try email instead.');
  t.mock.timers.tick(7999);assert.ok(!suggest());
  t.mock.timers.tick(1);assert.ok(suggest());
  press(screen(),'Use email instead');callback({credential:crypto.randomUUID()});
  await new Promise(setImmediate);
  assert.equal(proofs,0);
  assert.ok(all(screen()).some(el=>el.props.children==='Send email code'));
});

test('pass eligibility, verification, restoration and scheduling omit the page referrer',async()=>{
  const url='https://atlas.example/api/membership/play';
  const {playCheck}=load('billing.ts',{},async(target,init)=>{
    assert.equal(target,url);
    assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(init.credentials,'omit');
    assert.equal(init.redirect,'error');
    return Response.json({action:JSON.parse(init.body).action});
  });
  const check=playCheck(url,'session','en',()=> 'session');
  const startDate='2032-05-05';
  assert.equal((await check('account')).action,'account');
  assert.equal((await check('verify','recorded-receipt',{type:'pass',startDate})).action,'verify');
  assert.equal((await check('restore','recorded-receipt',{type:'pass'})).action,'restore');
  const change={product:'trip-pass',startsAt:Date.parse('2032-05-03T00:00:00+08:00'),startDate};
  assert.equal((await check('schedule',undefined,change)).action,'schedule');
});

test('a membership lookup expires only the session used for that lookup',async()=>{
  let current='old',expired=0;
  const {playCheck}=load('billing.ts',{},async()=>Response.json({},{status:401}));
  const check=playCheck('/api/membership/play','old','en',()=>current,async()=>{expired++});
  await assert.rejects(check('account'),/sign_in_required/);
  assert.equal(expired,1);
  const late=check('account');
  current='new';
  await assert.rejects(late,/sign_in_required/);
  assert.equal(expired,1);
});

test('foreground retries obtain fresh owned receipts with backoff and stop when Play confirms',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const calls=[],refreshes=[];
  let attempts=0;
  const {checkOnOpen}=load('membershipClient.ts',{
    'react-native':{AppState:{currentState:'active'}},
    './account':{plannerAccess:()=> 'session',myKey:()=> 'session'},'./endpoints':{planURL:'https://atlas.example/api/plan'},
    './helperStatus':{readStatus:async()=>({playBilling:true,passes:[{state:'ended'}]}),verifiedPurchases:()=>refreshes.push('updated')},
    './billing':{store:{available:true},listenForPurchases:()=>({remove(){}}),
      playCheck:()=>async(_action,token)=>{
        calls.push(token);
        if(attempts<3)throw Error('store_retry');
        return {member:false,state:'expired'};
      },
      recheckPurchases:async(_bridge,_status,check)=>{await check('verify','owned-'+(++attempts));return false}}
  });
  await assert.rejects(checkOnOpen(),/store_retry/);
  t.mock.timers.tick(14999);assert.equal(calls.length,1);
  t.mock.timers.tick(1);await new Promise(setImmediate);assert.equal(calls.length,2);
  t.mock.timers.tick(29999);assert.equal(calls.length,2);
  t.mock.timers.tick(1);await new Promise(setImmediate);
  t.mock.timers.tick(600000);await new Promise(setImmediate);
  assert.deepEqual(calls,['owned-1','owned-2','owned-3']);
  assert.deepEqual(refreshes,['updated']);
});

for(const closeFirst of [true,false])test('backup consent waits when '+(closeFirst?'membership closes during checkout':'checkout finishes while membership stays open'),async()=>{
  const {bindings,mount}=host(),memory=new Map(),changes=[];
  const activity=load('membershipActivity.ts',{});
  const offer=storeOffers(false)[1],payment=Promise.withResolvers();
  let closeSheet,unsubscribe,purchases=0;
  const {Membership}=load('Membership.tsx',{...bindings,'./membershipActivity':activity,
    react:{...bindings.react,useLayoutEffect:effect=>{closeSheet??=effect()}},
    './TravelDates':load('TravelDates.tsx',bindings),'./endpoints':{},'./externalLink':{},
    './membershipClient':{checkFor:()=>async action=>action==='account'?
      {obfuscatedAccountId:'account',supportedProducts:capabilities([offer])}:{member:true}}});
  const store={available:true,products:async()=>[offer],buy(){purchases++;return payment.promise}};
  const member=mount(Membership),sheet=()=>member({channel:store,member:false,onRefresh:async()=>{}});
  sheet();await new Promise(setImmediate);

  // The backup chunk finishes loading after the membership sheet opens.
  const {BackupHost}=load('Backup.tsx',{...bindings,'./membershipActivity':activity,
    react:{...bindings.react,useSyncExternalStore(subscribe,get){
      unsubscribe??=subscribe(()=>changes.push(get()));
      return get();
    }},
    'react-native':{...bindings['react-native'],AppState:{addEventListener:()=>({remove(){}})}},
    './account':{myKey:()=> 'session'},'./endpoints':{},'./sendFile':{},
    './storageEvents':{watchStorage:()=>()=>{}},
    './storage':{read:key=>memory.get(key)??null,write:(key,value)=>memory.set(key,value)}});
  const render=mount(BackupHost),backup=()=>render({account:'account',refresh(){}});
  backup();assert.equal(backup(),null);
  press(sheet(),'Get pass');await new Promise(setImmediate);
  assert.equal(purchases,1);
  const finish=async()=>{payment.resolve(closeFirst?undefined:'receipt');await new Promise(setImmediate)};
  if(closeFirst)closeSheet();else await finish();
  assert.equal(backup(),null);
  assert.deepEqual(changes,[]);
  if(closeFirst)await finish();else closeSheet();
  assert.deepEqual(changes,[false]);
  assert.equal(backup().props.title,'Back up your trips?');
  press(backup(),'Not now');
  assert.equal(backup(),null);
  assert.equal(JSON.parse(memory.get('backup-state-v1')).choices.account,false);
  unsubscribe();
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
    const {Membership}=load('Membership.tsx',{...bindings,'./TravelDates':load('TravelDates.tsx',bindings),'./billing':{...billing,store},
      './membershipClient':{checkFor},'./externalLink':{},'./endpoints':{}});
    const render=mount(Membership),view=()=>render({playPasses:true,member:false,onRefresh:()=>calls.push('refresh')});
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
      assert.ok(captions.includes(scenario==='web'?'Trip passes are sold in the Android app.':'Membership isn’t available yet. No payment is needed.'));
      assert.deepEqual(calls,scenario==='missing ID'?['account']:[]);
    }
  }
});

for(const lang of ['en','zh'])test(lang+' pass start suggestion, editing, access states and deletion stay separate from billing warnings',async()=>{
  const zh=lang==='zh',t=(a,b)=>zh?b:a;
  const {bindings,mount}=host(),calls=[];
  bindings['./language'].useLanguage=()=>lang;
  bindings['react-native'].useWindowDimensions=()=>({width:320,height:640,fontScale:1.6});
  const offer=storeOffers(zh)[1],product=offer.product;
  const today='2030-05-03',tripStart='2030-05-08',latestDate='2030-05-20';
  const startsAt=Date.parse(tripStart+'T00:00:00+08:00'),endsAt=Date.parse('2030-05-19T00:00:00+08:00');
  const scheduled={product,today,latestDate,startsAt,endsAt,state:'scheduled'};
  const store={available:true,products:async()=>[offer],buy:async()=> 'recorded',owned:async()=>[]};
  const checkFor=()=>async(action,receipt,fields)=>{
    if(action==='account')return {today,latestDate,obfuscatedAccountId:'server ID',supportedProducts:capabilities([offer])};
    calls.push({action,receipt,fields});
    return {passes:[scheduled],state:'scheduled'};
  };
  const billing=load('billing.ts',{});
  const {TravelDates}=load('TravelDates.tsx',bindings);
  const {Membership}=load('Membership.tsx',{...bindings,'./TravelDates':{TravelDates},'./billing':{...billing,store},
    './membershipClient':{checkFor},'./externalLink':{},'./endpoints':{}});
  const render=mount(Membership);
  const view=pass=>render({tripStart,member:pass?.state==='active',passes:pass?[pass]:undefined,onRefresh:async()=>({passes:[scheduled]})});
  const buy=t('Get pass','购买通行证');
  const change=t('Change start date','更改生效日期');
  const captions=pass=>all(view(pass)).map(e=>e.props.children);
  view();await new Promise(setImmediate);
  for(const start of [undefined,'2030-05-02','2030-05-21',today,latestDate]){
    const fresh=mount(Membership),loadOffer=()=>fresh({tripStart:start,member:false,onRefresh:async()=>({})});
    loadOffer();await new Promise(setImmediate);
    const elements=all(loadOffer());
    assert.equal(elements.find(e=>e.type===TravelDates).props.start,start===latestDate?latestDate:today);
    assert.equal(elements.some(e=>e.props.children===t('Use trip start','按行程开始日')),start===today||start===latestDate);
    if(start===latestDate){
      press(loadOffer(),t('Start today','今天生效'));
      press(loadOffer(),buy);await new Promise(setImmediate);
      assert.deepEqual(calls.pop(),{action:'verify',receipt:'recorded',fields:{type:'pass',startDate:undefined}});
    }
  }
  const picker=pass=>all(view(pass)).find(e=>e.type===TravelDates).props;
  assert.equal(picker().start,tripStart);
  assert.deepEqual(picker().passWindow,{today,latestDate});
  for(const caption of [t('Start today','今天生效'),t('Use trip start','按行程开始日')]){
    const button=all(view()).find(e=>e.props.children===caption);
    assert.equal(button.props.mode,'soft');
  }
  press(view(),t('Start today','今天生效'));assert.equal(picker().start,today);
  press(view(),t('Use trip start','按行程开始日'));assert.equal(picker().start,tripStart);
  press(view(),buy);await new Promise(setImmediate);
  assert.deepEqual(calls.pop(),{action:'verify',receipt:'recorded',fields:{type:'pass',startDate:tripStart}});
  assert.ok(!captions(scheduled).includes(buy));
  press(view(scheduled),change);
  assert.equal(picker(scheduled).start,tripStart);
  assert.ok(!all(view(scheduled)).some(e=>e.props.onChangeText));
  const dates=mount(TravelDates),calendar=()=>dates(picker(scheduled));
  press(calendar(),'Change');
  const day=value=>all(calendar()).find(e=>e.props.accessibilityLabel===displayDate(value,lang));
  assert.equal(day(tripStart).props.accessibilityState.selected,true);
  for(const bound of [today,latestDate])assert.equal(day(bound).props.disabled,false);
  const save=t('Save start date','保存生效日期');
  for(const invalid of ['2030-05-02','2030-05-21']){
    assert.equal(day(invalid).props.disabled,true);
    day(invalid).props.onPress();
    assert.equal(picker(scheduled).start,tripStart);
    assert.ok(all(view(scheduled)).find(e=>e.props.children===save).props.disabled);
  }
  day('2030-05-12').props.onPress();
  assert.equal(picker(scheduled).start,'2030-05-12');
  press(view(scheduled),save);await new Promise(setImmediate);
  assert.deepEqual(calls.pop(),{action:'schedule',receipt:undefined,fields:{product,startsAt,startDate:'2030-05-12'}});
  for(const state of ['active','pending','ended']){
    const texts=captions({...scheduled,state});
    assert.ok(!texts.includes(change)&&!texts.includes(buy));
    assert.ok(texts.some(s=>typeof s==='string'&&s.includes(state==='active'?t('Last day: May 18, 2030','最后可用日：2030年5月18日'):'Google Play')));
    assert.equal(all(view({...scheduled,state})).find(e=>e.props.children===t('Restore purchases','恢复购买')).props.mode,'plain');
  }
  const Cloud=deletionScreen(bindings,{useAccount:()=>({snapshot:{room:'home',owner:true,revision:0}}),
    reviewDeletion:async()=>({pass:true,subscription:false})},async()=>assert.fail());
  const cloud=mount(Cloud),screen=()=>cloud({expanded:true,catalog:[]});
  press(screen(),t('Settings','设置'));press(screen(),t('Delete account','删除账号'));
  await new Promise(setImmediate);
  const lines=all(screen()).map(e=>e.props.children).filter(v=>typeof v==='string').join(' ');
  assert.match(lines,zh?/同一 Google 账号可恢复/:/remaining pass days with the same Google account/);
  assert.doesNotMatch(lines,/keep charging|继续扣费|Manage Google Play|管理 Google Play/);
});

for(const lang of ['en','zh'])test(lang+' pre-trip reminder uses the held pass instead of asking the traveller to buy again',()=>{
  const {mount,bindings}=host(),memory=new Map();
  bindings['./language'].useLanguage=()=>lang;
  const pass={state:'active',startsAt:Date.parse('2032-04-01T00:00:00+08:00'),endsAt:Date.parse('2032-04-10T00:00:00+08:00')};
  const {DepartureReminder}=load('DepartureReminder.tsx',{...bindings,
    './account':{useAccount:()=>({snapshot:{}})},'./helperStatus':{useHelperStatus:()=>({status:{passes:[pass]}})},
    './storage':{read:k=>memory.get(k),write:(k,v)=>memory.set(k,v)}});
  const first=mount(DepartureReminder)({});
  assert.equal(memory.size,0);
  const reminder=mount(first.type);
  assert.equal(reminder(first.props).props.children,lang==='zh'?'最后可用日：2032年4月9日':'Last day: Apr 9, 2032');
  pass.endsAt+=12*3600000;
  assert.equal(reminder(first.props).props.children,lang==='zh'?'通行证有效期至 2032年4月10日 12:00（中国时间）':'Ends Apr 10, 2032 at 12:00 China time');
  assert.equal(mount(DepartureReminder)({}),null);
  assert.deepEqual([...memory.entries()],[['departure-reminder-v1','yes']]);
});

test('the two pre-trip checklists share one local reminder and iPhone has no Play prompt',()=>{
  const memory=new Map();
  for(const os of ['ios','web','android']){
    for(const lang of ['en','zh']){
      const {mount,bindings}=host();
      bindings['react-native'].Platform.OS=os;
      bindings['./language'].useLanguage=()=>lang;
      memory.clear();
      const loadReminder=()=>load('DepartureReminder.tsx',{...bindings,
        './account':{useAccount:()=>({})},'./helperStatus':{},
        './storage':{read:k=>memory.get(k),write:(k,v)=>memory.set(k,v)}}).DepartureReminder;
      const Component=loadReminder(),first=mount(Component)({});
      if(os==='ios'){assert.equal(first,null);assert.equal(memory.size,0);continue}
      if(os==='web')assert.equal(first.props.children,lang==='zh'?'出发前请导出一份行程，方便离线查看。':'Export a copy of your trip before you leave so you can read it offline.');
      else assert.match(first.props.children,lang==='zh'?/出发前.*Google 登录/:/signing in with Google.*before you arrive/);
      assert.equal(mount(Component)({}),null);
      assert.equal(mount(loadReminder())({}),null);
      assert.deepEqual([...memory.entries()],[['departure-reminder-v1','yes']]);
    }
  }
  assert.match(readFileSync('src/TripViews.tsx','utf8'),/phase==='before'&&<DepartureReminder/);
  assert.match(readFileSync('src/RegionalJourney.tsx','utf8'),/today<plan.start&&<DepartureReminder/);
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

test('agency forms on both phones keep failed entries, require consent, and show only a confirmed receipt',async()=>{
  const {agency,fields,planningRanges,privateDetails}=await import('./agency-fixture.mjs');
  for(const platform of ['android','ios'])for(const zh of [false,true]){
    const {bindings,mount,ui}=host(),t=(en,cn)=>zh?cn:en;
    bindings['react-native'].Platform.OS=platform;
    bindings['./language'].useLanguage=()=>zh?'zh':'en';
    const requests=[],code='a'.repeat(64),trip=[{date:'2032-04-10',destination:t('Beijing','北京'),stops:[t('Palace Museum','故宫博物院')]}];
    const {AgencyForm}=load('AgencyForm.tsx',{...bindings,'./endpoints':{agencyURL:'/api/support'},
      './agencyTrip':{agencyTrip:()=>trip},'./agencyClient':{
        async submitAgency(url,body){
          assert.equal(url,'/api/support');requests.push(body);
          if(requests.length===1)throw Error('429');
          if(requests.length===2)throw Error('offline');
          return code;
        },
        async deleteAgency(url,receipt){assert.equal(receipt,code)}
      }});
    const render=mount(AgencyForm),view=()=>render({agency,currentTrip:{},onClose(){},openUrl(){}});
    const inputs=()=>all(view()).filter(x=>x.type==='TextInput');
    const options=()=>all(view()).filter(x=>typeof x.props.checked==='boolean');
    const caption=t('Send request','发送请求'),retry=t('Try again','重试');
    assert.deepEqual(options().map(x=>x.props.checked),[false,false]);
    assert.equal(inputs().length,5);
    for(const [i,el] of inputs().entries()){
      assert.ok(el.props.accessibilityLabel);
      assert.equal(el.props.value,'');
      el.props.onChangeText(Object.values(fields)[i]);
    }
    const send=()=>all(view()).find(x=>x.type===ui.Button&&x.props.children===caption);
    assert.ok(send().props.disabled);
    options()[1].props.change(true);
    assert.equal(send().props.disabled,false);
    for(const {dates,budget} of planningRanges){
      inputs()[0].props.onChangeText(dates);
      inputs()[3].props.onChangeText(budget);
      assert.equal(send().props.disabled,false,dates+' / '+budget);
    }
    for(const [index,original] of [[0,fields.dates],[3,fields.budget]]){
      for(const value of privateDetails){
        inputs()[index].props.onChangeText(value);
        assert.equal(send().props.disabled,true,value);
        assert.ok(all(view()).some(x=>x.props.children===t('Remove private details. Enter your email only in Contact email.',
          '请去掉私人信息，邮箱只填在“联系邮箱”中。')));
      }
      inputs()[index].props.onChangeText(original);
    }
    assert.equal(send().props.disabled,false);
    options()[0].props.change(true);
    assert.ok(send().props.disabled);
    assert.ok(all(view()).some(x=>x.props.children===t('Trip preview','行程预览')));
    assert.ok(all(view()).some(x=>x.props.children===t('Apr 10, 2032 · Beijing · Forbidden City (Palace Museum)',
      '2032年4月10日 · 北京 · 故宫（故宫博物院）')));
    options()[1].props.change(true);
    for(const [i,label] of [caption,retry].entries()){
      press(view(),label);
      await new Promise(setImmediate);
      assert.deepEqual(inputs().map(x=>x.props.value),Object.values(fields));
      assert.equal(requests.length,i+1);
      assert.ok(!all(view()).some(x=>x.props.children===code));
      assert.deepEqual(requests[i],{agency,...fields,trip});
    }
    press(view(),retry);
    await new Promise(setImmediate);
    assert.ok(all(view()).some(x=>x.props.children===code));
    assert.equal(inputs().length,0);
    press(view(),t('Delete request','删除请求'));
    press(view(),t('Confirm deletion','确认删除'));
    await new Promise(setImmediate);
    assert.ok(!all(view()).some(x=>x.props.children===code));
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

for(const lang of ['en','zh'])test(lang+' membership reads the daily limit from extended status for every offer, label and terms',async()=>{
  const zh=lang==='zh',products=storeOffers(zh).slice(0,2),{bindings,mount}=host();
  bindings['./language'].useLanguage=()=>lang;
  const store={available:true,products:async()=>products,owned:async()=>[]};
  const billing={...load('billing.ts',{}),store};
  const {Membership}=load('Membership.tsx',{...bindings,'./billing':billing,'./TravelDates':{},'./externalLink':{},'./endpoints':{},
    './membershipClient':{checkFor:()=>async()=>({obfuscatedAccountId:'test',supportedProducts:capabilities(products)})}});
  let value;
  const {readStatus}=load('helperStatus.ts',{...bindings,'./account':{},'./providerAccess':{playHeaders:async()=>({})},
    './endpoints':{planURL:'/api/plan'},'./billing':billing,'./providerChoice':{updateProviders(){}}},async(url,init)=>{
    assert.equal(url,'/api/plan/status');
    assert.equal(init.headers.Accept,'application/vnd.atlas.status+json');
    return Response.json({signedIn:true,identityVerified:true,playBilling:true,dailyQuestionLimit:value});
  });
  const fallback=zh?'可向小助手提问更多次，每日有上限。':'More Helper questions. Daily limits apply.';
  for(value of [37,1,undefined,null,0,-1,7.5,'37',true,Number.MAX_SAFE_INTEGER+1]){
    const valid=value===37||value===1;
    const status=await readStatus('test',new AbortController().signal);
    assert.equal(status.dailyQuestionLimit,valid?value:undefined);
    const render=mount(Membership),view=()=>render({...status,onRefresh:async()=>{}});
    view();await new Promise(setImmediate);
    const expected=valid?(zh?'每天最多可向小助手提问 '+value+' 次':
      'Up to '+value+' Helper '+(value===1?'question':'questions')+' a day'):fallback;
    const radios=all(view()).filter(el=>el.props.accessibilityRole==='radio');
    assert.equal(radios.length,2);
    for(const row of radios){
      assert.ok(row.props.accessibilityLabel.includes(expected));
      assert.equal(all(row).filter(el=>el.props.children===expected&&el.props.numberOfLines===undefined).length,1);
      if(valid)assert.ok(!row.props.accessibilityLabel.includes(fallback));
    }
    press(view(),zh?'条款':'Terms');
    const terms=all(view()).find(el=>typeof el.props.children==='string'&&
      el.props.children.includes(zh?'删除账号不会取消订阅':'Deleting your account does not cancel a subscription'));
    assert.ok(terms.props.children.includes(valid?expected:zh?'每日提问有上限。':'Daily question limits apply.'));
    if(valid)assert.match(terms.props.children,/UTC/);
  }
});

for(const lang of ['en','zh'])test('320 px '+lang+' membership lists priced, supported passes first, preserving order within each kind',async()=>{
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
  const {Membership}=load('Membership.tsx',{...bindings,'./TravelDates':load('TravelDates.tsx',bindings),'./billing':{...billing,store},
    './membershipClient':{checkFor},'./externalLink':{},'./endpoints':{}});
  for(const [catalogue,expected,allowed=expected,revoked=false] of [
    [[],[]],[[sub],[sub]],[[pass],[pass]],[[sub,pass],[pass,sub]],[[long,sub,pass],[long,pass,sub]],
    [[{...pass,product:'missing-days',duration:'Store duration'}],[],[{...pass,product:'missing-days'}]],
    [[{...sub,price:undefined},{...pass,price:'  '}],[],[sub,pass]],
    [[{...long,price:''},sub],[sub],[long,sub]],
    [[pass,sub],[sub],[sub]],[[pass],[],[sub]],[[pass],[pass],[pass],true],
  ]){
    products=catalogue;supported=allowed.slice().reverse();calls=[];
    const render=mount(Membership),view=()=>render({member:false,onRefresh:()=>calls.push('refresh')});
    view();await new Promise(setImmediate);
    const elements=all(view()),texts=elements.map(el=>el.props.children);
    const radios=()=>all(view()).filter(el=>el.props.accessibilityRole==='radio');
    assert.deepEqual(calls,allowed.length?['account',['list',lang]]:['account']);
    assert.equal(texts.includes(zh?'会员为可选服务。规划和保存行程免费。':'Membership is optional. You can plan and save trips for free.'),expected.length>0);
    assert.equal(texts.includes(zh?'可向小助手提问更多次，每日有上限。':'More Helper questions. Daily limits apply.'),expected.length>0);
    assert.equal(radios().length,expected.length);
    assert.equal(texts.includes(ends),expected.some(o=>o.type==='pass'));
    assert.equal(texts.includes(renew),expected.includes(sub));
    const single=expected.length===1;
    assert.equal(texts.includes(join),single&&expected[0].type==='subscription');
    assert.equal(texts.includes(buy),single&&expected[0].type==='pass');
    assert.deepEqual(radios().map(el=>el.props.accessibilityState.checked),expected.map(()=>single));
    assert.equal(texts.includes(zh?'恢复购买':'Restore purchases'),allowed.length>0);
    for(const item of [sub,pass,long])assert.equal(texts.includes(item.name),expected.includes(item));
    for(const [index,item] of expected.entries()){
      const radio=radios()[index],parts=all(radio);
      const days=capabilities([item])[0].days;
      const detail=item.type==='pass'?days+(zh?' 天':' days'):item.renewal;
      if(item.type==='pass'){
        assert.ok(radio.props.accessibilityLabel.indexOf(detail)<radio.props.accessibilityLabel.indexOf(item.price));
        assert.ok(parts.findIndex(el=>el.props.children===detail)<parts.findIndex(el=>el.props.children===item.price));
      }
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
    const days=capabilities([item])[0].days;
    const listed=item.type==='pass'?{...item,days,duration:days+(zh?' 天':' days')}:item;
    assert.deepEqual(calls.slice(2),revoked?['account']:['account',['buy',listed,'server ID'],'verify','refresh']);
    assert.ok(!all(view()).some(el=>[join,buy].includes(el.props.children)));
  }
});

function sessionClients(t,kind){
  let code;
  const api=service(t,kind,{ATLAS_IDENTITY_SECRET:crypto.randomUUID(),ATLAS_EMAIL_SIGN_IN:'1',
    ATLAS_MAILER:{send:async v=>{code=v.code}}});
  const syncURL='https://atlas.example/api/sync';
  const client=store=>load('account.ts',{react:{useSyncExternalStore:(_,get)=>get()},
    './endpoints':{syncURL},'./keyStore':store},(url,init)=>{
    assert.equal(url,syncURL);
    return api.send('/api/sync',JSON.parse(init.body));
  });
  const login=async(store,keep,app=client(store))=>{
    await app.restoreAccount();
    const complete=await app.challenge('email','en','guest@example.org');
    await complete(code,keep);
    return app;
  };
  return {client,api,login,syncURL};
}

function browserStorage(t){
  for(const name of ['localStorage','sessionStorage']){
    const before=Object.getOwnPropertyDescriptor(globalThis,name),data=new Map();
    Object.defineProperty(globalThis,name,{configurable:true,value:{
      setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k),clear:()=>data.clear(),
      values:()=>[...data.values()]
    }});
    t.after(()=>{if(before)Object.defineProperty(globalThis,name,before);else delete globalThis[name]});
  }
  return load('keyStore.ts',{});
}

for(const kind of ['local','worker']){
  test(kind+' a late translation refusal cannot clear a newer session or its consent',async t=>{
    const web=browserStorage(t),{api,login,syncURL}=sessionClients(t,kind);
    api.env.DEEPSEEK_API_KEY='fixture';
    const app=await login(web,true),old=app.myKey();
    const permission=createRequire(import.meta.url)('../src/consentStore.ts');
    permission.consent(true);
    const {requestTranslation}=load('translationRequest.ts',{'./account':app,'./endpoints':{syncURL}},(_,init)=>
      api.send('/api/language',JSON.parse(init.body),{
        headers:Object.fromEntries(new Headers(init.headers)),
        provider:async()=>{
          await app.signOutAll();
          await login(web,true,app);
          permission.consent(true);
          return Response.json({choices:[{finish_reason:'stop',message:{content:'请给我一杯茶。'}}]});
        }
      }));
    const result=await requestTranslation('https://atlas.example/api/language',false,
      {text:'A cup of tea, please.',language:'en',reverse:false},new AbortController().signal);
    assert.equal(result.error,'Sign-in or permission changed. Please try again.');
    assert.ok(app.myKey()&&app.myKey()!==old);
    assert.equal(JSON.parse(await web.readKey()).key,app.myKey());
    assert.equal(permission.agreed(),true);
    permission.consent(false);
  });

  for(const step of ['challenge','link'])
    test(kind+' a wrong link proof keeps sign-in but revocation during '+step+' clears it',async t=>{
      const web=browserStorage(t),{api,login}=sessionClients(t,kind);
      const app=await login(web,true),token=app.myKey();
      const challenge=()=>app.challenge('email','en','another@example.org');
      const finish=await challenge();
      await assert.rejects(finish('invalid'),/401/);
      assert.equal(app.myKey(),token);
      assert.equal(JSON.parse(await web.readKey()).key,token);
      assert.equal((await api.sync('signOut',{token})).status,200);
      await assert.rejects(step==='challenge'?challenge():finish('invalid'),/401/);
      assert.equal(app.myKey(),'');
      assert.equal(await web.readKey(),null);
    });

  for(const photo of [false,true])
    test(kind+' '+(photo?'photo':'text')+' translation waits for restore and switches to device only with permission',async t=>{
      const web=browserStorage(t),{api,client,login,syncURL}=sessionClients(t,kind);
      api.env.DEEPSEEK_API_KEY='fixture';
      const first=await login(web,true),token=first.myKey(),device=await first.installationId();
      sessionStorage.clear();
      const app=client(web),permission=createRequire(import.meta.url)('../src/consentStore.ts');
      const path=photo?'/api/sign':'/api/language',zh=photo;
      const body=photo?{language:'en',jpeg:readFileSync(new URL('../assets/sights/army.jpg',import.meta.url)).toString('base64')}:
        {text:'A cup of tea, please.',language:'en',reverse:false};
      const calls=[];
      let revoke=false;
      const {requestTranslation}=load('translationRequest.ts',{'./account':app,'./endpoints':{syncURL}},(url,init)=>{
        assert.equal(url,'https://atlas.example'+path);
        const headers=Object.fromEntries(new Headers(init.headers));
        calls.push(headers);
        return api.send(path,JSON.parse(init.body),{headers,provider:async()=>{
          if(revoke)assert.equal((await api.sync('signOut',{token})).status,200);
          const content=photo?JSON.stringify({items:[{original:'入口',translated:'Entrance'}]}):'请给我一杯茶。';
          return Response.json({choices:[{finish_reason:'stop',message:{content}}]});
        }});
      });
      const submit=()=>requestTranslation('https://atlas.example'+path,zh,body,new AbortController().signal);
      permission.consent(true);
      const restoring=app.restoreAccount();
      assert.ok((await submit()).data);
      await restoring;
      assert.equal(calls[0].authorization,'Bearer '+token);
      assert.equal(calls[0]['x-atlas-device'],undefined);
      assert.equal(await app.withdrawConsent(),true);
      assert.equal(await web.readKey(),null);
      assert.equal(permission.agreed(),false);
      assert.ok((await submit()).error);
      assert.equal(calls.length,1);
      permission.consent(true);
      await app.remember(true);
      assert.ok(await web.readKey());
      revoke=true;
      assert.equal((await submit()).error,zh?'登录已失效。请重新登录，或重试并使用本设备的翻译次数。':
        'Your sign-in ended. Sign in again or retry using this device’s translation allowance.');
      assert.equal(calls[1].authorization,'Bearer '+token);
      assert.equal(calls[1]['x-atlas-device'],undefined);
      assert.equal(app.myKey(),'');
      assert.equal(await web.readKey(),null);
      assert.equal(permission.agreed(),false);
      assert.ok((await submit()).error);
      assert.equal(calls.length,2);
      permission.consent(true);
      revoke=false;
      assert.ok((await submit()).data);
      assert.equal(calls.length,3);
      assert.equal(calls[2].authorization,undefined);
      assert.equal(calls[2]['x-atlas-device'],device);
      assert.equal(await app.installationId(),device);
      permission.consent(false);
    });

  test(kind+' an elapsed web sign-in reports only expiry and never hands the stale key back',async t=>{
    const web=browserStorage(t),{login,syncURL}=sessionClients(t,kind);
    await login(web,true);
    const previous=JSON.parse(await web.readKey());
    localStorage.setItem('china-atlas.signin.session.v1',JSON.stringify({...previous,expiresAt:Date.now()-1}));
    assert.deepEqual(JSON.parse(await web.readKey()),{api:syncURL,expired:true});
    assert.equal(await web.readKey(),null);
  });

  test(kind+' web sign-in is opt-in and a permanent key can only be kept in its tab',async t=>{
    const web=browserStorage(t),{api,client,login}=sessionClients(t,kind);
    const transient=await login(web);
    assert.ok(transient.myKey());
    assert.equal(await web.readKey(),null);
    await transient.signOut();
    api.env.ATLAS_EMAIL_SIGN_IN='0'; // Private-key creation is available in the legacy configuration.
    const permanent=client(web);
    await permanent.syncAction('create','',undefined,true);
    assert.equal(JSON.parse(await web.readKey()).key,permanent.myKey());
    assert.ok(!localStorage.values().some(v=>v.includes(permanent.myKey())));
    sessionStorage.clear();
    assert.equal(await web.readKey(),null);
  });

  for(const outcome of ['revoked','expired','local expiry','withdraw','signOut','signOutAll','delete'])
    test(kind+' remembered web session after closing the tab · '+outcome,async t=>{
      const web=browserStorage(t),{api,client,login,syncURL}=sessionClients(t,kind);
      const before=Date.now(),first=await login(web,true),token=first.myKey();
      sessionStorage.clear();
      const saved=JSON.parse(await web.readKey());
      assert.deepEqual(saved,{api:syncURL,key:token,temporary:true,expiresAt:saved.expiresAt});
      assert.ok(saved.expiresAt>=before+30*86400000&&saved.expiresAt<=Date.now()+30*86400000);
      if(outcome==='revoked')assert.equal((await api.sync('signOut',{token})).status,200);
      if(outcome==='expired')api.db.prepare('UPDATE atlas_sessions SET expires=0').run();
      if(outcome==='local expiry')localStorage.setItem('china-atlas.signin.session.v1',JSON.stringify({...saved,expiresAt:before}));
      const next=client(web);
      await next.restoreAccount();
      if(outcome==='revoked'||outcome==='expired'||outcome==='local expiry'){
        if(outcome!=='local expiry')assert.equal((await api.sync('read',{token})).status,401);
        assert.equal(next.useAccount().snapshot,undefined);
        assert.equal(next.useAccount().expired,true);
        assert.equal(next.myKey(),'');
      }else{
        assert.equal(next.myKey(),token);
        assert.equal(next.useAccount().snapshot.room,first.useAccount().snapshot.room);
        assert.equal(JSON.parse(await web.readKey()).expiresAt,saved.expiresAt);
        if(outcome==='withdraw'){
          localStorage.setItem('china-atlas:helper-consent-v1','yes');
          assert.equal(await next.withdrawConsent(),true);
          assert.equal(localStorage.getItem('china-atlas:helper-consent-v1'),null);
          assert.equal(next.useAccount().remembered,false);
        }else if(outcome==='delete')await next.syncAction('delete');
        else await next[outcome]();
      }
      await new Promise(setImmediate);
      assert.equal(await web.readKey(),null);
      assert.ok(!localStorage.values().some(v=>v.includes(token)));
      const reopened=client(web);
      await reopened.restoreAccount();
      assert.equal(reopened.myKey(),'');
    });

  test(kind+' only the Atlas session reaches storage and credential state clears on exit',async t=>{
    const web=browserStorage(t),{api,syncURL}=sessionClients(t,kind);
    const stored=[],cleared=[];
    const keyStore={...web,storeKey:value=>{stored.push(value);return web.storeKey(value)}};
    const privateInfo=['private@example.org','Fixture Visitor',crypto.randomUUID()];
    let delivered;
    api.env.ATLAS_MAILER={send:async data=>{delivered=data.code}};
    const client=load('account.ts',{react:{useSyncExternalStore:(_,get)=>get()},'./keyStore':keyStore,
      './endpoints':{syncURL},'../modules/atlas-google-sign-in':{clear:async()=>cleared.push(true)}},
      async(url,init)=>{
        const body=JSON.parse(init.body);
        if(body.action==='signIn'&&body.provider==='google'){
          assert.equal(body.idToken,privateInfo[2]);
          return Response.json({error:privateInfo.join(' ')},{status:401});
        }
        return api.send('/api/sync',body);
      });
    await client.restoreAccount();
    api.env.ATLAS_GOOGLE_CLIENT_ID='fixture';
    const google=await client.challenge('google','en');
    await assert.rejects(google(privateInfo[2],true),{message:'401'});
    assert.equal(stored.length,0);
    for(const action of ['signOut','signOutAll','delete']){
      const login=await client.challenge('email','en',privateInfo[0]);
      await login(delivered,true);
      assert.equal(JSON.parse(await web.readKey()).key,client.myKey());
      if(action==='delete')await client.syncAction('delete');
      else await client[action]();
      assert.equal(await web.readKey(),null);
    }
    assert.equal(cleared.length,3);
    for(const value of privateInfo)assert.ok(!JSON.stringify(stored).includes(value));
  });

  test(kind+' native sign-in automatically uses device-only secure storage',async t=>{
    const {api,client,login}=sessionClients(t,kind),secure=new Map();
    const native=load('keyStore.native.ts',{'expo-secure-store':{
      WHEN_UNLOCKED_THIS_DEVICE_ONLY:42,
      getItemAsync:async k=>secure.get(k)??null,
      setItemAsync:async(k,v,options)=>{assert.equal(options.keychainAccessible,42);secure.set(k,v)},
      deleteItemAsync:async k=>secure.delete(k)
    }});
    const first=await login(native,false),next=client(native);
    assert.ok(first.useAccount().remembered);
    await next.restoreAccount();
    assert.equal(next.myKey(),first.myKey());
    await next.signOutAll();
    assert.equal(await native.readKey(),null);
    api.env.ATLAS_EMAIL_SIGN_IN='0'; // Private-key creation is available in the legacy configuration.
    const permanent=client(native);
    await permanent.syncAction('create');
    assert.equal(JSON.parse(await native.readKey()).key,permanent.myKey());
    await permanent.signOut();
    await new Promise(setImmediate);
    assert.equal(await native.readKey(),null);
  });
}


for(const kind of ['local','worker']){
  test(kind+' Helper retries one lost reply across a restart, including the last free answer',async t=>{
    const web=browserStorage(t),{api,login,client}=sessionClients(t,kind);
    api.env.DEEPSEEK_API_KEY='fixture';
    const original=await login(web,true),token=original.myKey();
    api.db.exec('UPDATE atlas_travelers SET free_used=4');
    const question='Which tea is mild?',ids=[];
    let calls=0,chat={lines:[]};
    const provider=()=>{
      calls++;
      return Response.json({choices:[{finish_reason:'stop',message:{content:'Green tea.'}}]});
    };
    async function run(app,close){
      const status=await (await api.status(app.myKey())).json();
      assert.equal(status.freeQuestionsLeft,close?1:0);
      const result=Promise.withResolvers();
      const {mount,AIPlanner}=plannerScreen(t,status,app.myKey(),async(_,init)=>{
        const body=JSON.parse(init.body);
        ids.push(body.requestId);
        const reply=await api.send('/api/plan',body,{provider});
        assert.equal(reply.status,200);
        if(close){
          // The original screen and its transport disappear before delivery.
          result.resolve();
          throw Error('App closed');
        }
        return reply;
      });
      const render=mount(AIPlanner);
      const elements=all(render({initialText:question,onText:()=>{},session:chat,device:{row:{key:'city/demo'}},
        update:value=>{chat=value;result.resolve()}}));
      elements.find(e=>e.props.accessibilityLabel==='Send').props.onPress();
      await result.promise;
      await new Promise(setImmediate);
    }
    await run(original,true);
    assert.equal(chat.lines.length,0);
    const stored=localStorage.getItem('china-atlas:pending-metered-v1');
    assert.ok(stored&&!stored.includes(question)&&!stored.includes(token));
    sessionStorage.clear();
    const reopened=client(web);
    await reopened.restoreAccount();
    assert.equal(reopened.myKey(),token);
    await run(reopened,false);
    assert.equal(chat.lines.at(-1).content,'Green tea.');
    assert.match(ids[0],/^[0-9a-f]{32}$/);
    assert.deepEqual(ids,[ids[0],ids[0]]);
    assert.equal(calls,1);
    assert.equal(localStorage.getItem('china-atlas:pending-metered-v1'),null);
    assert.deepEqual({...api.db.prepare('SELECT free_used,answered_today FROM atlas_travelers').get()},
      {free_used:5,answered_today:1});
    assert.equal(api.db.prepare('SELECT questions FROM atlas_daily').get().questions,1);
  });

  test(kind+' a dropped translation reply retries once with one ID, then a new send gets a new ID',async t=>{
    const web=browserStorage(t),{api,login,syncURL}=sessionClients(t,kind);
    api.env.DEEPSEEK_API_KEY='fixture';
    const app=await login(web,true),ids=[];
    const permission=createRequire(import.meta.url)('../src/consentStore.ts');
    permission.consent(true);t.after(()=>permission.consent(false));
    let calls=0;
    const {requestTranslation}=load('translationRequest.ts',{'./account':app,'./endpoints':{syncURL}},async(_,init)=>{
      const body=JSON.parse(init.body);
      ids.push(body.requestId);
      const response=await api.send('/api/language',body,{headers:Object.fromEntries(new Headers(init.headers)),
        provider:()=>{calls++;return Response.json({choices:[{finish_reason:'stop',message:{content:'请给我一杯茶。'}}]})}});
      if(ids.length===1)throw new TypeError('Reply lost');
      return response;
    });
    const submit=()=>requestTranslation('https://atlas.example/api/language',false,
      {text:'A cup of tea, please.',language:'en',reverse:false},new AbortController().signal);
    assert.equal((await submit()).data.translation,'请给我一杯茶。');
    assert.equal(ids.length,2);assert.equal(ids[0],ids[1]);assert.equal(calls,1);
    assert.equal(api.db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots').get().n,1);
    assert.equal((await submit()).data.translation,'请给我一杯茶。');
    assert.notEqual(ids[2],ids[1]);assert.equal(calls,2);
  });
}

function plannerScreen(t,status,token,request,zh=false,account,refresh=async()=>({...status})){
  const {mount,bindings}=host();
  // Run the screen effects, leaving layout to the browser tests.
  const original=Object.getOwnPropertyDescriptor(globalThis,'requestAnimationFrame');
  globalThis.requestAnimationFrame=()=>1;
  t.after(()=>{if(original)Object.defineProperty(globalThis,'requestAnimationFrame',original);else delete globalThis.requestAnimationFrame});
  const Membership=()=>null,AssistantTools=()=>null;
  const {AIPlanner}=load('AIPlanner.tsx',{
    ...bindings,'./language':{...bindings['./language'],useLanguage:()=>zh?'zh':'en'},
    './meteredRequest':load('meteredRequest.ts',{}),
    './account':account??{useAccount:()=>({snapshot:{}}),plannerAccess:()=>token},
    './helperStatus':{useHelperStatus:()=>({status:status&&{...status},lost:!status,refresh})},
    './AssistantAccess':{useMethods:()=>status?.signIn,canSignIn:()=>!!status},'./Membership':{Membership},
    './AssistantTools':{AssistantTools},'./motion':{mark:()=>({}),order:()=>({})},'./DraftStrip':{},
    './DraftPreview':{},'./ProposalCard':{},'./HelperConsent':{},'./Report':{Report:()=>null},
    './CostSummary':{},'./regionMedia':{},'./TravelArt':{},'./consentStore':{agreed:()=>true},
    './endpoints':{planURL:'/api/plan'},'./tripHub':{hubTitle:()=> 'Beijing'},'./helperApply':{proposalState:()=>({})},
    './helperTrip':{...createRequire(import.meta.url)('../src/helperTrip.ts'),tripContext:()=>undefined}
  },request);
  return {mount,AIPlanner,Membership,AssistantTools};
}

for(const zh of [false,true])test('offline Helper labels the examples for the attached trip only · '+(zh?'zh':'en'),t=>{
  const {mount,AIPlanner}=plannerScreen(t,undefined,'',()=>assert.fail('Offline suggestions must stay local'),zh);
  const render=mount(AIPlanner);
  const about=zh?'关于这趟行程':'About this trip',tools=zh?'旅行工具':'Travel tools';
  for(const [row,detached] of [[{key:'city/demo'},false],[{key:'city/demo'},true],[undefined,false]]){
    const attached=!!row&&!detached;
    const elements=all(render({initialText:'',onText:()=>{},device:{row},session:{lines:[],detached}}));
    const headings=elements.filter(item=>item.props.kind==='card').map(item=>item.props.children);
    assert.deepEqual(headings.filter(title=>title===about||title===tools),[attached?about:tools]);
    const buttons=elements.filter(item=>item.props.accessibilityRole==='button').map(item=>item.props.accessibilityLabel);
    assert.ok(buttons.includes(tools));
    const questions=zh?['我的酒店在哪里？','我的下一班火车','我花了多少钱？']:
      ['Where is my hotel?','When is my next train?','How much have I spent?'];
    const utilities=zh?['车站查询','货币换算','翻译']:['Station finder','Currency converter','Translate'];
    for(const label of questions)assert.equal(buttons.includes(label),attached,label);
    for(const label of utilities)assert.equal(buttons.includes(label),!attached,label);
  }
});

for(const kind of ['local','worker']){
  for(const zh of [false,true])test(kind+' lost fifth answer preserves the draft and refreshes the balance · '+(zh?'zh':'en'),async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.now()});
    const {login,api}=sessionClients(t,kind),web=browserStorage(t);
    api.env.DEEPSEEK_API_KEY='fixture';
    const token=(await login(web,true)).myKey();
    api.db.exec('UPDATE atlas_travelers SET free_used=4');
    const read=async()=>await (await api.status(token)).json();
    const status=await read(),ids=[];
    const question=zh?'  哪种茶比较清淡？  ':'  Which tea is mild?  ';
    let draft=question,chat={lines:[]},done=Promise.withResolvers();
    const refresh=async()=>{
      Object.assign(status,await read());
      done.resolve();
      return status;
    };
    const {mount,AIPlanner}=plannerScreen(t,status,token,async(path,init)=>{
      const body=JSON.parse(init.body);
      ids.push(body.requestId);
      const response=await api.send(path,body,{provider:()=>Response.json({choices:[
        {finish_reason:'stop',message:{content:zh?'绿茶。':'Green tea.'}}]})});
      if(ids.length===1){
        done.resolve(response.status);
        throw Error('App closed');
      }
      return response;
    },zh,undefined,refresh);
    let screen=mount(AIPlanner);
    const elements=()=>all(screen({initialText:draft,onText:value=>{draft=value},device:{row:{key:'city/demo'}},
      session:chat,update:value=>{chat=value}}));
    const submit=async()=>{
      done=Promise.withResolvers();
      elements().find(e=>e.props.accessibilityLabel===(zh?'发送':'Send')).props.onPress();
      const result=await done.promise;
      await new Promise(setImmediate);
      return result;
    };
    assert.equal(await submit(),200);
    t.mock.timers.tick(180000);
    Object.assign(status,await read());
    assert.equal(status.freeQuestionsLeft,0);
    screen=mount(AIPlanner);
    await submit();
    assert.equal(status.freeQuestionsLeft,1);
    assert.equal(draft,question);
    assert.equal(elements().find(e=>e.type==='TextInput').props.value,question);
    assert.ok(elements().some(e=>e.props.children===(zh?'回答没有送达。再发一次即可重新提问。':
      'The answer didn’t reach you. Send it again to ask once more.')));
    assert.deepEqual(ids,[ids[0],ids[0]]);
    assert.equal(localStorage.getItem('china-atlas:pending-metered-v1'),null);
    assert.equal(chat.lines.length,0);
    await submit();
    assert.equal(ids.length,3);assert.notEqual(ids[2],ids[1]);
    assert.equal(chat.lines.length,2);
    assert.equal(status.freeQuestionsLeft,0);
    assert.equal(api.db.prepare('SELECT answered_today FROM atlas_travelers').get().answered_today,2);
  });

  test(kind+' expiry during a question preserves just the draft and waits for a fresh send',async t=>{
    const {login,api}=sessionClients(t,kind),web=browserStorage(t);
    api.env.DEEPSEEK_API_KEY='fixture';
    const app=await login(web,true),token=app.myKey();
    const status=await (await api.status(token)).json();
    api.db.prepare('UPDATE atlas_sessions SET expires=1').run();
    const old=JSON.stringify({name:'My trip',days:[1,2,3]});
    localStorage.setItem('china-atlas:trips-v2',old);
    const request=Promise.withResolvers();
    let sent=0,draft='  Which day for the Great Wall?  ';
    const question=draft;
    const {mount,AIPlanner}=plannerScreen(t,status,token,async(path,init)=>{
      sent++;
      const result=await api.send(path,JSON.parse(init.body));
      request.resolve(result.status);
      return result;
    },false,{...app,plannerAccess:()=>app.myKey()});
    const render=mount(AIPlanner);
    const props=()=>({initialText:draft,onText:value=>{draft=value},session:{lines:[]},device:{row:{key:'city/demo'}},
      update:()=>assert.fail('No answer was returned')});
    all(render(props())).find(e=>e.props.accessibilityLabel==='Send').props.onPress();
    assert.equal(await request.promise,401);
    await new Promise(setImmediate);
    assert.equal(app.useAccount().expired,true);
    assert.equal(await web.readKey(),null);
    assert.equal(draft,question);
    Object.assign(status,await (await api.status()).json());
    const signedOut=all(mount(AIPlanner)(props()));
    assert.ok(signedOut.some(el=>el.props.children==='Sign in again. Your trips are saved on this device.'));
    assert.equal(signedOut.find(el=>el.type==='TextInput').props.value,question);
    await login(web,true,app);
    assert.equal(app.useAccount().expired,false);
    assert.equal(sent,1);
    assert.equal(localStorage.getItem('china-atlas:trips-v2'),old);
  });

  for(const member of [false,true])for(const zh of [false,true])
    test(kind+' Helper receives free_limit after a stale '+(member?'member':'free')+' status · '+(zh?'zh':'en'),async t=>{
      const {login,api}=sessionClients(t,kind);
      api.env.DEEPSEEK_API_KEY='fixture';
      const app=await login(browserStorage(t),true),token=app.myKey();
      const {room}=app.useAccount().snapshot;
      api.db.prepare('UPDATE atlas_travelers SET free_used=3 WHERE home=?').run(room);
      if(member)api.db.prepare('INSERT INTO atlas_entitlements VALUES(?,?,?,?,?,?,?)')
        .run('play',crypto.randomUUID(),'subscription',room,'active',Date.now()+86400000,Date.now());
      const status=await (await api.status(token)).json();
      assert.equal(status.member,member);
      if(!member)assert.equal(status.freeQuestionsLeft,2);
      // A different device used the balance or membership ended after the read.
      api.db.prepare('UPDATE atlas_travelers SET free_used=5 WHERE home=?').run(room);
      if(member)api.db.prepare('UPDATE atlas_entitlements SET state=? WHERE home=?').run('expired',room);
      const reply=Promise.withResolvers();
      let requests=0;
      const {mount,AIPlanner,Membership}=plannerScreen(t,{...status,playBilling:true},token,async(path,init)=>{
        requests++;
        const response=await api.send(path,JSON.parse(init.body));
        reply.resolve(response.clone());
        return response;
      },zh);
      const question=zh?'  哪种茶比较清淡？  ':'  Which tea is mild?  ';
      let draft=question;
      const screen=mount(AIPlanner);
      const elements=()=>all(screen({initialText:draft,onText:value=>{draft=value},device:{row:{key:'city/demo'}},
        session:{lines:[]},update:()=>assert.fail('Refused questions do not add messages')}));
      const sheet=()=>elements().find(e=>e.type===Membership);
      const count=label=>elements().filter(e=>e.props.children===label).length;
      const send=()=>elements().find(e=>e.props.accessibilityLabel===(zh?'发送':'Send')).props.onPress();
      send();
      const response=await reply.promise;
      assert.equal(response.status,429);
      assert.equal((await response.json()).code,'free_limit');
      await new Promise(setImmediate);
      if(!member){
        sheet().props.onClose();
        assert.equal(sheet(),undefined);
        send();
        sheet().props.onClose();
      }
      assert.equal(requests,1);
      assert.equal(sheet(),undefined);
      assert.equal(draft,question);
      assert.equal(elements().find(e=>e.type==='TextInput').props.value,question);
      assert.equal(count(zh?'服务繁忙，请稍后重试。':'The service is busy. Try again later.'),member?1:0);
      assert.equal(count(zh?'免费提问次数已用完':'Free questions used'),member?0:1);
      assert.equal(count(zh?'会员':'Membership'),member?0:1);
      assert.equal(count(zh?'五次免费提问已用完。':'You’ve used all five free questions.'),0);
      assert.equal(count(zh?'还可免费提问 2 次':'2 free questions left'),0);
    });
}

test('the fifth answer opens membership once and returning to Helper preserves blocked questions',async t=>{
  const status={enabled:true,playBilling:true,identityVerified:true,signedIn:true,member:false,freeQuestionsLeft:1,signIn:{email:true}};
  let draft='',chat={lines:[]},sent=0;
  const token=crypto.randomUUID();
  const {mount,AIPlanner,Membership,AssistantTools}=plannerScreen(t,status,token,async(url,init)=>{
    assert.equal(url,'/api/plan');
    assert.equal(JSON.parse(init.body).messages.at(-1).content,'What time should we go?');
    sent++;status.freeQuestionsLeft=0;
    return Response.json({content:'Go early.'});
  });
  const props=()=>({initialText:draft,onText:value=>{draft=value},device:{row:{key:'city/demo'}},
    session:chat,update:value=>{chat=value}});
  let screen=mount(AIPlanner);
  const elements=()=>all(screen(props()));
  const input=()=>elements().find(e=>e.type==='TextInput').props;
  const sheet=()=>elements().find(e=>e.type===Membership);
  const send=()=>elements().find(e=>e.props.accessibilityLabel==='Send').props.onPress();
  input().onChangeText('What time should we go?');
  send();
  // The metered request awaits an asynchronous digest before fetch. The
  // membership prompt also waits for fresh status after the answer lands.
  await t.waitFor(()=>{
    assert.equal(chat.lines.at(-1)?.content,'Go early.');
    assert.ok(sheet());
  },{timeout:5000});
  assert.equal(sent,1);
  assert.equal(chat.lines.at(-1).content,'Go early.');
  assert.equal(draft,'');
  sheet().props.onClose();
  assert.equal(sheet(),undefined);
  input().onChangeText('Which bus?');
  for(let i=0;i<2;i++){
    screen=mount(AIPlanner);
    screen(props());
    assert.equal(sheet(),undefined);
    assert.ok(elements().some(e=>e.props.children==='Free questions used'));
    assert.equal(input().value,'Which bus?');
  }
  press(screen(props()),'Membership');
  sheet().props.onClose();
  assert.equal(input().value,'Which bus?');
  send();
  sheet().props.onClose();
  assert.equal(input().value,'Which bus?');
  input().onChangeText('When is my next train?');
  send();
  assert.equal(elements().find(e=>e.type===AssistantTools).props.request.ticket,'train');
  assert.equal(sheet(),undefined);
  assert.equal(sent,1);
});

test('only web offers a switch for staying signed in, initially off',()=>{
  for(const os of ['android','ios','web']){
    const {mount,bindings}=host();
    bindings['react-native'].Platform.OS=os;
    const access=load('AssistantAccess.tsx',{...bindings,'./account':{useAccount:()=>({})},
      './helperStatus':{},'./identityBridge':{},'./Membership':{},'./HelperConsent':{}});
    const render=mount(access.VerifiedMethods),methods={email:true,google:false,apple:false};
    const toggle=()=>all(render({methods})).find(e=>e.type===access.KeepSignedIn);
    if(os!=='web'){assert.equal(toggle(),undefined);continue}
    assert.equal(toggle().props.checked,false);
    const control=mount(access.KeepSignedIn)(toggle().props);
    assert.equal(control.props.accessibilityRole,'switch');
    assert.equal(control.props.accessibilityLabel,'Keep me signed in on this device');
    control.props.onPress();
    assert.equal(toggle().props.checked,true);
  }
});

for(const zh of [false,true]){
  test('account and settings explain an unreachable service until a successful retry · '+(zh?'zh':'en'),()=>{
    for(const settings of [false,true]){
      const {mount,bindings}=host();
      bindings['./language'].useLanguage=()=>zh?'zh':'en';
      const state={lost:true,retrySignIn:false,refresh:()=>{state.lost=false}};
      const {AssistantAccess}=load('AssistantAccess.tsx',{...bindings,'./account':{},'./identityBridge':{},
        './helperStatus':{useHelperStatus:()=>state},'./HelperConsent':{},'./Membership':{}});
      const render=mount(AssistantAccess),view=()=>render({settings});
      const retry=zh?'重试':'Try again',reason=zh?'无法连接账号服务。':'Couldn’t reach the account service.';
      const captions=()=>all(view()).map(el=>el.props.children);
      assert.ok(captions().indexOf(reason)>=0&&captions().indexOf(reason)<captions().indexOf(retry));
      assert.equal(captions().filter(text=>text===retry).length,1);
      press(view(),retry);
      assert.ok(!captions().includes(reason)&&!captions().includes(retry));
      state.lost=state.retrySignIn=true;
      assert.ok(captions().includes(zh?'登录未完成，请重试。':'Couldn’t sign in. Try again.'));
      assert.ok(!captions().includes(reason));
      assert.equal(captions().filter(text=>text===retry).length,1);
    }
  });

  test('account settings keep Play management separate from new sales and pass ownership · '+(zh?'zh':'en'),async()=>{
    const {mount,bindings}=host(),urls=[];
    bindings['./language'].useLanguage=()=>zh?'zh':'en';
    const state={snapshot:{room:'own',owner:true,revision:0}};
    const status={enabled:true,identityVerified:true,member:false,playBilling:false,playSubscription:false,signIn:{}};
    const {AssistantAccess}=load('AssistantAccess.tsx',{...bindings,'./account':{},'./identityBridge':{},
      './helperStatus':{useHelperStatus:()=>({status})},'./HelperConsent':{},'./Membership':{}});
    const cloud=mount(deletionScreen(bindings,{useAccount:()=>state},async url=>urls.push(url)));
    const screen=()=>cloud({expanded:true,catalog:[]});
    press(screen(),zh?'设置':'Settings');
    const settings=mount(AssistantAccess);
    const view=()=>settings(all(screen()).find(item=>item.props.manageSubscription)?.props);
    const link=zh?'管理 Google Play 订阅':'Manage Google Play subscriptions';
    const membership=zh?'会员':'Membership';
    const buttons=()=>all(view()).filter(item=>item.props.onPress).map(item=>item.props.children);
    assert.ok(!buttons().includes(link)&&!buttons().includes(membership));
    status.playSubscription=true; // A hold is manageable even without a sale or current access.
    assert.ok(!buttons().includes(membership));
    press(view(),link);
    assert.deepEqual(urls,['https://play.google.com/store/account/subscriptions']);
    status.playSubscription=false;
    status.playBilling=true;
    assert.ok(!buttons().includes(link)&&buttons().includes(membership));
  });

  test('no store configuration leaves local Helper tools available without a sale · '+(zh?'zh':'en'),t=>{
    const status={enabled:true,identityVerified:true,signedIn:true,member:false,freeQuestionsLeft:0,signIn:{email:true},playBilling:false};
    const {mount,AIPlanner,Membership}=plannerScreen(t,status,'fixture',()=>assert.fail('No request expected'),zh);
    const render=mount(AIPlanner);
    const elements=()=>all(render({initialText:'Which tea?',onText:()=>{},device:{row:{key:'city/demo'}},session:{lines:[]}}));
    assert.ok(!elements().some(item=>item.type===Membership||item.props.children===(zh?'会员':'Membership')));
    assert.ok(elements().some(item=>item.props.children===(zh?'免费提问次数已用完':'Free questions used')));
    assert.ok(elements().find(item=>item.props.accessibilityLabel===(zh?'发送':'Send')).props.disabled);
    assert.ok(!elements().find(item=>item.props.accessibilityLabel===(zh?'旅行工具':'Travel tools')).props.disabled);
  });
}

test('public contact details, links, terms and licences work in both languages without an account',t=>{
  const saved={...process.env};
  const fields=['ATLAS_OPERATOR_NAME','ATLAS_OPERATOR_ADDRESS','EXPO_PUBLIC_OPERATOR_NAME','EXPO_PUBLIC_OPERATOR_ADDRESS','EXPO_PUBLIC_SUPPORT_EMAIL'];
  t.after(()=>{for(const key of fields)if(key in saved)process.env[key]=saved[key];else delete process.env[key]});
  const configure=createRequire(import.meta.url)('../app.config.js');
  for(const zh of [false,true])for(const configured of [false,true]){
    const {mount,bindings}=host(),urls=[];
    for(const key of fields)delete process.env[key];
    if(configured)Object.assign(process.env,{ATLAS_OPERATOR_NAME:'Fixture name',ATLAS_OPERATOR_ADDRESS:'Fixture address',
      EXPO_PUBLIC_SUPPORT_EMAIL:'support@example.org'});
    configure({config:{}});
    const lang=zh?'zh':'en',Licences=()=>null;
    bindings['./language'].useLanguage=()=>lang;
    const {LegalDetails}=load('TravelKit.tsx',{...bindings,'./lazyPage':{lazyPage:()=>Licences},
      './providerChoice':{useDailyQuestionLimit:()=>configured?37:undefined},'./TransportFinder':{},'./PocketCard':{},'./Translator':{},'./catalog':{},
      './cityPhotos':{},'./sightPhotos':{},'./GuideHeader':{},'./phrases':{},'./motion':{},
      './toolDirectory':{},'./GuideHeading':{},'./AgencyEntry':{},
      './endpoints':{infoLink:(page,language)=>page+'/'+language,privacyURL:'privacy',supportURL:'support'}});
    const render=mount(LegalDetails),view=()=>render({openUrl:url=>urls.push(url)});
    const texts=()=>all(view()).map(item=>item.props.children).filter(text=>typeof text==='string');
    for(const value of ['Fixture name','Fixture address','support@example.org','Contact support'])
      assert.equal(texts().some(item=>item.includes(value)),configured);
    press(view(),'Privacy policy');press(view(),'Help and feedback');
    if(configured)press(view(),'Contact support');
    assert.deepEqual(urls,['privacy/'+lang,'support/'+lang,...configured?['mailto:support@example.org']:[]]);
    press(view(),zh?'使用条款':'Terms of use');
    const notice=zh?'删除账号不会取消订阅':'Deleting your account does not cancel a subscription';
    assert.ok(texts().some(item=>item.includes(notice)));
    const allowance=configured?(zh?'每天最多可向小助手提问 37 次':'Up to 37 Helper questions a day'):
      (zh?'每日提问有上限。':'Daily question limits apply.');
    assert.ok(texts().some(item=>item.includes(allowance)));
    press(view(),zh?'软件许可':'Software licences');
    const panel=all(view()).find(item=>item.type===Licences);
    assert.ok(panel);
    const {Licences:renderLicences}=load('Licences.tsx',bindings);
    const licenceList=mount(renderLicences);
    const sdk=zh?'Google Play Core SDK 条款':'Google Play Core SDK terms';
    const android=licenceList(panel.props);
    for(const value of ['atlas-play-review','com.google.android.play:review:2.0.2'])
      assert.ok(all(android).some(item=>item.props.children===value));
    press(android,sdk);
    assert.equal(urls.at(-1),'https://developer.android.com/guide/playcore/license');
    assert.ok(!texts().some(item=>item.includes(notice)));
    for(const platform of ['ios','web']){
      bindings['react-native'].Platform.OS=platform;
      assert.ok(texts().includes(zh?'开源许可':'Open-source licences'));
      const portable=all(licenceList(panel.props)).map(item=>item.props.children);
      assert.ok(!portable.includes(sdk)&&!portable.includes('com.google.android.play:review:2.0.2'));
      assert.ok(portable.some(text=>typeof text==='string'&&text.includes('Copyright')));
    }
  }
});

test('an existing pass can be restored without advertising plans in a region with Helper off',async()=>{
  const {mount,bindings}=host(),calls=[];
  const {Membership}=load('Membership.tsx',{...bindings,'./TravelDates':{},'./endpoints':{},'./externalLink':{},
    './membershipClient':{checkFor:()=>async()=>{calls.push('account');return {obfuscatedAccountId:'account',supportedProducts:capabilities(storeOffers(false))}}}});
  const channel={available:true,products:async()=>{calls.push('products');return []},owned:async()=>{calls.push('restore');return []}};
  for(const configured of [false,true]){
    const render=mount(Membership),view=()=>render({channel,configured,manageOnly:true,member:true,onRefresh:async()=>{}});
    view();await new Promise(setImmediate);
    assert.equal(all(view()).some(item=>item.props.children==='Restore purchases'),configured);
    if(configured){press(view(),'Restore purchases');await new Promise(setImmediate)}
    assert.deepEqual(calls,configured?['account','restore']:[]);
  }
});
