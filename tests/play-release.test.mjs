import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import {helperBuild} from '../src/helperTab.js';
import {appLinks} from '../deploy/app-links.cjs';
import {playReleaseProblems} from '../tools/play-release.mjs';
import app from '../app.json' with {type:'json'};
const {expo}=app;

const published = {ATLAS_OPERATOR_NAME:'Test operator',ATLAS_OPERATOR_ADDRESS:'Test street',
  EXPO_PUBLIC_SUPPORT_EMAIL:'support@example.org'};

test('Expo keeps published contacts, both platform links and the optional Pages base together',()=>{
  const web='https://example.org/travel';
  const settings={androidSha256:Array(32).fill('ab').join(':'),appleTeamId:'A123456789'};
  const source=readFileSync('app.config.js','utf8');
  for(const base of ['','/travel'])for(const ids of [{},settings]){
    const env={...published,EXPO_PUBLIC_PAGES_BASE:base};
    const module={};
    const bindings={'./src/hosting':{config:{web}},'./src/helperTab':{helperBuild},
      './deploy/app-links.cjs':{appLinks:url=>appLinks(url,ids)}};
    compileFunction(source,['module','require','process'])(module,name=>bindings[name],{env});
    const built=module.exports({config:structuredClone(expo)});
    assert.equal(env.EXPO_PUBLIC_OPERATOR_NAME,published.ATLAS_OPERATOR_NAME);
    assert.equal(env.EXPO_PUBLIC_OPERATOR_ADDRESS,published.ATLAS_OPERATOR_ADDRESS);
    const {platforms}=appLinks(web,ids);
    for(const platform of ['android','ios'])assert.deepEqual(built[platform],{...expo[platform],...platforms[platform]});
    assert.deepEqual(built.experiments,base?{...expo.experiments,baseUrl:base}:expo.experiments);
  }
});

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

test('Play release rejects a missing, unregistered, changed or unpinned Android review module',()=>{
  const root='modules/atlas-play-review/';
  const gradle=root+'android/build.gradle', registration=root+'expo-module.config.json';
  const original=readFileSync(gradle,'utf8');
  for(const [file,value] of [[gradle,undefined],[registration,undefined],[registration,'{}'],
    [gradle,original.replace('review:2.0.2','review:2.0.1')],[gradle,original.replace("strictly '2.0.2'","prefer '2.0.2'")]]){
    const errors=playReleaseProblems(published,expo,{
      exists:path=>path.startsWith(root)&&(path!==file||value!==undefined),
      read:path=>path===file?value:readFileSync(path,'utf8')
    });
    assert.equal(errors.length,1,file);
    assert.ok(errors[0].includes(file));
  }
});

test('the Android licence and Data safety entries cover the same Play Review dependency',async()=>{
  const {playReviewNotice}=await import('../tools/licences.mjs');
  const notice=JSON.parse(readFileSync('src/playReviewNotice.json','utf8'));
  assert.deepEqual(notice,playReviewNotice());
  assert.equal(notice.module,'atlas-play-review');
  assert.equal(notice.artifact,'com.google.android.play:review:2.0.2');
  const table=readFileSync('docs/google-play.md','utf8').split('## Data safety')[1].split('### 其他应用内容')[0];
  const row=table.split('\n').find(line=>line.startsWith('| ')&&line.includes('modules/'+notice.module));
  assert.ok(row?.includes(notice.artifact));
  assert.match(row,/Google Play 自行处理，应用不接收结果/);
});
