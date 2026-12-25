import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import listing from '../docs/app-store.json' with {type:'json'};
import app from '../app.json' with {type:'json'};
import {listingProblems} from '../tools/apple-release.mjs';
import {load} from './ios-host.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

test('the App Store descriptions, release guide and iPhone settings use the localized terms pages',()=>{
  const guide=readFileSync('docs/app-store.md','utf8');
  const {termsURL,infoLink}=load('endpoints.ts',{'react-native':{Platform:{OS:'ios'}},'./hosting':{config}});
  for(const lang of ['en','zh']){
    const page=config.web+'/terms/'+(lang==='zh'?'zh/':'');
    assert.equal(infoLink(termsURL,lang),page);
    assert.ok(listing[lang].description.includes(page));
    assert.ok(guide.includes(']('+page+')'));
  }
  assert.match(readFileSync('App.tsx','utf8'),/title=\{language==='zh'\?'使用条款':'Terms of use'\}[^\n]+openUrl\(infoLink\(termsURL,language\)\)/);
});

test('English and Simplified Chinese fields fit the App Store limits',()=>{
  assert.deepEqual(listingProblems(),[]);
  for (const lang of ['en','zh']) {
    const item=listing[lang];
    for (const [field,min,max] of [['name',2,30],['subtitle',1,30],['promotionalText',1,170],['description',1,4000]]) {
      const count=[...item[field]].length;
      assert.ok(count>=min && count<=max,lang+' '+field+' '+count);
      for (const length of [min-1,max+1]) {
        const bad=structuredClone(listing);
        bad[lang][field]='字'.repeat(length);
        assert.match(listingProblems(bad)[0],new RegExp(lang+' '+field));
      }
    }
    assert.ok(Buffer.byteLength(item.keywords,'utf8')<=100);
    for (const word of item.keywords.split(',')) assert.ok([...word.trim()].length>2,word);
    assert.doesNotMatch(JSON.stringify(item),/Android|安卓|Google Play/i);
    if (lang==='zh') for (const field of Object.values(item)) assert.match(field,/\p{Script=Han}/u);
  }
});

test('keyword checks count UTF-8 bytes including commas and every term independently',()=>{
  const check=keywords=>listingProblems({...listing,zh:{...listing.zh,keywords}});
  assert.deepEqual(check('旅'.repeat(31)+',北京'),['zh keywords must use at most 100 UTF-8 bytes and more than two characters per comma-separated term.']);
  assert.deepEqual(check('旅'.repeat(30)+',北京市'),[]);
  for (const words of ['旅'.repeat(30)+',北京市a','城,旅行家','旅行家,ab','旅行家,,北京市','旅行家，北京市'])
    assert.match(check(words)[0],/zh keywords/);
});

test('both review notes identify the private route boundary and the actual safety controls in two sentences',()=>{
  for (const lang of ['en','zh']) {
    const zh=lang==='zh';
    const {safetyNotes,reviewNotes}=listing[lang];
    assert.equal(safetyNotes.split(zh?'。':'.').filter(Boolean).length,2);
    for (const label of zh ? ['路线码','自由文本','旅行者照片','一次性邀请码','管理旅伴','离开团队','移除所有旅伴','旗帜','举报此回答','帮助与反馈'] :
      ['route code','free text','traveller photo uploads','single-use invitation','Manage companions','Leave team',
        'Remove all companions','flag','Report this answer','Help and feedback'])
      assert.ok(safetyNotes.includes(label),label);
    for (const label of zh ? ['使用 Apple 登录','发送邮箱验证码','我的会员','恢复购买','删除账号'] : ['Continue with Apple','Send email code','Your membership','Restore purchases','Delete account'])
      assert.ok(reviewNotes.includes(label),label);
  }
});

test('the owner’s privacy answers cover each iOS manifest row with its linkage and purposes',()=>{
  const guide=readFileSync('docs/app-store.md','utf8');
  const rows=guide.split('\n').filter(line=>line.startsWith('| ') && line.includes('（'));
  const manifest=app.expo.ios.privacyManifests;
  assert.equal(manifest.NSPrivacyTracking,false);
  assert.ok(guide.includes('不用于跟踪'));
  for (const entry of manifest.NSPrivacyCollectedDataTypes) {
    const type=entry.NSPrivacyCollectedDataType.slice('NSPrivacyCollectedDataType'.length);
    const matches=rows.filter(line=>line.split(/[（、）]/).includes(type));
    assert.equal(matches.length,1,type);
    const [,,purpose,linked]=matches[0].split('|').map(s=>s.trim());
    assert.equal(linked,entry.NSPrivacyCollectedDataTypeLinked?'是':'否',type);
    assert.equal(purpose,entry.NSPrivacyCollectedDataTypePurposes.map(p=>({
      NSPrivacyCollectedDataTypePurposeAppFunctionality:'应用功能',NSPrivacyCollectedDataTypePurposeAnalytics:'分析'
    })[p]).join('与'),type);
  }
});
