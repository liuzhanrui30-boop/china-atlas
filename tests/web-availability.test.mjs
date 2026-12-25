import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {providers,updateProviders} from '../src/providerChoice.ts';
import {buildHelp} from '../deploy/store-pages.mjs';
import {playFixture,ok} from './play-fixture.mjs';
import {host,load,all,press,text} from './ios-host.mjs';

const read=path=>readFileSync(path,'utf8');
const script=file=>compileFunction(read('deploy/'+file+'.js'),['document','fetch','location','window']);
const help=script('help'),deletion=script('delete-account');
const tick=()=>new Promise(setImmediate);
const fallback=html=>html.match(/<span id="ai-recipients">([^<]+)<\/span>/)[1];

test('privacy and deletion disclosures are readable in the generated English and Chinese HTML without scripts',t=>{
  const dir=mkdtempSync('web-policy-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildHelp(dir);
  for(const lang of ['','zh']){
    const main=name=>read(join(dir,name,lang,'index.html')).match(/<main>([\s\S]*?)<\/main>/)[1];
    const privacy=main('privacy'),deletion=main('delete-account').split('<div id="methods">')[0];
    for(const html of [privacy,deletion]){
      assert.doesNotMatch(html,/<(?:template|script|noscript|details)\b|<!--|\bhidden\b|display:\s*none|visibility:\s*hidden/i);
      assert.match(html,lang?/已用的免费提问次数/:/number of free questions used/);
      assert.match(html,lang?/日期、时长和结算状态/:/dates, duration and settlement status/);
    }
    assert.match(deletion,lang?/删除登录记录、当前登录信息/:/delete your sign-in records, active sign-ins/);
    assert.match(deletion,lang?/不关联账号的购买凭证哈希值/:/pass purchase hash/);
    assert.match(deletion,lang?/不会取消 Google Play 订阅/:/does not cancel a Google Play subscription/);
    assert.match(deletion,lang?/不会取消订阅.*可恢复有效订阅或通行证的剩余天数/:/won’t cancel your subscription.*restore an active subscription or remaining pass days/);
    assert.match(deletion,/href="https:\/\/apps\.apple\.com\/account\/subscriptions"/);
    assert.match(deletion,/href="https:\/\/support\.apple\.com\/en-us\/102571"/);
    assert.match(deletion,lang?/通过 Apple 登录.*撤销授权/:/Sign in with Apple.*revoke access/);
    assert.match(privacy,lang?/iCloud.*本机钥匙串/:/iCloud.*Keychain/);
    assert.match(privacy,lang?/不向 Apple 索取姓名或邮箱.*加密令牌/:/not request your name or email from Apple.*encrypted token/);
    assert.match(privacy,lang?/不保存签名交易.*有效订阅可在新的 China Atlas 账号中恢复/:/do not save the signed transaction.*restore an active subscription/);
    assert.match(privacy,lang?/App Store 或 Google Play 国家/:/App Store or Google Play country/);
    assert.match(deletion,lang?/私有恢复副本在 30 天内到期/:/Private recovery copies expire within 30 days/);
    assert.match(fallback(privacy),lang?/发送前请核对.*DeepSeek.*。$/:/Before sending.*DeepSeek.*\.$/);
    for(const [en,zh] of [
      ['Where offered','如已提供'],['team sync, Helper requests','旅伴同步、小助手提问'],
      ['separate from Helper','与小助手、翻译和行程备份分别授权'],
      ['without the page path or query','不含页面路径或查询参数'],['six-digit code','六位验证码'],
      ['Only answered questions count','收到回答才计次'],['a hash of the purchase token','购买凭证的哈希值'],
      ['personal translation counts','个人翻译计数'],['up to ten recent messages','最近最多十条消息'],
      ['your text or resized photo','所选文字或压缩照片'],['the other service can receive','备用服务商'],
      ['reporting an answer sends','举报时仅向 China Atlas 客服提交回答文字'],
      ['Selection and preview take place on your device','选择和预览均在本机完成'],
      ['a China Atlas partner code','China Atlas 的合作编号'],['contact email with this agency','联系邮箱交给这家旅行社'],
      ['the email after 90 days','邮箱将在 90 天后'],
    ])assert.ok(privacy.includes(lang?zh:en),lang?zh:en);
  }
});

// Run the shipped scripts with the actual hidden attributes and status payloads.
// Never load Google, send a code or contact a model.
async function visit(html,lang,status,methods){
  const nodes={},fields={category:{options:[]}};
  for(const match of html.matchAll(/<\w+[^>]* data-([a-z]+) hidden>/g))
    (nodes[match[1]]??=[]).push({hidden:true,remove(){this.removed=true}});
  const element=id=>fields[id]??={hidden:!!html.match(new RegExp('id="'+id+'"[^>]* hidden')),
    value:'',dataset:{},addEventListener(){},reset(){}};
  const deleting=html.includes('id="key-check"'),privacy=html.includes('id="ai-recipients"');
  if(privacy)element('ai-recipients').textContent=fallback(html);
  const document={documentElement:{lang},body:{dataset:{api:'https://test.invalid/api/'+(deleting?'sync':'support'),sync:'https://test.invalid/api/sync'}},
    getElementById:id=>html.includes('id="'+id+'"')?element(id):null,
    querySelectorAll:selector=>nodes[selector.match(/^\[data-(\w+)\]$/)?.[1]]??[]};
  const requests=[];
  (deleting?deletion:help)(document,async(url,init)=>{
    requests.push([url,init]);
    if(url.endsWith('/sync'))return Response.json(methods);
    if(status instanceof Error)throw status;
    return status===null?new Response(null,{status:503}):Response.json(status);
  },{search:''},{addEventListener(){}});
  await tick();
  for(const [url,init] of requests){
    assert.equal(init.credentials,'omit');
    if(url.endsWith('/sync'))assert.deepEqual(JSON.parse(init.body),{action:'deletionMethods'});
    else{
      assert.ok(url.endsWith('/plan/status'));
      assert.deepEqual(init.headers,{Accept:'application/vnd.atlas.status+json'});
    }
  }
  return {element,nodes};
}

for(const kind of ['local','worker'])test(kind+' service controls both languages across all 32 website configurations',async t=>{
  const dir=mkdtempSync('web-mix-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildHelp(dir);
  const api=playFixture(t,kind),products=api.env.ATLAS_PLAY_PRODUCT_IDS;
  const getStatus=async()=>ok(await api.send('/api/plan/status',undefined,{headers:{accept:'application/vnd.atlas.status+json'}}));
  const getMethods=async()=>ok(await api.sync('deletionMethods'));
  for(let mix=0;mix<32;mix++){
    const mail=!!(mix&1),google=!!(mix&2),ai=!!(mix&4),ceiling=!!(mix&8),member=!!(mix&16);
    Object.assign(api.env,{ATLAS_PLAY_PRODUCT_IDS:member?products:'',ATLAS_EMAIL_SIGN_IN:'1',
      ATLAS_MAILER:mail?{send(){throw Error('Unexpected mail')}}:undefined,
      ATLAS_GOOGLE_CLIENT_ID:google?'fixture':undefined,DEEPSEEK_API_KEY:ai?'fixture':undefined,
      ATLAS_INPUT_USD_PER_MILLION:'0.001',ATLAS_OUTPUT_USD_PER_MILLION:'0.002',ATLAS_MONTHLY_USD:ceiling?'1':''});
    const status=await getStatus(),methods=await getMethods();
    assert.equal(status.enabled,ai,'An empty ceiling leaves the daily limits in effect');
    assert.deepEqual(status.signIn,{email:mail,google,apple:false});
    assert.equal(status.playBilling,member);
    assert.equal(methods.email,mail);
    assert.equal(!!methods.googleClientId,google);
    const helper=ai&&(mail||google),billing=helper&&member;
    updateProviders(status.providers,status.dailyQuestionLimit,status);
    const routes=providers();
    assert.equal(!!routes.helper.length&&!routes.questionsClosed,helper);
    assert.equal(!!routes.text.length,ai);
    assert.equal(!!routes.photo.length,ai);
    const expected={helper,photo:ai};
    for(const lang of ['en','zh-CN']){
      const page=name=>read(join(dir,name,lang==='en'?'':'zh','index.html'));
      const support=await visit(page('support'),lang,status,methods);
      assert.deepEqual(Object.keys(support.nodes).sort(),['helper','photo']);
      for(const [key,items] of Object.entries(support.nodes)){
        for(const item of items)assert.equal(!item.hidden&&!item.removed,expected[key],[mix,lang,key].join(' '));
      }
      assert.equal(/pass or subscription|通行证或订阅/.test(support.element('helper-allowance').textContent),billing);
      assert.match(page('support'),/id="request"/);
      const privacy=await visit(page('privacy'),lang,status,methods);
      assert.deepEqual(privacy.nodes,{});
      const recipients=privacy.element('ai-recipients').textContent;
      assert.equal(/Helper|小助手/.test(recipients),helper);
      assert.equal(/DeepSeek/.test(recipients),ai);
      assert.equal(/Text translation|文字翻译/.test(recipients),ai);
      assert.equal(/Photo translation|照片翻译/.test(recipients),ai);
      if(!ai)assert.match(recipients,lang==='en'?/No AI services/:/未列出可用的 AI 服务/);
      const {element}=await visit(page('delete-account'),lang,status,methods);
      assert.equal(element('google-start').hidden,!google);
      assert.equal(element('email-check').hidden,!mail);
      assert.equal(element('key-check').hidden,false);
      assert.equal(element('delete-account').hidden,true);
    }
  }
  // A missing web audience cannot unlock questions, even if native Google is configured.
  Object.assign(api.env,{ATLAS_MAILER:undefined,ATLAS_GOOGLE_WEB_CLIENT_ID:'wrong'});
  const stale=await getStatus(),methods=await getMethods();
  assert.equal(stale.signIn.google,true);
  assert.equal(methods.googleClientId,null);
  assert.equal(stale.googleWeb,false);
  updateProviders(stale.providers,stale.dailyQuestionLimit,stale);
  assert.equal(providers().questionsClosed,true);
  Object.assign(api.env,{ATLAS_GOOGLE_CLIENT_ID:undefined,ATLAS_GOOGLE_IOS_CLIENT_ID:'fixture.apps.googleusercontent.com',
    ATLAS_APPLE_CLIENT_ID:'app.example.travel'});
  const nativeOnly=await getStatus();
  assert.equal(nativeOnly.googleIOS,true);
  assert.equal(nativeOnly.googleWeb,false);
  updateProviders(nativeOnly.providers,nativeOnly.dailyQuestionLimit,nativeOnly);
  assert.equal(providers().questionsClosed,true);
  updateProviders(nativeOnly.providers,nativeOnly.dailyQuestionLimit,{...nativeOnly,signedIn:true,identityVerified:true});
  assert.equal(providers().questionsClosed,undefined);
  for(const lang of ['en','zh-CN']){
    const page=name=>read(join(dir,name,lang==='en'?'':'zh','index.html'));
    for(const [stores,listing,active] of [[[],true,false],[['apple'],false,false],[['apple'],true,true]]){
      const status={...stale,signIn:{email:true},playBilling:false,billingStores:stores,
        appStoreURL:listing?'https://apps.apple.com/app/id123456':undefined,dailyQuestionLimit:37};
      const support=await visit(page('support'),lang,status,methods);
      assert.equal(/pass or subscription|通行证或订阅/.test(support.element('helper-allowance').textContent),active);
    }
    for(const data of [stale,null,{},new Error('offline'),{...stale,signInPaused:true}]){
      const support=await visit(page('support'),lang,data,methods);
      assert.ok(support.nodes.helper.every(n=>n.hidden));
      const html=page('privacy'),{nodes,element}=await visit(html,lang,data,methods);
      assert.deepEqual(nodes,{});
      const recipients=element('ai-recipients').textContent;
      assert.doesNotMatch(recipients,/Helper|小助手/);
      if(!data?.providers)assert.equal(recipients,fallback(html));
      else assert.match(recipients,/Text translation|文字翻译/);
    }
  }
});

for(const zh of [false,true])test('web settings and credits distinguish Apple sales from existing access · '+(zh?'zh':'en'),async()=>{
  const h=host(zh),url='https://apps.apple.com/app/id123456';
  h.native.Platform.OS='web';
  const payload={enabled:true,signedIn:true,identityVerified:true,signIn:{email:true},
    playBilling:false,billingStores:[],appStoreURL:url};
  const {readStatus}=load('helperStatus.ts',{...h.bindings,'./billing':{},'./account':{},
    './providerAccess':{playHeaders:()=>({})},'./providerChoice':{updateProviders:()=>{}},'./endpoints':{planURL:'/api/plan'}},
    async()=>Response.json(payload));
  const state={providers:{helper:[{name:'Fixture'}],text:[],photo:[]}};
  const refresh=async()=>{state.status=await readStatus('signed-in',new AbortController().signal)};
  const bindings={...h.bindings,'./helperStatus':{useHelperStatus:()=>state},'./account':{},'./identityBridge':{},
    './billing':{},'./HelperConsent':{ConsentSetting:'Consent'},'./Membership':{Membership:'Membership'}};
  const access=load('AssistantAccess.tsx',bindings);
  const render=h.mount(access.AssistantAccess),settings=()=>render({settings:true});
  const credits=h.mount(load('WebCredits.tsx',{...bindings,'./AssistantAccess':access,'./TravelKit':{Credits:'Credits'}}).WebCredits);
  const label=zh?'会员':'Membership';
  await refresh();
  assert.equal(state.status.appStoreURL,undefined);
  assert.ok(!text(settings()).includes(label));
  assert.equal(credits().props.billing,false);
  payload.billingStores=['apple'];delete payload.appStoreURL;
  await refresh();
  assert.equal(state.status.billing,false);
  payload.appStoreURL=url;await refresh();
  assert.equal(credits().props.billing,true);
  assert.equal(credits().props.appleTerms,true);
  press(settings(),label);
  const sheet=()=>all(settings()).find(item=>item.type==='Membership');
  assert.equal(sheet().props.appStoreURL,url);
  assert.equal(sheet().props.manageOnly,false);
  state.providers.questionsClosed=true;
  assert.equal(sheet(),undefined);
  assert.equal(credits().props.billing,false);
  Object.assign(payload,{billingStores:[],subscriptionStores:['apple'],member:true});
  await refresh();
  assert.equal(sheet().props.manageOnly,true);
  assert.equal(sheet().props.appleSubscription,true);
  assert.equal(credits().props.billing,true);
  assert.equal(credits().props.appleTerms,true);
  assert.equal(credits().props.questions,false);
  assert.match(text(settings()),zh?/Apple 账户设置/:/Apple Account settings/);
});
