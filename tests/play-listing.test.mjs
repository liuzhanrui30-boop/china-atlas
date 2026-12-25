import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {entrySources} from '../src/entryCheck.ts';
import {dailyQuestionLimit} from '../server/ai-core.mjs';

test('both listing drafts fit Play limits and cite the same official pages as the entry tool',()=>{
  const doc=readFileSync('docs/google-play.md','utf8');
  const fields=doc.split(/\*\*[^*]+\*\*\n\n/g).slice(1).map(part=>part.split('\n## ')[0].trim());
  assert.equal(fields.length,6);
  const cap=dailyQuestionLimit({ATLAS_DAILY_QUESTION_LIMIT:process.env.ATLAS_DAILY_QUESTION_LIMIT});
  assert.ok(cap>0&&doc.includes('ATLAS_DAILY_QUESTION_LIMIT')&&doc.includes('同步修改下方中英文完整说明'));
  for(const offset of [0,3]){
    for(const [i,limit] of [30,80,4000].entries()){
      const length=[...fields[offset+i]].length;
      assert.ok(length>0&&length<=limit,'Field '+(offset+i)+' has '+length+' characters');
    }
    const full=fields[offset+2];
    const allowance=offset?'每天最多可向小助手提问 '+cap+' 次':'up to '+cap+' Helper '+(cap===1?'question':'questions')+' a day';
    assert.ok(full.includes(allowance),'Check the listing against ATLAS_DAILY_QUESTION_LIMIT');
    for(const link of [entrySources.exemption,entrySources.transit])assert.ok(full.includes(link));
    assert.ok(full.includes(offset?'China Atlas 不是政府应用':'China Atlas is not a government app'));
    for(const feature of offset?['停留时长','出租车司机','常用语','火车站','过敏原']:['start time','taxi driver','phrases','railway station','allergy'])
      assert.ok(full.includes(feature),feature);
  }
});

test('1.0 Play guidance links the operator checks and keeps all production access answers empty',()=>{
  const doc=readFileSync('docs/google-play.md','utf8');
  const checklist=doc.slice(doc.indexOf('## 发布前核对表'),doc.indexOf('## 负责人填写的公开设置'));
  for(const id of ['9900533','13327111','10787469','13985936','14094294','14151465'])
    assert.ok(checklist.includes('https://support.google.com/googleplay/android-developer/answer/'+id));
  for(const page of ['billing/release-notes','billing/deprecation-faq','requirements/target-sdk'])
    assert.ok(checklist.includes('https://developer.android.com/google/play/'+page));
  const answers=doc.slice(doc.indexOf('| 申请问题'),doc.indexOf('- [ ] 封闭测试发现'))
    .trim().split('\n').slice(2);
  assert.equal(answers.length,8);
  for(const row of answers)assert.match(row,/^\| [^|]+ \|\s*\|$/);
  for(const line of ['without signing in','one-time trip pass','renew until you cancel in Google Play',
    '无需登录','一次性旅行通行证','自动续订，直至你在 Google Play 取消'])assert.ok(doc.includes(line),line);
});
