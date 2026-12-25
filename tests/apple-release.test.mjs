import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {buildHelp} from '../deploy/store-pages.mjs';
import app from '../app.json' with {type:'json'};
import eas from '../eas.json' with {type:'json'};
import {appleReleaseProblems} from '../tools/apple-release.mjs';

const web='https://atlas.example.org/travel';
const published={ATLAS_OPERATOR_NAME:'Sample Operator',ATLAS_OPERATOR_ADDRESS:'Sample address',
  EXPO_PUBLIC_SUPPORT_EMAIL:'help@atlas-sample.org'};
const check=(env=published,expo=app.expo,options)=>appleReleaseProblems(env,expo,web,options);

test('both localized support pages publish the operator and a usable email link next to privacy',()=>{
  const destination='dist/a4-support-fixture';
  const env=process.env;
  try {
    process.env={...published};
    buildHelp(destination);
  } finally { process.env=env; }
  for (const lang of ['','zh/']) {
    const html=readFileSync(destination+'/support/'+lang+'index.html','utf8');
    assert.ok(html.includes(published.ATLAS_OPERATOR_NAME));
    assert.ok(html.includes('href="mailto:'+published.EXPO_PUBLIC_SUPPORT_EMAIL+'"'));
    assert.ok(html.includes('href="'+(lang?'../../':'../')+'privacy/'+lang+'"'));
    const privacy=readFileSync(destination+'/privacy/'+lang+'index.html','utf8');
    assert.ok(privacy.includes(lang?'会员购买':'Membership purchases'));
    const deletion=readFileSync(destination+'/delete-account/'+lang+'index.html','utf8');
    for(const page of [privacy,deletion])
      assert.match(page,lang?/Apple 和 Google Play[^。]*不关联账号[^。]*结算状态[^。]*剩余天数/:
        /Apple and Google Play[^.]*settlement status[^.]*without an account link[^.]*restore remaining days/);
    assert.match(deletion,/href="https:\/\/apps\.apple\.com\/account\/subscriptions"/);
    assert.match(deletion,lang?/不会取消订阅.*有效订阅.*恢复/:/won’t cancel your subscription.*restore an active subscription/);
  }
});

test('Apple release checks work with public inputs alone and do not inspect Play settings',()=>{
  const ios={ios:app.expo.ios};
  assert.deepEqual(check(published,ios),[]);
  assert.deepEqual(check({...published,ATLAS_PLAY_ALLOW_TEST_PURCHASES:'1'},ios),[]);
  for (const key of Object.keys(published)) {
    const errors=check({...published,[key]:' '});
    assert.equal(errors.length,1);
    assert.ok(errors[0].includes(key));
  }
  for (const email of ['a@b','a@host.invalid','test@example.org','a@b.com?subject=demo'])
    assert.match(check({...published,EXPO_PUBLIC_SUPPORT_EMAIL:email})[0],/SUPPORT_EMAIL/);
  for (const key of ['ATLAS_APPLE_CLIENT_ID','ATLAS_APPLE_BUNDLE_ID'])
    assert.match(check({...published,[key]:'wrong'})[0],new RegExp(key));
});

test('Apple release blocks a different device family, login, privacy, export or signing configuration',()=>{
  for (const mutate of [
    i=>i.supportsTablet=true,i=>i.bundleIdentifier='wrong',i=>i.usesAppleSignIn=false,i=>i.entitlements={},
    i=>i.infoPlist.ITSAppUsesNonExemptEncryption=true,i=>i.infoPlist.NSLocationWhenInUseUsageDescription='location',
    i=>i.privacyManifests.NSPrivacyTracking=true,i=>i.privacyManifests.NSPrivacyTrackingDomains=['example.org'],
    i=>i.privacyManifests.NSPrivacyCollectedDataTypes[0].NSPrivacyCollectedDataTypeTracking=true,
    i=>i.privacyManifests.NSPrivacyCollectedDataTypes=[],
  ]) {
    const expo=structuredClone(app.expo);
    mutate(expo.ios);
    assert.ok(check(published,expo).length,String(mutate));
  }
  for (const mutate of [p=>p.build.production.ios.simulator=true,p=>p.build.production.distribution='internal',
    p=>p.build['ios-simulator'].ios.simulator=false,p=>delete p.submit.production]) {
    const profiles=structuredClone(eas);
    mutate(profiles);
    assert.match(check(published,app.expo,{profiles})[0],/EAS/);
  }
  const env={...published,ATLAS_APPLE_TEAM_ID:'A123456789'};
  for (const id of ['',env.ATLAS_APPLE_TEAM_ID,'B123456789','invalid']) {
    const errors=check(env,app.expo,{association:{appleTeamId:id}});
    assert.equal(errors.length,!id || id===env.ATLAS_APPLE_TEAM_ID ? 0 : 1,id);
  }
});

test('--apple retains shared URL and preview checks and reports missing contacts without Play checks',()=>{
  const result=spawnSync(process.execPath,['deploy/release-check.mjs','--apple','--no-env-file'],{
    env:{EXPO_PUBLIC_PREVIEW:'1',EXPO_PUBLIC_SUPPORT_URL:'http://localhost',
      ATLAS_PLAY_ALLOW_TEST_PURCHASES:'1'},encoding:'utf8',
  });
  assert.equal(result.status,1,result.stderr);
  for (const name of [...Object.keys(published),'EXPO_PUBLIC_SUPPORT_URL','Disable preview','ATLAS_GOVERNING_LAW'])
    assert.ok(result.stderr.includes(name),result.stderr);
  assert.match(result.stdout,/iOS candidate/);
  assert.doesNotMatch(result.stderr+result.stdout,/Google Play|ATLAS_PLAY|Android/);
});
