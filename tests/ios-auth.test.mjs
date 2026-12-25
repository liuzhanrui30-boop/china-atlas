import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {compileFunction} from 'node:vm';
import {all,host,load,press,style,text} from './ios-host.mjs';
import {appleFixture} from './apple-fixture.mjs';

const read=file=>readFileSync(file,'utf8');
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const syncURL='https://atlas.example/api/sync';
const id='123456-ios.apps.googleusercontent.com';
const folder='modules/atlas-apple-sign-in/';
const enabled={signIn:{google:true,apple:true,email:true}};
const help='https://support.apple.com/en-us/102571';

for(const kind of ['local','worker'])test(kind+' iOS requires server readiness for Apple and the separate Google audience',async t=>{
  const api=appleFixture(t,kind),h=phone(false,{hasGoogleClient:()=>true});
  const {readStatus}=load('helperStatus.ts',{...h.bindings,'./providerAccess':{playHeaders:()=>({})},
    './providerChoice':{updateProviders:()=>{}},'./account':{},'./billing':{},'./endpoints':{planURL:'https://atlas.example/api/plan'}},
    async(url,init)=>api.send(new URL(url).pathname,undefined,{headers:Object.fromEntries(new Headers(init.headers))}));
  const methods=h.mount(h.access({}).useMethods);
  const available=async()=>methods(await readStatus('',new AbortController().signal));
  assert.equal((await available()).google,true);
  delete api.env.ATLAS_GOOGLE_IOS_CLIENT_ID;
  assert.equal((await available()).google,false);
  assert.equal((await available()).apple,true);
  api.env.ATLAS_GOOGLE_IOS_CLIENT_ID=api.google;
  delete api.env.ATLAS_APPLE_CLIENT_ID;
  const emailOnly=await available();
  assert.deepEqual([emailOnly.apple,emailOnly.google,emailOnly.email],[false,false,true]);
});

test('iPhone registers the Apple entitlement and only an explicitly configured, reversed Google iOS scheme',()=>{
  const config=JSON.parse(read('app.json')).expo;
  assert.equal(config.ios.usesAppleSignIn,true);
  assert.deepEqual(config.ios.entitlements['com.apple.developer.applesignin'],['Default']);
  const url=new URL('../app.config.js',import.meta.url);
  const configure=client=>{
    const module={};
    compileFunction(read('app.config.js'),['module','require','process'])(module,createRequire(url),
      {env:{ATLAS_GOOGLE_IOS_CLIENT_ID:client}});
    return module.exports({config:structuredClone(config)});
  };
  const initial=configure(undefined);
  assert.equal(initial.ios.infoPlist.AtlasGoogleClientID,undefined);
  assert.equal(initial.ios.infoPlist.CFBundleURLTypes,undefined);
  const app=configure(id),info=app.ios.infoPlist;
  assert.equal(info.AtlasGoogleClientID,id);
  assert.deepEqual(info.CFBundleURLTypes.flatMap(entry=>entry.CFBundleURLSchemes),
    [config.ios.bundleIdentifier,'com.googleusercontent.apps.123456-ios']);
  for(const key of ['web','android'])assert.deepEqual(initial[key],app[key]);
  assert.throws(()=>configure('https://other.example'),/Invalid Google iOS/);
  const module=JSON.parse(read(folder+'expo-module.config.json'));
  assert.deepEqual(module.platforms,['apple']);
  assert.deepEqual(module.apple.modules,['AtlasAppleSignInModule']);
  const pod=read(folder+module.apple.podspecPath);
  assert.deepEqual([...pod.matchAll(/s.dependency '([^']+)'/g)].map(m=>m[1]),['ExpoModulesCore']);
  assert.match(pod,/s.platform = :ios, '16.4'/);
});

test('the Swift bridge uses the system control, an unchanged nonce and a browser code flow with exact callback and S256',()=>{
  const swift=name=>read(folder+'apple/'+name+'.swift');
  const apple=swift('AtlasAppleSignInModule'),view=swift('AppleSignInView'),google=swift('GoogleAuthorization');
  assert.match(view,/ASAuthorizationAppleIDButton\(type: \.continue,[\s\S]*\.dark \? \.white : \.black/);
  assert.match(view,/button\?\.accessibilityLabel = label/);
  assert.match(apple,/request\.requestedScopes = \[\]\s+request\.nonce = nonce/);
  for(const marker of ['ASAuthorizationController(','apple.identityToken','apple.authorizationCode','apple.user',
    'getCredentialState(forUserID: user)','guard error == nil','case .revoked','case .notFound'])assert.ok(apple.includes(marker));
  assert.match(apple,/case \.notFound:\s+#if targetEnvironment\(simulator\)\s+promise.resolve\("unknown"\)\s+#else\s+promise.resolve\("notFound"\)\s+#endif/);
  for(const marker of ['ASWebAuthenticationSession(url:', 'https://accounts.google.com/o/oauth2/v2/auth',
    'https://oauth2.googleapis.com/token','SecRandomCopyBytes(kSecRandomDefault, 32','let verifier = random(), let state = random()',
    '"code_challenge_method": "S256"','SHA256.hash(data: Data(verifier.utf8))','"code_verifier": verifier',
    '"nonce": nonce','"scope": "openid"','client.scheme + ":/oauth2redirect"','reply.absoluteString.hasPrefix(redirect + "?")',
    'reply.fragment == nil','callbackURLScheme: client.scheme','value == state','"state" }).count == 1','"code" }).count == 1',
    'prefersEphemeralWebBrowserSession = true','URLSessionConfiguration.ephemeral','completionHandler(nil)','body["id_token"]'])
    assert.ok(google.includes(marker),marker);
  assert.ok(google.indexOf('value == state')<google.indexOf('self.exchange(['));
  assert.doesNotMatch(apple+google+view,/client_secret|refresh_token|WKWebView|GoogleSignIn|UserDefaults|print\(|\.fullName|\.email\b/);
});

function phone(zh=false,implementation={}){
  const h=host(zh,{width:320,height:568,fontScale:3.1,dark:zh});
  const native=load('../'+folder+'index.ts',{expo:{
    requireOptionalNativeModule:name=>{assert.equal(name,'AtlasAppleSignIn');return implementation},
    requireNativeView:name=>{assert.equal(name,'AtlasAppleSignIn');return 'SystemAppleButton'}
  }});
  const identity=load('identityBridge.ts',{'../modules/atlas-apple-sign-in':native,
    '../modules/atlas-google-sign-in':{isAvailable:()=>assert.fail('Other mobile platform accessed')}});
  const access=account=>load('AssistantAccess.tsx',{...h.bindings,'./identityBridge':identity,
    './Membership':{},'./HelperConsent':{},'./helperStatus':{},'./account':{useAccount:()=>({}),
      googleWebClient:()=>assert.fail('iOS requested the web audience'),...account}});
  return {...h,identity,access};
}

for(const zh of [false,true])test('iOS Apple button is first, accessible and at least as large as both other methods · '+(zh?'zh':'en'),()=>{
  const {access,mount}=phone(zh,{hasGoogleClient:()=>true});
  const controls=access({}),methods=mount(controls.useMethods)(enabled);
  assert.deepEqual([methods.apple,methods.google,methods.email],[true,true,true]);
  const render=mount(controls.VerifiedMethods),screen=()=>render({methods});
  const initial=screen();
  const options=all(initial).filter(item=>item.props.onSignIn||item.props.onPress||item.type==='TextInput');
  assert.equal(options[0].type,'SystemAppleButton');
  assert.deepEqual(options.map(item=>item.props.label??item.props.accessibilityLabel??item.props.children),
    zh?['使用 Apple 登录','使用 Google 登录','电子邮箱','发送邮箱验证码']:['Continue with Apple','Continue with Google','Email address','Send email code']);
  assert.ok(style(options[0]).height>=44&&style(options[0]).minWidth>=140);
  const measures=all(initial).filter(e=>e.props.onLayout);
  assert.equal(measures.length,2);
  measures[0].props.onLayout({nativeEvent:{layout:{height:78}}});
  measures[1].props.onLayout({nativeEvent:{layout:{height:102}}});
  const grown=screen();
  assert.equal(style(all(grown).find(e=>e.props.onSignIn)).height,102);
  const group=all(grown).find(e=>e.props.children?.[0]?.type==='SystemAppleButton');
  assert.ok(style(group).padding>=10.2&&style(group).gap>=10.2);
  assert.equal(mount(controls.useMethods)({signIn:{...enabled.signIn,apple:false}}).google,false);
  const off=phone(zh,{hasGoogleClient:()=>false});
  const optionsOff=off.mount(off.access({}).useMethods)(enabled);
  assert.deepEqual([optionsOff.apple,optionsOff.google,optionsOff.email],[true,false,true]);
  const root=read('App.tsx');
  assert.match(root,/title="Account and settings" onClose=\{close\}>\s*\{Platform\.OS==='ios'&&accountPanel\}/);
});

function device(api,h){
  let saved,offline=false;
  const sent=[];
  const client=()=>load('account.ts',{...h.bindings,'./identityBridge':h.identity,
    '../modules/atlas-google-sign-in':{clear:async()=>{}},'./endpoints':{syncURL},'./consentStore':{consent:()=>true},
    './keyStore':{automaticSignIn:true,readDevice:async()=>'fixture-device-number',storeDevice:async()=>{},
      readKey:async()=>saved,storeKey:async value=>{saved=value}}},
    async(url,options)=>{
      assert.equal(url,syncURL);
      const payload=JSON.parse(options.body);
      sent.push(payload);
      if(offline)throw Error('offline');
      return api.sync(payload.action,payload);
    });
  return {client,sent,saved:()=>saved,offline:value=>{offline=value}};
}

for(const method of ['apple','google'])test('iPhone '+method+' signs in with the exact challenge and never persists provider tokens or codes',async t=>{
  const api=appleFixture(t,'worker'),checks=[],prompts=[];
  let state='authorized';
  const h=phone(false,{hasGoogleClient:()=>true,cancel:async()=>{},credentialState:async user=>{
    checks.push(user);if(state==='offline')throw Error();return state;
  },signIn:async(provider,nonce)=>{
    prompts.push({provider,nonce});
    if(provider==='google')return {status:'token',idToken:api.token(nonce,{iss:'https://accounts.google.com',aud:api.google})};
    api.replies.idToken=api.token(nonce);
    return {status:'token',idToken:api.replies.idToken,authorizationCode:'transient-code',user:'keychain-user'};
  }});
  const store=device(api,h),client=store.client(),access=h.access(client);
  const methods=h.mount(access.useMethods)(enabled);
  const done=Promise.withResolvers();
  const render=h.mount(access.VerifiedMethods);
  const entry=render({methods,onDone:()=>done.resolve()});
  const pressLogin=method==='apple'?all(entry).find(e=>e.props.onSignIn).props.onSignIn:()=>press(entry,'Continue with Google');
  pressLogin();pressLogin();
  await done.promise;
  assert.equal(prompts.length,1);
  const [challenge,signIn]=store.sent;
  assert.equal(prompts[0].nonce,signIn.nonce);
  assert.equal(challenge.provider,method);
  assert.equal(signIn.platform,method==='google'?'ios':undefined);
  assert.equal(signIn.authorizationCode,method==='apple'?'transient-code':undefined);
  assert.equal(signIn.user,undefined);
  assert.equal(store.saved().includes(signIn.idToken),false);
  assert.equal(store.saved().includes('transient-code'),false);
  assert.equal(JSON.parse(store.saved()).appleUser,method==='apple'?'keychain-user':undefined);
  store.offline(true);
  const away=store.client();await away.restoreAccount();
  assert.deepEqual(checks,[]);
  assert.ok(away.myKey());
  store.offline(false);
  for(const value of ['authorized','offline','revoked']){
    state=value;
    const relaunch=store.client();await relaunch.restoreAccount();
    assert.equal(!!relaunch.myKey(),method!=='apple'||value!=='revoked');
  }
  assert.deepEqual(checks,method==='apple'?Array(3).fill('keychain-user'):[]);
  if(method==='apple'){
    assert.equal(store.saved(),undefined);
    assert.equal(store.sent.at(-1).action,'signOut');
  }
});

test('linking Apple keeps the original email session and a confirmed delete clears the client and offers manual removal',async t=>{
  const api=appleFixture(t,'local');
  let checks=0;
  const h=phone(true,{credentialState:async()=>{checks++;return 'revoked'}});
  const store=device(api,h),client=store.client();
  let code;
  api.env.ATLAS_MAILER={send:async entry=>{code=entry.code}};
  await (await client.challenge('email','zh','fixture@example.org'))(code);
  const link=await client.challenge('apple','zh');
  await link({user:'keychain-user',idToken:api.token(link.nonce),authorizationCode:'absent'});
  assert.equal(JSON.parse(store.saved()).appleUser,undefined);
  const relaunch=store.client();await relaunch.restoreAccount();
  assert.equal(checks,0);
  const result=await relaunch.syncAction('delete');
  assert.equal(result,'removeAppleAccess');
  assert.equal(store.saved(),undefined);
  assert.equal(relaunch.myKey(),'');
});

test('Apple cancellation and stale native replies cannot finish a proof or displace email',async()=>{
  const result=Promise.withResolvers();
  let cancelled=0,finished=0;
  const h=phone(false,{cancel:async()=>{cancelled++},signIn:()=>result.promise,hasGoogleClient:()=>true});
  const access=h.access({challenge:async()=>Object.assign(()=>{finished++},{nonce:'original'})});
  const methods=h.mount(access.useMethods)(enabled);
  const render=h.mount(access.VerifiedMethods),view=()=>render({methods});
  all(view()).find(e=>e.props.onSignIn).props.onSignIn();
  await settle();
  render.unmount();
  result.resolve({status:'token',user:'person',idToken:'private',authorizationCode:'private'});
  await settle();
  assert.equal(cancelled,1);assert.equal(finished,0);
  const second=phone(false,{signIn:async()=>({status:'cancelled'})});
  const ui=second.access({challenge:async()=>Object.assign(()=>{finished++},{nonce:'nonce'})});
  const screen=second.mount(ui.VerifiedMethods),current=()=>screen({methods:second.mount(ui.useMethods)(enabled)});
  all(current()).find(e=>e.props.onSignIn).props.onSignIn();
  await settle();
  assert.match(text(current()),/Send email code/);
  assert.equal(finished,0);
});

for(const zh of [false,true])test('account deletion shows Apple Account instructions in the app and the public page · '+(zh?'zh':'en'),async()=>{
  const h=host(zh),opened=[];
  let state={room:'one',revision:1},operation;
  const {Cloud}=load('Cloud.tsx',{...h.bindings,'../assets/mark.png':1,'./AssistantAccess':{AssistantAccess:'AssistantAccess'},
    './HelperConsent':{},'./SharedReview':{},'./hosted':{},'./teamRoute':{readRegionalCode:()=>undefined},
    './regionStore':{},'./regionPlan':{},'./transfer':{},'./externalLink':{openLink:async u=>opened.push(u)},
    './account':{useAccount:()=>({snapshot:state,temporary:true}),reviewDeletion:()=>operation=Promise.resolve({appleSubscription:true,applePass:true}),
      syncAction:()=>{state=undefined;return operation=Promise.resolve('removeAppleAccess')}}});
  const render=h.mount(Cloud),view=()=>render({expanded:true});
  press(view(),zh?'设置':'Settings');
  press(view(),zh?'删除账号':'Delete account');await operation;
  assert.match(text(view()),zh?/生效日期和剩余天数不变/:/start date and remaining days/);
  assert.match(text(view()),zh?/不会取消订阅.*有效订阅.*恢复/:/won’t cancel your subscription.*restore an active subscription/);
  press(view(),zh?'打开 Apple 订阅管理':'Open Apple subscriptions');
  assert.equal(opened.pop(),'https://apps.apple.com/account/subscriptions');
  press(view(),zh?'确认 · 删除账号':'Confirm · Delete account');await operation;
  assert.match(text(view()),zh?/通过 Apple 登录/:/Sign in with Apple/);
  press(view(),zh?'如何移除 Apple 授权':'How to remove Apple access');
  assert.deepEqual(opened,[help]);
  const elements=new Map();
  const element=id=>{
    if(!elements.has(id))elements.set(id,{value:'',dataset:{},addEventListener(type,handler){this[type]=handler},
      reportValidity:()=>true,reset(){},focus(){},append(...parts){this.appended=parts}});
    return elements.get(id);
  };
  const document={getElementById:element,createElement:tag=>({tag}),querySelectorAll:()=>[],
    body:{dataset:{api:syncURL}},documentElement:{lang:zh?'zh-CN':'en'}};
  const fetch=async(_,options)=>{
    const {action}=JSON.parse(options.body);
    return Response.json(action==='delete'?{deleted:true,removeAppleAccess:true}:action==='prepareDelete'?
      {playMember:false,applePass:true,appleSubscription:true}:{});
  };
  compileFunction(read('deploy/delete-account.js'),['window','document','fetch'])({addEventListener(){}},document,fetch);
  await settle();
  const event={preventDefault(){}};
  element('account-code').value='a'.repeat(64);
  await element('key-check').submit(event);
  for(const id of ['apple-pass','apple-subscription'])assert.equal(element(id).hidden,false);
  await element('delete-account').submit(event);
  for(const id of ['apple-pass','apple-subscription'])assert.equal(element(id).hidden,true);
  const [instruction,,link]=element('status').appended;
  assert.match(instruction,zh?/通过 Apple 登录/:/Sign in with Apple/);
  assert.equal(link.href,help);
  assert.equal(element('account-code').value,'');
  assert.ok(element('delete-account').hidden);
});
