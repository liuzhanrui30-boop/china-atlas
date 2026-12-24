import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';
import {buildHelp} from '../deploy/store-pages.mjs';
import {sendReport} from '../src/reports.ts';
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
    assert.match(html,/method="post"/);
    assert.ok(html.includes(lang?'删除范围':'What is deleted'));
    assert.ok(html.includes(lang?'仍会保留':'What remains'));
    for(const page of ['privacy','support'])assert.ok(read(page+'/'+lang+'index.html').includes('delete-account/'+lang+'"'));
    const privacy=read('privacy/'+lang+'index.html');
    for(const page of [privacy,html]){
      assert.ok(page.includes(lang?'带密钥的单向哈希值':'one-way keyed hash'));
      assert.ok(page.includes(lang?'已用的免费提问次数':'number of free questions used'));
    }
    assert.ok(privacy.includes(lang?'收到回答才计次':'Only answered questions count'));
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

test('web deletion posts only the authenticated delete action, clears the field and refuses false success',async()=>{
  const code=readFileSync('deploy/delete-account.js','utf8');
  const url=config.cloud+'/api/sync';
  for(const [reply,success] of [[Response.json({}),false],[Response.json({deleted:true},{status:503}),false],
    [Response.json({},{status:401}),false],[Response.json({deleted:true}),true]]){
    let onSubmit,seen;
    const submit={},status={dataset:{}},field={value:'b'.repeat(64)};
    const form={querySelector:()=>submit,reset(){},reportValidity:()=>true,addEventListener:(name,run)=>{if(name==='submit')onSubmit=run}};
    const elements={'delete-account':form,status,'account-code':field};
    runInNewContext(code,{document:{body:{dataset:{api:url}},documentElement:{lang:'en'},getElementById:id=>elements[id]},
      window:{addEventListener(){}},setTimeout,clearTimeout,AbortController,fetch:async(target,init)=>{seen={target,init};return reply}});
    const expected=field.value;
    await onSubmit({preventDefault(){}});
    assert.equal(seen.target,url);
    assert.equal(seen.init.method,'POST');
    assert.equal(seen.init.credentials,'omit');
    assert.equal(seen.init.redirect,'error');
    assert.deepEqual(JSON.parse(seen.init.body),{action:'delete',token:expected});
    assert.equal(field.value,'');
    assert.equal(!!form.hidden,success);
    assert.equal(status.dataset.error,String(!success));
    assert.equal(status.textContent.includes('Account and owned route deleted.'),success);
  }
});
