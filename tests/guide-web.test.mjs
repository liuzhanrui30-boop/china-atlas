import assert from 'node:assert/strict';
import {test} from 'node:test';
import {publicGuides} from '../deploy/guide-data.mjs';
import {guideIndex} from '../deploy/guide-directory.mjs';
import {guideHtml} from '../deploy/guide-pages.mjs';
import settings from '../deploy/play-links.json' with {type:'json'};
import {hostingFor} from '../src/hosting.js';

test('without a listing every guide opens its web destination in both languages, even with scripts off',()=>{
  const {web}=hostingFor('production'),base=new URL(web).pathname;
  const entries=publicGuides();
  assert.equal(settings.store,'');
  for(const guide of [guideIndex(entries),...entries])for(const lang of ['en','zh']){
    const html=guideHtml(guide,lang,web,web+'/cover.jpg',base+'/card.jpg',settings.store);
    const plain=html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g,'');
    const action=plain.match(/<a id="action" class="primary" href="([^"]+)">([^<]+)<\/a>/);
    assert.ok(action,guide.path);
    const destination=guide[lang].app;
    assert.equal(new URL(action[1],web).href,web+'/'+(destination?destination+'/':''));
    assert.equal(action[2],lang==='zh'?'打开 China Atlas':'Open China Atlas');
    assert.doesNotMatch(plain,/data-play|play\.google|apps\.apple|Google Play|App Store|coming soon|app (?:is )?coming|download the app|即将推出|即将上线|敬请期待|下载应用/i);
  }
});
