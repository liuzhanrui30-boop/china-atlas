import assert from 'node:assert/strict';
import {test} from 'node:test';
import {publicGuides} from '../deploy/guide-data.mjs';
import {guideIndex} from '../deploy/guide-directory.mjs';
import {guideHtml} from '../deploy/guide-pages.mjs';
import settings from '../deploy/play-links.json' with {type:'json'};
import {tokens} from '../src/themeTokens.ts';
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
    assert.ok(plain.includes('href="'+base.replace(/\/$/,'')+'/terms/'+(lang==='zh'?'zh/':'')+'"'),guide.path);
    assert.match(plain,/\.primary\{[^}]*background:var\(--accent-fill\);color:var\(--on-accent\)/);
    const destination=guide[lang].app;
    assert.equal(new URL(action[1],web).href,web+'/'+(destination?destination+'/':''));
    assert.equal(action[2],lang==='zh'?'打开 China Atlas':'Open China Atlas');
    assert.doesNotMatch(plain,/data-play|play\.google|apps\.apple|Google Play|App Store|coming soon|app (?:is )?coming|download the app|即将推出|即将上线|敬请期待|下载应用/i);
  }
});

test('guide actions have 4.5 to 1 contrast in both appearances',()=>{
  const luminance=hex=>{
    const [r,g,b]=hex.slice(1).match(/../g).map(pair=>parseInt(pair,16)/255)
      .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b;
  };
  for(const i of [0,1]){
    const ratio=(luminance(tokens.onAccent[i])+.05)/(luminance(tokens.accentFill[i])+.05);
    assert.ok(ratio>=4.5,String(ratio));
  }
});
