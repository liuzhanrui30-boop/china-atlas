import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('one web and service cutover includes rehearsal, launch gates and both rollback cases',()=>{
  const plan=readFileSync('docs/release-1.0.md','utf8');
  assert.deepEqual(plan.match(/^## .+$/gm),['## 一次切换网站和服务']);
  assert.match(plan,/保持线上 0\.9\.0[^]*1\.0 网页只连接 1\.0 服务[^]*Apple App Store[^]*Google Play/);
  assert.deepEqual([...plan.matchAll(/^### \d　(.+)$/gm)].map(m=>m[1]),
    ['预发布','演练与留底','服务和数据库','网站与服务同时开放','上线核验','回退']);
  for(const term of ['ATLAS_MONTHLY_USD','留空','仅按次数限制','禁止这样上线','费率','设为 0','删除重放',
    '0007','0017','新空库','原测试密钥','dist/pages-0.9.0/','_expo/','dist/legacy-pages/production',
    'noindex','index,follow','robots.txt','canonical','298,175','292,329','420,000','home-speed-browser.mjs','--report-only','CLS 不超过 0.05','smooth-browser.mjs','safari-browser.mjs','--webkit',
    '375、390、430','16 像素','添加到主屏幕','断网重开'])assert.ok(plan.includes(term),term);
  const rollback=plan.split('### 6　回退')[1];
  assert.match(rollback,/尚无正式写入[^]*恢复旧服务及原库[^]*7ab87fc/);
  assert.match(rollback,/已有正式写入[^]*先停写[^]*同一新库[^]*不能用旧快照覆盖新数据[^]*删除重放/);
});
