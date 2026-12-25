import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {resolve} from 'node:path';
import {test} from 'node:test';
import {buildHelp} from '../deploy/store-pages.mjs';

test('terms and support work in both languages without JavaScript', t => {
  mkdirSync('dist',{recursive:true});
  const output=mkdtempSync(resolve('dist','terms-test-'));
  t.after(()=>rmSync(output,{recursive:true,force:true}));
  // Use synthetic owner settings in this test process only.
  const owner={ATLAS_OPERATOR_NAME:'A & B',ATLAS_GOVERNING_LAW:'<Law> "Test"'};
  for(const [key,value] of Object.entries(owner)){
    const previous=process.env[key];
    t.after(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous});
    process.env[key]=value;
  }
  buildHelp(output);
  for(const zh of [false,true]){
    const lang=zh?'zh/':'',root=zh?'../../':'../';
    const page=name=>readFileSync(resolve(output,name,lang,'index.html'),'utf8');
    const html=page('terms');
    assert.match(html,/noindex,follow/);
    assert.doesNotMatch(html,/<script|<Law>/i);
    for(const phrase of zh
      ? ['使用条款','旅行社或政府部门','AI 回答和翻译可能有误','账号','会员与退款','商店','使用规则','责任范围','适用法律','联系支持']
      : ['Terms of use','travel agency or a government authority','AI answers and translations can be wrong','Accounts',
        'Membership and refunds','store where you paid','Acceptable use','Responsibility and liability','Governing law','Contact support'])
      assert.ok(html.includes(phrase),phrase);
    assert.ok(html.includes('A &amp; B') && html.includes('&lt;Law&gt; &quot;Test&quot;'));
    for(const phrase of zh
      ? ['旅行通行证到期自动结束','取消前会自动续订','不会取消订阅','原来的商店账号','恢复购买','剩余天数','生效日期不变']
      : ['A trip pass ends on its own','renews until you cancel','does not cancel a subscription',
        'same store account','Restore purchases','remaining days','original start date'])
      assert.ok(html.includes(phrase),phrase);
    assert.ok(html.includes('href="'+root+'support/'+lang+'#request"'));
    assert.ok(html.includes('href="'+root+'delete-account/'+lang+'"'));
    assert.ok(html.includes('href="'+(zh?'../':'zh/')+'"'));
    assert.ok(page('support').includes('href="'+root+'terms/'+lang+'"'));
    assert.ok(page('support').includes('id="request"'));
  }
});

test('the offline release check requires both the operator and the governing law',()=>{
  for(const name of ['  ','Test operator'])for(const law of ['  ','Test jurisdiction']){
    const check=spawnSync(process.execPath,['deploy/release-check.mjs','--no-env-file'],{
      encoding:'utf8',env:{ATLAS_OPERATOR_NAME:name,ATLAS_GOVERNING_LAW:law},
    });
    assert.ifError(check.error);
    if(!name.trim()||!law.trim())assert.equal(check.status,1);
    assert.equal(check.stderr.includes('ATLAS_OPERATOR_NAME'),!name.trim(),check.stderr);
    assert.equal(check.stderr.includes('ATLAS_GOVERNING_LAW'),!law.trim(),check.stderr);
  }
});
