// Run against a freshly exported production iOS JS bundle with external source
// maps. Inspect only emitted code. sourcesContent also contains discarded arms.
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {test} from 'node:test';

test('production iOS bundle contains no foreign platform copy, store notice, SDK terms or links',t=>{
  const root=join(process.argv[2]??'dist/a3-ios-scan','_expo/static/js/ios');
  const scripts=readdirSync(root).filter(f=>f.endsWith('.js'));
  assert.ok(scripts.length>0);
  const checked=new Set();
  let app='';
  for(const file of scripts){
    const js=readFileSync(join(root,file),'utf8').split('\n');
    const {sections}=JSON.parse(readFileSync(join(root,file+'.map'),'utf8'));
    assert.ok(sections.length);
    for(const [i,section] of sections.entries()){
      // Check dependencies too. A deferred web import can still resolve in Metro on native.
      for(const source of section.map.sources)
        assert.doesNotMatch(source.replaceAll('\\','/'),/(?:^|\/)react-native-web\/|\.web\.[^/]+$/);
      const path=section.map.sources[0]?.replaceAll('\\','/');
      if(!path||path.includes('node_modules/')||!/(?:^|\/)(?:src\/|modules\/|App\.tsx$|index\.ts$)/.test(path))continue;
      checked.add(path);
      assert.doesNotMatch(path,/\.android\.|playReviewNotice|atlas-play-review/);
      const code=js.slice(section.offset.line,sections[i+1]?.offset.line).join('\n')
        .replace(/\\u([\da-f]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
      assert.doesNotMatch(code,/Google\s*Play|Play Store|play\.google\.|developer\.android\.|com\.google\.android|安卓|谷歌商店/i,path);
      // Two internal platform enums and the partner ID keys are not UI strings.
      // Do not ignore longer strings, even inside these modules.
      const display=/\/(?:diagnosticFields|partnerLinks)\.ts$/.test(path)?
        code.replace(/(['"])android\1/g,''):code;
      assert.doesNotMatch(display,/\bandroid\b/i,path);
      app+=code;
    }
  }
  for(const relative of ['App.tsx','src/TravelKit.tsx','src/Cloud.tsx','src/AssistantAccess.tsx','src/Membership.tsx',
    'src/initialApp.tsx','src/useDiscovery.ts','src/membershipClient.ts','src/discoverGeography.ts',
    'src/SightWarnings.tsx','src/useChineseSearch.ts','src/searchWords.ts',
    'src/Licences.tsx','src/softwareNotices.json','src/zh.json','src/passDates.ts','src/terms.ts',
    'src/storage.ios.ts','src/tripReview.ios.ts','src/AppFrame.ios.tsx','src/identityBridge.ts',
    'modules/atlas-store-kit/index.ios.ts','src/billing.ts','modules/atlas-apple-sign-in/index.ts']){
    assert.ok([...checked].some(f=>f.endsWith('/'+relative)),relative);
  }
  assert.doesNotMatch(app,/ATLAS_APPLE_STORE_PRIVATE_KEY|api\.storekit|ATLAS_APPLE_PRIVATE_KEY|ATLAS_IDENTITY_SECRET|appleid\.apple\.com\/auth\/(token|revoke)/);
  for(const text of ['AtlasStoreKit','Restore purchases','恢复购买','AtlasAppleSignIn','credentialState','authorizationCode','AtlasStoreReview','AtlasBackup','iCloud','钥匙串','Waiting for pass confirmation.','通行证已到期。'])
    assert.ok(app.includes(text),text);
  t.diagnostic(checked.size+' emitted application modules checked across '+scripts.length+' script(s)');
});

test('shipping Hermes bytecode includes the iOS implementations and excludes store copy in both string encodings',t=>{
  const root=join(process.argv[3]??'dist/a3-ios','_expo/static/js/ios');
  const files=readdirSync(root).filter(f=>f.endsWith('.hbc'));
  assert.ok(files.length);
  const bundle=Buffer.concat(files.map(f=>readFileSync(join(root,f))));
  const has=literal=>bundle.includes(literal)||bundle.includes(Buffer.from(literal,'utf16le'));
  for(const literal of ['AtlasStoreKit','Restore purchases','恢复购买','AtlasAppleSignIn','AtlasBackup','AtlasStoreReview','通行证已到期。','Waiting for pass confirmation.','iCloud'])
    assert.ok(has(literal),literal);
  for(const literal of ['Google Play','Play Store','安卓','Android uses','Android may','Android app',
    'play.google.com','developer.android.com','atlas-play-review','com.google.android.play'])
    assert.ok(!has(literal),literal);
  t.diagnostic(bundle.length+' Hermes bytes');
});
