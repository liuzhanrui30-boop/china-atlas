import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {helperBuild} from '../src/helperTab.js';
import {providers,updateProviders} from '../src/providerChoice.ts';
import {questionLimit} from '../src/terms.ts';
import {secondary} from './provider-fixture.mjs';

function source(file,deps,fetch,window){
  const text=readFileSync('src/'+file,'utf8');
  const {outputText}=ts.transpileModule(text,{fileName:file,compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
  }});
  const exports={};
  const build={'./helperTab':{helperBuild:()=>helperBuild('closed')}};
  compileFunction(outputText,['exports','require','fetch','window'])(exports,key=>deps[key]??build[key],fetch,window);
  return exports;
}

const a={id:'primary',name:'DeepSeek'},b={id:'b'.repeat(64),name:secondary.ATLAS_SECOND_NAME};
const dual={helper:[a,b],text:[a,b],photo:[a]};

test('Play country is requested afresh, attached only as a hint and never required for discovery',async()=>{
  const responses=['ca',null,'broken',new Error('Play unavailable')];
  const billing={country:async()=>{const v=responses.shift();if(v instanceof Error)throw v;return v}};
  const sent=[];
  const client=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing},'./providerChoice':{updateProviders},'./terms':{questionLimit}},
    async(url,init)=>{sent.push([url,init]);return Response.json({providers:dual})});
  for(let i=0;i<4;i++)await client.discoverProviders('/api/plan');
  assert.equal(sent.length,4);
  for(const [i,[url,init]] of sent.entries()){
    assert.equal(url,'/api/plan/status');
    assert.equal(init.cache,'no-store');assert.equal(init.credentials,'omit');
    assert.equal(init.redirect,'error');assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(init.body,undefined);
    assert.deepEqual(init.headers,{Accept:'application/vnd.atlas.providers+json',...i?{}:{'X-Atlas-Play-Country':'CA'}});
  }
  assert.deepEqual(providers(),dual);
  updateProviders({...dual,helper:[{id:'',name:'broken'}]});
  assert.deepEqual(providers(),dual);
  const web=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing:null}});
  assert.deepEqual(await web.playHeaders(),{});
});

test('a cold tab remembers only validated navigation, never access or a recipient',()=>{
  const stored=new Map(),react={useSyncExternalStore:(_,read)=>read()};
  const boot=()=>source('providerChoice.ts',{react,'./storage':{
    read:key=>stored.get(key),write:(key,value)=>stored.set(key,value)
  }});
  let state=boot();
  assert.equal(state.useHiddenHelper(),true);
  state.updateProviders(dual,20,{enabled:true,signIn:{email:true}});
  assert.equal(state.useHiddenHelper(),false);
  assert.deepEqual([...stored],[['helper-tab-v1','helper']]);
  state=boot();
  assert.equal(state.useHiddenHelper(),false);
  assert.equal(state.providers(),undefined);
  assert.equal(state.useDailyQuestionLimit(),undefined);
  state.updateProviders({helper:[],text:null,photo:[]});
  assert.equal(state.useHiddenHelper(),false);
  state.updateProviders(dual,20,{enabled:true,signIn:{}});
  assert.equal(state.useHiddenHelper(),true);
  assert.deepEqual([...stored],[['helper-tab-v1','translate']]);
  assert.equal(boot().useHiddenHelper(),true);
  state.updateProviders(dual);
  assert.equal(boot().useHiddenHelper(),false);
  state.updateProviders({...dual,helper:[]});
  assert.equal(boot().useHiddenHelper(),true);
  stored.set('helper-tab-v1','unknown');
  assert.equal(boot().useHiddenHelper(),true);
  const blocked=source('providerChoice.ts',{react,'./storage':{read(){throw Error()},write(){throw Error()}}});
  assert.equal(blocked.useHiddenHelper(),true);
  blocked.updateProviders(dual);
  assert.equal(blocked.useHiddenHelper(),false);
});

test('web discovery reads the full status, preserves authorization and ignores a switched account',async()=>{
  const state=source('providerChoice.ts',{react:{useSyncExternalStore:(_,read)=>read()}});
  const calls=[];
  let token='',switchAccount=false;
  const client=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing:null},
    './providerChoice':state,'./terms':{questionLimit}},async(url,init)=>{
      calls.push({url,headers:init.headers});
      const response={providers:dual,enabled:true,signIn:{email:!!token}};
      if(switchAccount)token='';
      return Response.json(response);
    });
  const discover=()=>client.discoverProviders('/api/plan',()=>token);
  await discover();
  const Accept='application/vnd.atlas.status+json';
  assert.deepEqual(calls[0],{url:'/api/plan/status',headers:{Accept}});
  assert.equal(state.useHiddenHelper(),true);
  assert.deepEqual(state.providers().text,dual.text);
  token='test';switchAccount=true;
  await discover();
  assert.deepEqual(calls[1].headers,{Accept,Authorization:'Bearer test'});
  assert.equal(state.useHiddenHelper(),true);
  token='test';switchAccount=false;
  await discover();
  assert.equal(state.useHiddenHelper(),false);
  assert.deepEqual(state.providers(),dual);
});

// Run the same discovery and restoration effects as the first map and App,
// without mounting Helper or loading the backup chunk.
test('the initial map and full app both run the shared discovery hook',()=>{
  assert.match(readFileSync('src/initialApp.web.tsx','utf8'),/\buseDiscovery\(false, afterHomePaint\(\)\);/);
  assert.match(readFileSync('App.tsx','utf8'),/=\s*useDiscovery\(!!launch, afterHomePaint\(\)\);/);
});

function discoveryPage(account,chunk,planURL,os='web',modules={}){
  const window=new EventTarget(),effects=[],listeners=new Set();
  let cursor;
  const AppState={addEventListener:(event,fn)=>{
    assert.equal(event,'change');listeners.add(fn);
    return {remove:()=>listeners.delete(fn)};
  }};
  function useEffect(setup,deps){
    const index=cursor++,previous=effects[index];
    if(previous&&deps.length===previous.deps.length&&deps.every((v,i)=>v===previous.deps[i]))return;
    previous?.cleanup?.();
    effects[index]={deps,cleanup:setup()};
  }
  const {useDiscovery}=source('useDiscovery.ts',{
    ...modules,react:{useEffect},'react-native':{AppState,Platform:{OS:os}},
    './account':account,'./chunks':{chunk},'./endpoints':{planURL},
  },undefined,window);
  return {
    window,foreground(state){for(const listener of listeners)listener(state)},
    render(handoff=false,paint){cursor=0;return useDiscovery(handoff,paint)},
    unmount(){for(const effect of effects.splice(0))effect.cleanup?.();assert.equal(listeners.size,0)},
  };
}

test('the first guest map waits for paint, and a handoff cannot start two status checks',async()=>{
  for(const handoff of [false,true])for(const reconnect of [false,true]){
    const paint=Promise.withResolvers(),requests=[],account={useAccount:()=>({}),restoreAccount(){}};
    const page=discoveryPage(account,async(_,group)=>{
      requests.push(group);
      return {discoverProviders:()=>requests.push('status')};
    },'/api/plan');
    page.render(false,paint.promise);
    await new Promise(setImmediate);
    assert.deepEqual(requests,[]);
    if(reconnect){
      page.window.dispatchEvent(new Event('online'));
      page.foreground('active');
      await new Promise(setImmediate);
      assert.deepEqual(requests,[],'early reconnects must wait for the first interactive frame');
    }
    if(handoff){
      page.render(true,paint.promise);
      await new Promise(setImmediate);
      assert.deepEqual(requests,[],'the full app keeps the same paint barrier');
    }
    paint.resolve();
    await new Promise(setImmediate);
    assert.deepEqual(requests,['start','status']);
    page.foreground('active');
    await new Promise(setImmediate);
    assert.deepEqual(requests,['start','status','start','status']);
    page.unmount();
  }
});

for(const os of ['ios','android'])test(os+' discovery preserves purchase checks at launch, restoration and foreground',async()=>{
  const state={restoring:true},discoveries=[],plan='/api/plan';
  let restores=0,purchases=0;
  const account={useAccount:()=>state,restoreAccount:()=>{restores++},plannerAccess:url=>{
    assert.equal(url,plan);return state.snapshot?'restored':'';
  }};
  const page=discoveryPage(account,load=>load(),plan,os,{
    './providerAccess':{discoverProviders:(url,access,platform)=>discoveries.push([url,access(),platform])},
    './membershipClient':{checkOnOpen:()=>{purchases++}},
  });
  const settle=()=>new Promise(setImmediate);
  const render=async()=>{assert.equal(page.render(),state);await settle()};
  await render();
  assert.equal(purchases,os==='ios'?1:0);
  assert.deepEqual(discoveries,[]);
  state.restoring=false;state.snapshot={room:'first'};
  await render();await render();
  assert.equal(purchases,os==='ios'?2:1);
  page.foreground('background');await settle();
  assert.equal(purchases,os==='ios'?2:1);
  page.foreground('active');await settle();
  assert.equal(purchases,os==='ios'?3:2);
  state.snapshot=undefined;
  await render();
  assert.equal(purchases,os==='ios'?4:2);
  assert.equal(restores,1);
  assert.deepEqual(discoveries,[[plan,'restored',os],[plan,'restored',os]]);
  page.unmount();
});

for(const os of ['ios','android'])test(os+' uses the budget and native sign-in routes, even with a translation provider',async()=>{
  const choice=source('providerChoice.ts',{react:{useSyncExternalStore:(_,read)=>read()}});
  const status={providers:dual,enabled:false,signIn:{email:true}};
  const client=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing:null},
    './providerChoice':choice,'./terms':{questionLimit}},async(url,init)=>{
      assert.deepEqual(init.headers,{Accept:'application/vnd.atlas.status+json'});
      return Response.json(status);
    });
  const discover=()=>client.discoverProviders('/api/plan',()=>'',os);
  await discover();
  assert.equal(choice.useHiddenHelper(),true);
  assert.deepEqual(choice.providers().text,dual.text);
  status.enabled=true;status.signIn={apple:true};await discover();
  assert.equal(choice.useHiddenHelper(),os!=='ios');
  status.signIn={google:true};status.googleWeb=false;await discover();
  assert.equal(choice.useHiddenHelper(),os!=='android');
  status.signInPaused=true;await discover();
  assert.equal(choice.useHiddenHelper(),true);
});

for(const outcome of ['online','foreground','rejected on retry','rejected','guest']){
  test('web discovery during account restoration · '+outcome,async t=>{
    const syncURL='/api/sync',plan='/api/plan',key='a'.repeat(64),calls=[];
    const read=['read',key],guest=[plan+'/status',{Accept:'application/vnd.atlas.status+json'}];
    const signed=[plan+'/status',{...guest[1],Authorization:'Bearer '+key}];
    let saved=outcome==='guest'?undefined:JSON.stringify({api:syncURL,key,temporary:true});
    let down=outcome!=='guest'&&outcome!=='rejected';
    const fetch=async(url,init)=>{
      if(url===syncURL){
        const {action,token}=JSON.parse(init.body);
        calls.push([action,token]);
        if(down)throw TypeError('offline');
        if(outcome.startsWith('rejected'))return Response.json({},{status:401});
        return Response.json({room:'fixture',revision:0,owner:true,temporary:true});
      }
      // Status stays reachable even while sync fails. A guest answer closes questions.
      calls.push([url,init.headers]);
      const verified=!!init.headers.Authorization;
      return Response.json({providers:dual,enabled:true,signInPaused:true,signedIn:verified,identityVerified:verified});
    };
    const routes=source('providerChoice.ts',{react:{useSyncExternalStore:(_,read)=>read()}});
    routes.updateProviders({helper:[b],text:[b],photo:[]},37);
    const previous=routes.providers();
    const client=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing:null},
      './providerChoice':routes,'./terms':{questionLimit}},fetch);
    let unsubscribe;
    const account=source('account.ts',{
      react:{useSyncExternalStore:(subscribe,read)=>{unsubscribe??=subscribe(render);return read()}},
      './keyStore':{automaticSignIn:false,readKey:async()=>saved,storeKey:async value=>{saved=value}},
      './endpoints':{syncURL},'./consentStore':{consent:()=>true},'../modules/atlas-google-sign-in':{clear:async()=>{}}
    },fetch);
    const {window,foreground,render,unmount}=discoveryPage(account,async()=>client,plan);
    t.after(()=>{unsubscribe();unmount()});
    render();
    await account.restoreAccount();
    await new Promise(setImmediate);
    if(down){
      assert.deepEqual(calls,[read]);
      assert.equal(account.useAccount().offline,true);
      assert.equal(account.plannerAccess(plan),'');
      foreground('background');
      assert.deepEqual(calls,[read]);
      window.dispatchEvent(new Event('online'));
      foreground('active');
      await new Promise(setImmediate);
      assert.deepEqual(calls,[read,read]);
      assert.equal(routes.providers(),previous);
      assert.equal(routes.useDailyQuestionLimit(),37);
      down=false;
      if(outcome==='foreground')foreground('active');
      else window.dispatchEvent(new Event('online'));
      await new Promise(setImmediate);
      assert.deepEqual(calls,[read,read,read,outcome==='rejected on retry'?guest:signed]);
    }else assert.deepEqual(calls,outcome==='guest'?[guest]:[read,guest]);
    const verified=outcome==='online'||outcome==='foreground';
    assert.equal(account.useAccount().offline,false);
    assert.equal(account.plannerAccess(plan),verified?key:'');
    assert.equal(!!saved,verified);
    assert.equal(routes.useHiddenHelper(),!verified);
    assert.deepEqual(routes.providers().text,dual.text);
  });
}

for(const delayed of [false,true]){
  test('Discover handoff checks status once with the provider chunk '+(delayed?'pending':'ready'),async t=>{
    const first=Promise.withResolvers(),calls=[],plan='/api/plan';
    let loads=0;
    const client={discoverProviders:(url,access)=>calls.push([url,access()])};
    const account={useAccount:()=>({restoring:false,offline:false}),restoreAccount:async()=>{},plannerAccess:()=>''};
    const page=discoveryPage(account,async()=>++loads===1?first.promise:client,plan);
    t.after(page.unmount);
    page.render();
    if(!delayed)first.resolve(client);
    await new Promise(setImmediate);
    assert.equal(calls.length,delayed?0:1);
    page.unmount();
    page.render(true);
    first.resolve(client);
    await new Promise(setImmediate);
    assert.equal(loads,delayed?2:1);
    assert.deepEqual(calls,[[plan,'']]);
    page.window.dispatchEvent(new Event('online'));
    await new Promise(setImmediate);
    assert.deepEqual(calls,[[plan,''],[plan,'']]);
  });
}

test('the public terms follow changes to the limit even if the listed providers stay the same',async()=>{
  const state=source('providerChoice.ts',{react:{useSyncExternalStore:(_,read)=>read()}});
  let dailyQuestionLimit;
  const client=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing:null},
    './providerChoice':state,'./terms':{questionLimit}},async()=>Response.json({providers:dual,dailyQuestionLimit}));
  for(const [value,expected] of [[37,37],[81,81],[undefined,undefined],[1,1],['12',undefined],[0,undefined]]){
    dailyQuestionLimit=value;
    await client.discoverProviders('/api/plan');
    assert.equal(state.useDailyQuestionLimit(),expected);
    assert.deepEqual(state.providers(),dual);
  }
});

for(const zh of [false,true]){
  test((zh?'Chinese':'English')+' public help uses only a positive whole daily allowance and keeps its offline fallback',async()=>{
    const handler=compileFunction(readFileSync('deploy/help.js','utf8'),['document','fetch','location','window']);
    for(const dailyQuestionLimit of [37,1,undefined,null,'37',0,-1,1.5,Number.MAX_SAFE_INTEGER+1]){
      const allowance={textContent:'fallback'},fields={category:{options:[]},'helper-faq':{},'helper-allowance':allowance};
      const document={body:{dataset:{api:'https://atlas.invalid/api/support'}},documentElement:{lang:zh?'zh-CN':'en'},
        querySelectorAll:()=>[],getElementById:id=>id==='ai-recipients'?null:fields[id]??={}};
      handler(document,async(url,init)=>{
        assert.equal(init.headers.Accept,'application/vnd.atlas.status+json');
        assert.equal(init.headers.Authorization,undefined);
        return Response.json({providers:dual,dailyQuestionLimit,enabled:true,signIn:{email:true},playBilling:true});
      },{search:''},{addEventListener(){}});
      await new Promise(setImmediate);
      if(dailyQuestionLimit===37||dailyQuestionLimit===1){
        assert.ok(allowance.textContent.includes(zh?'每天最多可向小助手提问 '+dailyQuestionLimit+' 次':
          'up to '+dailyQuestionLimit+' Helper '+(dailyQuestionLimit===1?'question':'questions')+' a day'));
        assert.match(allowance.textContent,/UTC/);
      }else assert.equal(allowance.textContent,'fallback');
    }
  });

  test((zh?'Chinese':'English')+' restricted navigation keeps a working Translate tab in place of Helper',()=>{
    const jsx=(type,props)=>({type,props}),visited=[];
    const {TabBar,TopBar}=source('Shell.tsx',{
      'react/jsx-runtime':{jsx,jsxs:jsx},react:{useState:()=>[{},()=>{}]},
      'react-native':{Platform:{OS:'web'},StyleSheet:{create:s=>s},useWindowDimensions:()=>({fontScale:1})},
      'react-native-safe-area-context':{useSafeAreaInsets:()=>({bottom:0})},
      './motion':{mark:()=>({})},'./ui':{palette:{},radius:{},common:{}},
      './language':{useTranslate:()=>s=>s,useLanguage:()=>zh?'zh':'en'}
    });
    const props={current:'assistant',helperTab:'translate',onTab:page=>visited.push(page)};
    for(const render of [TabBar,TopBar]){
      const tree=render(props);
      const copy=JSON.stringify(tree);
      assert.ok(copy.includes(zh?'翻译':'Translate'));
      assert.doesNotMatch(copy,/Travel tools|旅行工具/);
      assert.doesNotMatch(copy,/Helper|小助手/);
      const tabs=node=>Array.isArray(node)?node.flatMap(tabs):!node?.props?[]:
        node.props.accessibilityRole==='tab'?[node]:tabs(node.props.children);
      const items=tabs(tree);
      assert.equal(items.length,4);
      assert.equal(items[2].props.accessibilityLabel,zh?'翻译':'Translate');
      assert.match(JSON.stringify(items[2]),/"name":"translate"/);
      assert.ok(items[2].props.accessibilityState.selected);
      items[2].props.onPress();
    }
    assert.deepEqual(visited,['assistant','assistant']);
    assert.match(JSON.stringify(TabBar({...props,helperTab:'helper'})),/Helper/);
  });

  test((zh?'Chinese':'English')+' disclosure names each recipient and offers a primary-only decision',()=>{
    const jsx=(type,props)=>({type,props}),events=[];
    let routes=dual;
    const {HelperConsent}=source('HelperConsent.tsx',{
      'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{View:'view'},'./ui':{Sheet:'sheet',Button:'button',T:'text'},
      './providerChoice':{useProviders:()=>routes},'./language':{useLanguage:()=>zh?'zh':'en'},
      './consentStore':{consent:(...args)=>events.push(args)}
    });
    const render=feature=>HelperConsent({feature,onAgree:()=>events.push('agreed'),onClose:()=>events.push('closed')});
    const sheet=render('helper'),copy=JSON.stringify(sheet);
    assert.ok(copy.includes(a.name)&&copy.includes(b.name));
    assert.match(copy,zh?/照片只发给 DeepSeek/:/Photos go only to DeepSeek/);
    assert.deepEqual(events,[]);
    const button=sheet.props.children.find(item=>item?.type==='button');
    assert.equal(button.props.children,zh?'仅使用 DeepSeek':'Use DeepSeek only');
    button.props.onPress();
    assert.deepEqual(events,[[true,dual.helper,true,false,dual.photo],'agreed']);
    routes={helper:[],text:[b],photo:[]};
    const text=JSON.stringify(render('text'));
    assert.ok(text.includes(b.name));
    assert.doesNotMatch(text,/Helper|小助手|DeepSeek|照片|photo/);
    assert.equal(render('photo'),null);
    assert.equal(render('helper'),null);
  });

  test((zh?'Chinese':'English')+' support keeps agency receipts and dates when the Helper FAQ closes',async()=>{
    const handler=compileFunction(readFileSync('deploy/help.js','utf8'),['document','fetch','location','window']);
    const endpoint='https://atlas.invalid/api/support';
    for(const hidden of [false,true]){
      const calls=[],fields={category:{options:[]},receipt:{value:'a'.repeat(64)},status:{dataset:{},scrollIntoView(){}}};
      let removed=false;
      fields['helper-faq']={remove(){removed=true}};
      const document={body:{dataset:{api:endpoint}},documentElement:{lang:zh?'zh-CN':'en'},
        getElementById:id=>id==='ai-recipients'?null:fields[id]??={},
        querySelectorAll:selector=>selector==='[data-helper]'?[fields['helper-faq']]:[]};
      handler(document,async(url,init)=>{
        calls.push([url,init]);
        if(url===endpoint)return Response.json({category:'agency',message:'Test',expires:new Date(2032,3,10,14,5).getTime()});
        return Response.json({providers:hidden?{...dual,helper:[]}:dual,enabled:!hidden,signIn:{email:true}});
      },{search:''},{addEventListener(){}});
      await new Promise(setImmediate);
      assert.equal(removed,hidden);
      assert.equal(calls.length,1);
      assert.equal(calls[0][0],'https://atlas.invalid/api/plan/status');
      assert.equal(calls[0][1].credentials,'omit');
      assert.equal(calls[0][1].cache,'no-store');
      assert.equal(calls[0][1].body,undefined);
      fields.lookup.onsubmit({preventDefault(){}});
      await new Promise(setImmediate);
      assert.equal(calls[1][0],endpoint);
      assert.deepEqual(JSON.parse(calls[1][1].body),{action:'read',receipt:'a'.repeat(64)});
      assert.equal(fields.ticket.hidden,false);
      assert.equal(fields.answer.textContent,zh?'旅行社会通过邮件回复。':'The agency will reply by email.');
      assert.match(fields.expires.textContent,zh?/2032年4月10日.*14:05/:/Apr 10, 2032.*14:05/);
    }
  });

  test((zh?'Chinese':'English')+' web privacy changes only the list of regional AI recipients',async()=>{
    const recipients={textContent:a.name},calls=[],selectors=[];
    const document={documentElement:{lang:zh?'zh-CN':'en'},body:{dataset:{api:'https://atlas.invalid/api/support'}},
      querySelectorAll:selector=>{selectors.push(selector);return []},
      getElementById:key=>key==='ai-recipients'?recipients:null};
    const handler=compileFunction(readFileSync('deploy/help.js','utf8'),['document','fetch']);
    handler(document,async(url,init)=>{
      calls.push([url,init]);
      return Response.json({providers:{helper:[],text:[b],photo:[]}});
    });
    await new Promise(setImmediate);
    assert.equal(calls.length,1);
    assert.equal(calls[0][0],'https://atlas.invalid/api/plan/status');
    assert.equal(calls[0][1].headers.Accept,'application/vnd.atlas.status+json');
    assert.equal(calls[0][1].credentials,'omit');
    assert.equal(calls[0][1].referrerPolicy,'no-referrer');
    assert.ok(recipients.textContent.includes(b.name));
    assert.deepEqual(selectors,[]);
    assert.doesNotMatch(recipients.textContent,/Helper|小助手|DeepSeek|照片|Photo/);
  });
}
