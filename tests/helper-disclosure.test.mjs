import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';

test('consent, both privacy pages and the Play checklist name the preferences shared with the helper',()=>{
  for(const path of ['src/HelperConsent.tsx','src/TravelKit.tsx','deploy/store-pages.mjs','docs/google-play.md']){
    const source=readFileSync(new URL('../'+path,import.meta.url),'utf8');
    const line=source.split('\n').find(s=>s.includes(path.startsWith('docs/')?'AI 输入':path.startsWith('src/')?'+recipient+':'DeepSeek')&&s.includes('饮食'));
    assert.ok(line,path);
    assert.match(line,/行动|出行便利/);
    assert.match(line,/儿童.*老人|儿童.*老年/);
    if(!path.startsWith('docs/')){
      assert.match(line,/travel preferences, including food and mobility needs/i);
      assert.match(line,/children.*seniors/);
      assert.match(line,/hotel addresses.*notes/i);
    }
  }
});

test('the two disclosure surfaces are the only app text that names the outside service',()=>{
  const files=['App.tsx',...readdirSync('src',{recursive:true}).filter(f=>/\.(?:ts|tsx|json)$/.test(f)).map(f=>'src/'+f)];
  assert.deepEqual(files.filter(f=>/deepseek/i.test(readFileSync(f,'utf8'))).sort(),
    ['src/HelperConsent.tsx','src/TravelKit.tsx']);
});
