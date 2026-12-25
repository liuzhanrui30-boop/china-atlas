import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {playReleaseProblems} from '../tools/play-release.mjs';
import app from '../app.json' with {type:'json'};
const {expo}=app;

const published = {ATLAS_OPERATOR_NAME:'Test operator',ATLAS_OPERATOR_ADDRESS:'Test street',
  EXPO_PUBLIC_SUPPORT_EMAIL:'support@example.org'};

test('Play release requires all three published contacts and rejects licence-test builds',()=>{
  assert.deepEqual(playReleaseProblems(published,expo),[]);
  for(const key of Object.keys(published))for(const value of [undefined,'','   ']){
    const issues=playReleaseProblems({...published,[key]:value},expo);
    assert.equal(issues.length,1);
    assert.ok(issues[0].includes(key));
  }
  for(const value of ['invalid','support@example.org?body=','a@example.org\nBcc:b@example.org'])
    assert.equal(playReleaseProblems({...published,EXPO_PUBLIC_SUPPORT_EMAIL:value},expo).length,1);
  assert.equal(playReleaseProblems({...published,ATLAS_PLAY_ALLOW_TEST_PURCHASES:'1'},expo).length,1);
  assert.equal(playReleaseProblems(published,{...expo,android:{package:'wrong'}}).length,1);
  assert.equal(expo.version,'1.0.0');
  assert.equal(expo.version,JSON.parse(readFileSync('package.json','utf8')).version);
});

test('the release command blocks empty owner settings without loading any files of environment variables',()=>{
  const env={...process.env};
  for(const key of Object.keys(published))delete env[key];
  const check=spawnSync(process.execPath,['deploy/release-check.mjs','--no-env-file'],{env,encoding:'utf8'});
  assert.equal(check.status,1,check.stderr);
  for(const key of Object.keys(published))assert.ok(check.stderr.includes(key),key);
});

test('the Play target follows targetSdk, independent of compileSdk and native overrides',()=>{
  const check=(catalogue,properties='',app='targetSdkVersion rootProject.ext.targetSdkVersion')=>{
    const files={exists:()=>true,read:path=>path.endsWith('.toml')?catalogue:
      path.endsWith('.properties')?properties:path.includes('android/app/')?app:readFileSync(path,'utf8')};
    return playReleaseProblems(published,expo,files);
  };
  for(const version of ['36','37'])assert.deepEqual(check('targetSdk = "'+version+'"'),[]);
  for(const target of ['','targetSdk = "35"','targetSdk = "36x"','# targetSdk = "36"'])
    assert.match(check('compileSdk = "37"\n'+target)[0],/API 36/);
  assert.match(check('targetSdk = "36"','android.targetSdkVersion=35')[0],/API 36/);
  assert.match(check('targetSdk = "36"','','targetSdk = 35')[0],/API 36/);
  assert.deepEqual(check('targetSdk = "36"','android.targetSdkVersion=37','targetSdk 37'),[]);
});

test('licence notices match the direct app libraries installed for this release',async()=>{
  const {notices}=await import('../tools/licences.mjs');
  const bundled=JSON.parse(readFileSync('src/softwareNotices.json','utf8'));
  assert.deepEqual(bundled,notices());
  const names=bundled.flatMap(entry=>entry.packages);
  for(const name of ['expo','react','react-native','lucide-react-native','react-native-svg','zod'])
    assert.ok(names.includes(name));
  assert.ok(bundled.every(entry=>entry.text.includes('Copyright')));
});
