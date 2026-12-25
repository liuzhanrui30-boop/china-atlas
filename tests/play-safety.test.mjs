import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {buildHelp} from '../deploy/store-pages.mjs';
import {sendReport} from '../src/reports.ts';
import {billingCases,billingFixture} from './play-warning-fixture.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

const output=resolve('dist/g1/store-fixtures');
const read=file=>readFileSync(resolve(output,file),'utf8');

test('a report sends exactly two fields with no referrer or credentials and requires a receipt',async()=>{
  const endpoint=config.cloud+'/api/support';
  const answer='Check with the venue.';
  const post=async(url,init)=>{
    assert.equal(url,endpoint);
    assert.deepEqual(JSON.parse(init.body),{answer,reason:'unsafe'});
    assert.equal(init.credentials,'omit');
    assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(init.redirect,'error');
    return Response.json({receipt:'a'.repeat(64)});
  };
  const result=await sendReport(endpoint,{answer,account:'unused',transcript:[]},'unsafe',post);
  assert.equal(result.length,64);
  for(const response of [Response.json({}),Response.json({receipt:'short'}),new Response(null,{status:503})])
    await assert.rejects(sendReport(endpoint,{answer},'unsafe',async()=>response));
});

test('public deletion and privacy pages are bilingual, reachable from support and cached independently',()=>{
  buildHelp(output);
  for(const lang of ['','zh/']){
    const html=read('delete-account/'+lang+'index.html');
    assert.match(html,/China Atlas/);
    assert.ok(html.includes(config.cloud+'/api/sync'));
    assert.match(html,/type="password" required/);
    assert.match(html,/delete-account\.js/);
    assert.match(html,/<meta name="referrer" content="strict-origin-when-cross-origin">/);
    assert.doesNotMatch(html,/Cross-Origin-Opener-Policy/i);
    for(const name of ['privacy','support']){
      assert.match(read(name+'/'+lang+'index.html'),/<meta name="referrer" content="no-referrer">/);
    }
    assert.match(html,/method="post"/);
    assert.ok(html.includes(lang?'删除范围':'What is deleted'));
    assert.ok(html.includes(lang?'仍会保留':'What remains'));
    for(const page of ['privacy','support'])assert.ok(read(page+'/'+lang+'index.html').includes('delete-account/'+lang+'"'));
    const privacy=read('privacy/'+lang+'index.html');
    assert.ok(html.includes(lang?'确认后，在线服务会删除登录记录、当前登录信息':'Once you confirm, we delete your sign-in records, active sign-ins'));
    assert.ok(privacy.includes(lang?'我们按功能保留 AI 用量和费用的每日合计，不含账号信息、消息或照片。':
      'We keep daily totals of AI usage and cost by feature without account details, messages or photos.'));
    if(lang){
      const support=read('support/zh/index.html');
      assert.ok(support.includes('在“行程”的离线选项中可保存双语每日路线卡。网页版还可在“工具”中检查离线文件、提前下载照片。'));
      assert.ok(support.includes('打开“工具” › 车站与机场'));
      assert.ok(privacy.includes('“诊断”默认关闭'));
      assert.ok(privacy.includes('开启“诊断”后，我们统计活跃安装和新建行程次数。'));
    }
    const backups=lang?'个人备份':'personal backups';
    assert.equal(html.split(backups).length-1,1);
    assert.ok(html.indexOf(backups)<html.indexOf('id="delete-account"'));
    assert.ok(privacy.includes(lang?'移除凭据、个人备份':'remove your credentials, personal backups'));
    assert.ok(privacy.includes(lang?'在联网时从云端副本中删除':'removes these fields from cloud copies when connected'));
    for(const page of [privacy,html]){
      assert.ok(page.includes(lang?'预订、备注和未同步的更改':'bookings, notes and unsynced changes')||
        page.includes(lang?'预订、备注、未同步的更改':'bookings, notes, unsynced changes'));
      assert.ok(page.includes(lang?'带密钥的单向哈希值':'one-way keyed hash'));
      assert.ok(page.includes(lang?'已用的免费提问次数':'number of free questions used'));
    }
    assert.ok(privacy.includes(lang?'收到回答才计次':'Only answered questions count'));
    assert.ok(privacy.includes(lang?'每个已验证账号':'per verified account'));
    assert.ok(privacy.includes(lang?'购买凭证的哈希值':'a hash of the purchase token'));
    assert.ok(privacy.includes(lang?'不含页面路径或查询参数':'without the page path or query'));
    assert.ok(privacy.includes(lang?'一次性旅行通行证和自动续订会员':'one-time trip passes and renewing subscriptions'));
    assert.ok(privacy.includes(lang?'网页不提供购买。iPhone 上的通行证和订阅由 App Store 处理':'Purchases are unavailable on the web. On iPhone, the App Store handles trip passes and subscriptions'));
    assert.doesNotMatch(privacy,/no advertising tracker or in-app checkout|未集成广告追踪或应用内收款/);
    for(const page of [privacy,html])assert.ok(page.includes(lang?'日期、时长和结算状态':'dates, duration and settlement status'));
    assert.match(html,/<div id="subscription" hidden>/);
    assert.ok(html.includes(lang?'Google Play 可能会继续扣费':'Google Play may keep charging you'));
    assert.ok(html.indexOf('https://play.google.com/store/account/subscriptions')<html.indexOf('type="checkbox"'));
    assert.match(html,/href="https:\/\/play\.google\.com\/store\/account\/subscriptions" target="_blank" rel="noopener noreferrer"/);
    assert.match(html,/id="google-start" hidden/);
    assert.match(html,/id="email-check" method="post" autocomplete="off" hidden/);
    assert.match(html,/default-src 'none';/);
    assert.match(html,/script-src 'self' https:\/\/accounts\.google\.com\/gsi\/client; frame-src https:\/\/accounts\.google\.com\/gsi\/;/);
    assert.match(html,/base-uri 'none'; form-action 'none'/);
    assert.doesNotMatch(html,/unsafe-inline|unsafe-eval|<script[^>]*src="https:/);
    assert.doesNotMatch(read('support/'+lang+'index.html'),/accounts\.google\.com/);
    assert.ok(privacy.includes(lang?'十分钟':'ten minutes'));
    assert.match(privacy,/DeepSeek/);
    assert.ok(privacy.includes(lang?'安卓应用':'Android'));
    assert.ok(privacy.includes(lang?'迁移到新设备':'transfer them to a new device'));
    assert.ok(privacy.includes(lang?'登录凭据、邀请码、对话、客服回执':'Sign-in credentials, invitations, chats, support receipts'));
    assert.doesNotMatch(privacy,/backup is disabled|已关闭安卓备份/);
    assert.ok(privacy.includes(lang?'举报和屏蔽':'Reports and blocked contributors'));
  }
  const pages=readFileSync('deploy/github-pages.mjs','utf8');
  for(const item of ['delete-account/','delete-account/zh/','delete-account.js'])
    assert.equal(pages.split("'"+item+"'").length-1,2);
});

async function deletionPage(send,lang='en'){
  const elements={},requests=[],scripts=[],events={},gis={};
  const element=id=>elements[id]??={
    hidden:['delete-account','google-start','google-check','email-check','code-check','subscription','pass'].includes(id),
    value:'',dataset:{},reset(){},focus(){},reportValidity:()=>true,
    addEventListener(type,fn){this[type]=fn}
  };
  const window={addEventListener:(type,fn)=>{events[type]=fn},location:{reload(){}}};
  const document={
    body:{dataset:{api:config.cloud+'/api/sync'}},documentElement:{lang},
    getElementById:element,querySelectorAll:()=>Object.values(elements),createElement:name=>({name}),
    head:{appendChild(script){
      assert.equal(script.referrerPolicy,undefined, 'inherit the page policy for the Google script');
      scripts.push({src:script.src,key:element('account-code').value,email:element('email').value});
      window.google={accounts:{id:{
        initialize:options=>Object.assign(gis,options),
        renderButton:target=>{gis.rendered=target===element('google-button')}
      }}};
      script.onload();
    }}
  };
  const fetch=async(target,init)=>{
    const data=JSON.parse(init.body);
    requests.push({target,init,data});
    return send(data);
  };
  runInNewContext(readFileSync('deploy/delete-account.js','utf8'),{document,window,fetch,setTimeout,clearTimeout,AbortController});
  await new Promise(setImmediate);
  const submit=id=>element(id).submit({preventDefault(){}});
  return {element,requests,scripts,events,gis,submit};
}

for(const kind of ['local','worker'])test(kind+' web deletion shows the billing warning for every nonfinal Play state in both languages',async t=>{
  const {api,token,select}=await billingFixture(t,kind);
  for(const lang of ['en','zh-CN'])for(const example of billingCases){
    select(example);
    const {element,submit,requests}=await deletionPage(data=>api.send('/api/sync',data),lang);
    assert.equal(element('subscription').hidden,true);
    element('account-code').value=token;
    await submit('key-check');
    assert.equal(element('delete-account').hidden,false);
    assert.equal(element('subscription').hidden,!example.warn,JSON.stringify(example));
    assert.deepEqual(requests.map(r=>r.data.action),['deletionMethods','prepareDelete']);
  }
});

test('deletion distinguishes a restorable pass from a renewable subscription in both languages',async()=>{
  buildHelp(output);
  for(const lang of ['en','zh-CN']){
    const html=read('delete-account/'+(lang==='en'?'':'zh/')+'index.html');
    assert.match(html,/<p id="pass" hidden>/);
    assert.match(html,lang==='en'?/remaining pass days with the same Google account/:/同一 Google 账号可恢复/);
    for(const playMember of [false,true]){
      const {element,submit,events}=await deletionPage(data=>Response.json(data.action==='deletionMethods'?
        {email:false,googleClientId:null}:{playMember,playPass:true}),lang);
      element('account-code').value='b'.repeat(64);
      await submit('key-check');
      assert.equal(element('pass').hidden,false);
      assert.equal(element('subscription').hidden,!playMember);
      events.pagehide();
      assert.equal(element('pass').hidden,true);
    }
  }
});

test('web deletion reviews the private key before confirmation, clears it and refuses false success',async()=>{
  const url=config.cloud+'/api/sync';
  for(const [reply,success] of [[Response.json({}),false],[Response.json({deleted:true},{status:503}),false],
    [Response.json({},{status:401}),false],[Response.json({deleted:true}),true]]){
    const {element,requests,submit,scripts}=await deletionPage(data=>{
      if(data.action==='deletionMethods')return Response.json({email:false,googleClientId:null});
      if(data.action==='prepareDelete')return Response.json({playMember:false});
      return reply;
    });
    const field=element('account-code'),form=element('delete-account'),status=element('status');
    const expected='b'.repeat(64);
    assert.equal(form.hidden,true);
    assert.equal(element('google-start').hidden,true);
    assert.equal(element('email-check').hidden,true);
    await element('google-start').onclick();
    assert.deepEqual(scripts,[]);
    field.value=expected;
    await submit('key-check');
    assert.equal(field.value,'');
    assert.equal(form.hidden,false);
    assert.equal(element('subscription').hidden,true);
    assert.deepEqual(requests.map(r=>r.data),[{action:'deletionMethods'},{action:'prepareDelete',token:expected}]);
    await submit('delete-account');
    assert.equal(requests.length,3);
    for(const seen of requests){
      assert.equal(seen.target,url);
      assert.equal(seen.init.method,'POST');
      assert.equal(seen.init.credentials,'omit');
      assert.equal(seen.init.redirect,'error');
      assert.equal(seen.init.cache,'no-store');
      assert.equal(seen.init.referrerPolicy,'no-referrer');
    }
    assert.deepEqual(JSON.parse(requests.at(-1).init.body),{action:'delete',token:expected});
    assert.equal(field.value,'');
    assert.equal(form.hidden,success||reply.status===401);
    if(reply.status===401)assert.equal(element('methods').hidden,false);
    assert.equal(status.dataset.error,String(!success));
    assert.equal(status.textContent.includes('Account and shared trip deleted.'),success);
  }
});

test('email verification follows the Play billing warning flag and uses a scoped proof',async()=>{
  for(const playMember of [false,true]){
    const deletionToken='a'.repeat(64),nonce='d'.repeat(64);
    const {element,submit,requests,scripts}=await deletionPage(data=>Response.json({
      deletionMethods:{email:true,googleClientId:null},challenge:{nonce},prepareDelete:{deletionToken,playMember},delete:{deleted:true}
    }[data.action]),'zh-CN');
    assert.equal(element('email-check').hidden,false);
    assert.equal(element('subscription').hidden,true);
    element('email').value='visitor@example.org';
    await submit('email-check');
    assert.equal(element('code-check').hidden,false);
    element('code').value='012345';
    await submit('code-check');
    assert.equal(element('email').value,'');
    assert.equal(element('code').value,'');
    assert.equal(element('subscription').hidden,!playMember);
    assert.equal(element('delete-account').hidden,false);
    assert.equal(requests.length,3);
    await submit('delete-account');
    assert.deepEqual(requests.map(r=>r.data),[
      {action:'deletionMethods'},
      {action:'challenge',provider:'email',email:'visitor@example.org',language:'zh'},
      {action:'prepareDelete',provider:'email',email:'visitor@example.org',nonce,code:'012345'},
      {action:'delete',deletionToken}
    ]);
    assert.match(element('status').textContent,/已删除账号/);
    assert.deepEqual(scripts,[]);
  }
});

test('Google loads only after selection and passes the challenge nonce to the sign-in button',async()=>{
  const nonce='a'.repeat(64),deletionToken='c'.repeat(64);
  const {element,submit,scripts,gis,requests}=await deletionPage(data=>Response.json({
    deletionMethods:{email:true,googleClientId:'web.apps.googleusercontent.com'},challenge:{nonce},
    prepareDelete:{deletionToken,playMember:true},delete:{deleted:true}
  }[data.action]));
  assert.equal(element('google-start').hidden,false);
  assert.deepEqual(scripts,[]);
  element('account-code').value='b'.repeat(64);
  element('email').value='visitor@example.org';
  await element('google-start').onclick();
  assert.deepEqual(scripts,[{src:'https://accounts.google.com/gsi/client',key:'',email:''}]);
  assert.equal(gis.rendered,true);
  assert.equal(gis.client_id,'web.apps.googleusercontent.com');
  assert.equal(gis.nonce,nonce);
  assert.equal(gis.auto_select,false);
  await gis.callback({credential:'recorded-test-response'});
  assert.equal(requests.length,3);
  assert.deepEqual(requests[2].data,{action:'prepareDelete',provider:'google',nonce,idToken:'recorded-test-response'});
  assert.equal(element('subscription').hidden,false);
  await submit('delete-account');
  assert.deepEqual(requests[3].data,{action:'delete',deletionToken});
});

test('a failed review, malformed answer or page exit prevents accidental deletion',async()=>{
  for(const [result,ready] of [[Response.json({},{status:503}),false],[Response.json({playMember:0}),false],[Response.json({playMember:true}),true]]){
    const {element,submit,events,requests}=await deletionPage(data=>data.action==='deletionMethods'?Response.json({}):result);
    element('account-code').value='c'.repeat(64);
    await submit('key-check');
    assert.equal(element('delete-account').hidden,!ready);
    events.pagehide();
    assert.equal(element('delete-account').hidden,true);
    await submit('delete-account');
    assert.equal(requests.length,2);
  }
});

test('support keeps the message until the server confirms a new private receipt in either language',async()=>{
  for(const lang of ['en','zh-CN']){
    const elements={};
    let resets=0,reply;
    const element=id=>elements[id]??={dataset:{},options:[],value:'',hidden:true,scrollIntoView(){},reset(){resets++}};
    const document={body:{dataset:{api:config.cloud+'/api/support'}},documentElement:{lang},
      querySelectorAll:()=>Object.values(elements),getElementById:element};
    const fetch=async(url,init)=>{
      assert.equal(url,document.body.dataset.api);
      assert.equal(JSON.parse(init.body).message,'A question from the support form');
      return reply;
    };
    runInNewContext(readFileSync('deploy/help.js','utf8'),{document,window:{addEventListener(){}},
      location:{search:''},URLSearchParams,fetch,AbortController,setTimeout,clearTimeout});
    element('message').value='A question from the support form';
    element('agree').checked=true;
    const submit=async response=>{
      reply=response;
      element('request').onsubmit({preventDefault(){}});
      await new Promise(setImmediate);
    };
    const expires=Date.now()+86400000;
    for(const result of [{},{expires},{receipt:'local-draft',expires},{receipt:'a'.repeat(64)}]){
      await submit(Response.json(result));
      assert.equal(element('status').dataset.error,'true');
      assert.equal(element('ticket').hidden,true);
      assert.equal(element('receipt').value,'');
      assert.equal(resets,0);
    }
    const receipt='a'.repeat(64);
    await submit(Response.json({expires,receipt}));
    assert.equal(element('status').dataset.error,'false');
    assert.equal(element('receipt').value,receipt);
    assert.equal(element('ticket').hidden,false);
    assert.equal(resets,1);
  }
});

test('paused web deletion directs both languages to support and keeps private-key deletion available',async()=>{
  for(const lang of ['en','zh-CN'])for(const before of [true,false]){
    const {element,submit,requests,scripts}=await deletionPage(data=>{
      if(data.action==='deletionMethods')return Response.json(before?{signInPaused:true}:{email:true});
      if(data.action==='challenge')return Response.json({code:'sign_in_paused'},{status:503});
      if(data.action==='prepareDelete')return Response.json({playMember:false});
      assert.equal(data.action,'delete');
      return Response.json({deleted:true});
    },lang);
    if(!before){
      element('email').value='traveler@example.org';
      await submit('email-check');
    }
    assert.match(element('status').textContent,lang==='en'?/Support will handle your request/:/客服会处理你的请求/);
    for(const id of ['google-start','google-check','email-check','code-check','delete-account'])assert.equal(element(id).hidden,true);
    assert.equal(element('methods').hidden,false);
    assert.equal(element('key-check').hidden,false);
    assert.equal(scripts.length,0);
    element('account-code').value='a'.repeat(64);
    await submit('key-check');
    assert.equal(element('delete-account').hidden,false);
    await submit('delete-account');
    assert.deepEqual(requests.at(-1).data,{action:'delete',token:'a'.repeat(64)});
  }
});

test('temporary identity lookup failures on the deletion page ask for a retry in both languages',async()=>{
  for(const lang of ['en','zh-CN'])for(const before of [true,false]){
    const {element,submit}=await deletionPage(data=>{
      if(data.action==='deletionMethods'&&!before)return Response.json({email:true});
      return Response.json({code:'sign_in_retry'},{status:503});
    },lang);
    if(!before){
      element('email').value='sample@example.org';
      await submit('email-check');
      assert.equal(element('email-check').hidden,false);
    }
    assert.equal(element('status').textContent,lang==='en'?'Couldn’t sign in. Try again.':'登录未完成，请重试。');
    assert.equal(element('key-check').hidden,false);
  }
});
