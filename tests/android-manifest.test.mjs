import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,realpathSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';

const read=file=>readFileSync(file,'utf8');
const {expo}=JSON.parse(read('app.json'));
const android=expo.android, eas=JSON.parse(read('eas.json'));
const source='android/app/src/main/';
const generated=existsSync(source+'AndroidManifest.xml');
const grants=xml=>[...xml.replace(/<!--[\s\S]*?-->/g,'').matchAll(/<uses-permission(?:-sdk-\d+)?\s+[^>]+>/g)].map(([tag])=>({
  name:tag.match(/android:name="([^"]+)"/)?.[1],removed:tag.includes('tools:node="remove"')
}));
function manifests(){
  // Include Expo's transitive native modules, even with pnpm's isolated layout.
  const visited=new Set(), result=new Set();
  function visit(file){
    const real=realpathSync(file);
    if(visited.has(real))return;
    visited.add(real);
    const pkg=JSON.parse(read(file)), load=createRequire(real);
    for(const name of Object.keys(pkg.dependencies??{})){
      if(!/^(?:expo(?:-|$)|react-native(?:-|$)|@expo\/)/.test(name))continue;
      let child;
      try{child=load.resolve(name+'/package.json')}catch{continue}
      const manifest=join(child,'../android/src/main/AndroidManifest.xml');
      if(existsSync(manifest))result.add(realpathSync(manifest));
      visit(child);
    }
  }
  visit('package.json');
  result.add(realpathSync('node_modules/react-native/ReactAndroid/src/main/AndroidManifest.xml'));
  return [...result];
}

test('Android release permission projection allows only INTERNET across app and installed native sources',t=>{
  const files=manifests();
  for(const name of ['expo-file-system','expo-image-picker','expo-video','expo-sqlite','react-native-svg'])
    assert.ok(files.some(file=>file.includes(name)),name);
  const libs=files.flatMap(file=>grants(read(file))).filter(g=>!g.removed).map(g=>g.name);
  const remove=new Set(android.blockedPermissions);
  for(const permission of ['VIBRATE','SYSTEM_ALERT_WINDOW','RECORD_AUDIO','CAMERA','READ_EXTERNAL_STORAGE','WRITE_EXTERNAL_STORAGE',
    'READ_MEDIA_AUDIO','READ_MEDIA_IMAGES','READ_MEDIA_VIDEO','READ_MEDIA_VISUAL_USER_SELECTED','ACCESS_COARSE_LOCATION','ACCESS_FINE_LOCATION','ACCESS_BACKGROUND_LOCATION'])
    assert.ok(remove.has('android.permission.'+permission));
  assert.ok(remove.has('com.google.android.gms.permission.AD_ID'));
  const app=generated?grants(read(source+'AndroidManifest.xml')):[
    {name:'android.permission.INTERNET'},...(android.permissions??[]).map(name=>({name})),...[...remove].map(name=>({name,removed:true}))];
  const removed=app.filter(g=>g.removed).map(g=>g.name);
  assert.deepEqual(new Set(removed),remove);
  const effective=new Set([...app.filter(g=>!g.removed).map(g=>g.name),...libs.filter(name=>!removed.includes(name))]);
  assert.deepEqual([...effective],['android.permission.INTERNET']);
  t.diagnostic((generated?'Generated manifest':'Config')+' + '+files.length+' installed library manifests (computed, not a Gradle merge): '+[...effective]);
  assert.match(read('src/photoPreview.native.ts'),/legacy:false,allowsEditing:false,allowsMultipleSelection:false/);
  assert.doesNotMatch(read('src/photoPreview.native.ts'),/request(?:Camera|MediaLibrary)Permissions/);
  assert.match(read('node_modules/expo-image-picker/android/src/main/java/expo/modules/imagepicker/contracts/ImageLibraryContract.kt'),/PickVisualMedia\(\).createIntent/);
});

test('Android package, SDK catalogue, launch resources, EAS artifacts and track settings',()=>{
  assert.equal(android.package,'app.chinaatlas.travel');
  assert.equal(android.allowBackup,false);
  assert.equal(android.predictiveBackGestureEnabled,true);
  assert.equal(android.softwareKeyboardLayoutMode,'resize');
  assert.equal(eas.cli.appVersionSource,'remote');
  assert.equal(eas.build.production.autoIncrement,true);
  assert.equal(eas.build.production.android.buildType,'app-bundle');
  assert.equal(eas.build.preview.android.buildType,'apk');
  assert.equal(eas.build.development.android.gradleCommand,':app:assembleDebug');
  for(const [profile,track] of [['closed','alpha'],['internal','internal']]){
    const setting=eas.submit[profile].android;
    assert.equal(setting.track,track);
    assert.match(setting.serviceAccountKeyPath,/^\.\.\//);
    assert.equal(setting.releaseStatus,'draft');
  }
  const versions=read('node_modules/react-native/gradle/libs.versions.toml');
  for(const [name,value] of Object.entries({minSdk:24,targetSdk:36,compileSdk:37}))
    assert.ok(versions.includes(name+' = "'+value+'"'));
  const plugin=read('deploy/with-android.cjs');
  assert.match(plugin,/smallestScreenWidthDp >= 600/);
  assert.match(plugin,/SCREEN_ORIENTATION_UNSPECIFIED/);
  assert.match(plugin,/windowLightNavigationBar/);
  assert.match(plugin,/windowSplashScreenAnimatedIcon/);
  if(generated){
    assert.match(read('android/settings.gradle'),/useExpoVersionCatalog\(\)/);
    assert.match(read('android/app/build.gradle'),/targetSdkVersion rootProject.ext.targetSdkVersion/);
    assert.match(read('android/gradle.properties'),/^edgeToEdgeEnabled=true/m);
    const xml=read(source+'AndroidManifest.xml');
    for(const text of ['allowBackup="false"','enableOnBackInvokedCallback="true"','windowSoftInputMode="adjustResize"',
      'screenOrientation="portrait"','theme="@style/AtlasLaunch"','scheme="google.navigation"'])assert.ok(xml.includes(text),text);
    const icon=read(source+'res/mipmap-anydpi-v26/ic_launcher.xml');
    for(const layer of ['background','foreground','monochrome'])assert.ok(icon.includes('<'+layer+' '));
    assert.match(read(source+'res/values-night/atlas_colors.xml'),/atlas_light_bars">false/);
    assert.match(read(source+'java/app/chinaatlas/travel/MainActivity.kt'),/smallestScreenWidthDp >= 600/);
  }
});

test('Play artwork has the expected pixel dimensions and masks',()=>{
  for(const [file,w,h,alpha] of [['feature',1024,500,false],['icon',512,512,true],['foreground',1024,1024,true],['monochrome',1024,1024,true],['background',1024,1024,false]]){
    const b=readFileSync('assets/play/'+file+'.png');
    assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20),b[25]],[w,h,alpha?6:2],file);
  }
  for(const file of Object.values(android.adaptiveIcon))assert.ok(existsSync(file));
});
