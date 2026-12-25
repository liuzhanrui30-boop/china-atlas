import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {providers,updateProviders} from '../src/providerChoice.ts';
import {buildHelp} from '../deploy/store-pages.mjs';
import {playFixture,ok} from './play-fixture.mjs';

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
  for(const lang of ['en','zh-CN']){
    const page=name=>read(join(dir,name,lang==='en'?'':'zh','index.html'));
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
