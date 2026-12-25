import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {buildHelp} from '../deploy/store-pages.mjs';

test('travellers see booking and availability limits without a public preview label',t=>{
  const folder=mkdtempSync(join(tmpdir(),'atlas-help-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  buildHelp(folder);
  const obsolete=/public preview|in this preview|send beta feedback|公开体验版|公开预览|当前体验版|提交体验反馈|预览版/i;
  for(const file of ['App.tsx','src/PreviewForms.tsx','src/zh.json','deploy/guide-pages.mjs','deploy/startup.html'])
    assert.doesNotMatch(readFileSync(file,'utf8'),obsolete,file);
  for(const lang of ['','zh']){
    const read=name=>readFileSync(join(folder,name,lang,'index.html'),'utf8');
    for(const name of ['support','privacy','delete-account'])assert.doesNotMatch(read(name),obsolete);
    assert.match(read('support'),lang?/订房和购票需前往服务商网站/:/Book rooms and tickets on the provider’s site/);
    assert.match(read('support'),lang?/所在地区和服务状态/:/region and service availability/);
    assert.ok(read('support').includes('<span id="helper-allowance">'+(lang?'若达到当日上限，请在 UTC 零点后重试。':
      'If you reach a daily limit, try again after midnight UTC.')+'</span>'));
    assert.match(read('privacy'),lang?/网页不提供购买。iPhone 上的通行证和订阅由 App Store 处理/:/Purchases are unavailable on the web\. On iPhone, the App Store handles trip passes and subscriptions/);
    assert.match(read('privacy'),lang?/可选填回复邮箱/:/optional reply email/);
  }
});
