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
  assert.equal(android.allowBackup,true);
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
    for(const text of ['allowBackup="true"','enableOnBackInvokedCallback="true"','windowSoftInputMode="adjustResize"',
      'screenOrientation="portrait"','theme="@style/AtlasLaunch"','scheme="google.navigation"'])assert.ok(xml.includes(text),text);
    const icon=read(source+'res/mipmap-anydpi-v26/ic_launcher.xml');
    for(const layer of ['background','foreground','monochrome'])assert.ok(icon.includes('<'+layer+' '));
    assert.match(read(source+'res/values-night/atlas_colors.xml'),/atlas_light_bars">false/);
    assert.match(read(source+'java/app/chinaatlas/travel/MainActivity.kt'),/smallestScreenWidthDp >= 600/);
  }
});

test('the Activity handles only committed predictive Back on 33–35 and leaves 36 to React Native',()=>{
  const rn='node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/';
  const version=read(rn+'util/AndroidVersion.kt'),activity=read(rn+'ReactActivity.java');
  assert.match(version,/isAtLeastTargetSdk36[\s\S]*SDK_INT >= VERSION_CODE_BAKLAVA/);
  assert.match(activity,/if \(AndroidVersion\.isAtLeastTargetSdk36\(this\)\)\s*\{\s*getOnBackPressedDispatcher\(\).addCallback/);
  assert.match(read(rn+'views/modal/ReactModalHostView.kt'),/newDialog\.onBackPressedDispatcher\.addCallback/);
  const code=read(generated?source+'java/app/chinaatlas/travel/MainActivity.kt':'deploy/with-android.cjs');
  assert.match(activity,/public ReactActivityDelegate getReactActivityDelegate\(\)/);
  assert.match(read(rn+'ReactActivityDelegate.java'),/public boolean onBackPressed\(\)/);
  assert.match(code,/if \(Build\.VERSION\.SDK_INT >= 33 && Build\.VERSION\.SDK_INT < 36\) \{\s*onBackInvokedDispatcher\.registerOnBackInvokedCallback\(\s*android\.window\.OnBackInvokedDispatcher\.PRIORITY_DEFAULT\s*\) \{\s*if \(!getReactActivityDelegate\(\)\.onBackPressed\(\)\) invokeDefaultOnBackPressed\(\)\s*\}/);
  if(generated){
    assert.match(code,/import android\.os\.Build\b/);
    assert.equal(code.match(/registerOnBackInvokedCallback\(/g)?.length,1);
  }
  assert.doesNotMatch(code,/onBackStarted|onBackProgressed|onBackCancelled/);
});

test('unhandled Back on API 33–35 leaves the foreground without dispatching another Back',()=>{
  const rn='node_modules/react-native/ReactAndroid/src/main/java/com/facebook/react/';
  const handler=read('node_modules/react-native/Libraries/Utilities/BackHandler.android.js');
  assert.match(handler,/BackHandler\.exitApp\(\);/);
  assert.match(handler,/NativeDeviceEventManager\.invokeDefaultBackPressHandler\(\)/);
  assert.match(read(rn+'modules/core/DeviceEventManagerModule.kt'),/backBtnHandler\?\.invokeDefaultOnBackPressed\(\)/);
  assert.match(read(rn+'runtime/ReactHostImpl.kt'),/defaultHardwareBackBtnHandler\?\.invokeDefaultOnBackPressed\(\)/);
  const code=read(generated?source+'java/app/chinaatlas/travel/MainActivity.kt':'deploy/with-android.cjs');
  const start=generated?'override fun invokeDefaultOnBackPressed() {':'const leave = `';
  assert.match(code.split(start)[1]??'',/^\s*if \(Build\.VERSION\.SDK_INT >= 33 && Build\.VERSION\.SDK_INT < 36\) \{\s*if \(!moveTaskToBack\(false\)\) finish\(\)\s*return\s*\}/);
});

test('photo imports and PDF or calendar shares use per-item access and internal cache paths',()=>{
  const modules=name=>'node_modules/expo-'+name+'/android/src/main/';
  const picker=modules('image-picker')+'java/expo/modules/imagepicker/';
  assert.match(read(picker+'contracts/ImageLibraryContract.kt'),/return PickVisualMedia\(\)\.createIntent\(context, request\)/);
  assert.match(read(picker+'ImagePickerUtils.kt'),/contentResolver\.openInputStream\(sourceUri\)/);
  const send=read('src/sendFile.native.ts');
  assert.match(send,/new File\(Paths.cache,name\+'\.ics'\)/);
  assert.match(send,/printToFileAsync\(\{html:content\}\)/);
  assert.match(read(modules('print')+'java/expo/modules/print/FileUtils.kt'),/generateOutputPath\(context.cacheDir, "Print", "\.pdf"\)/);
  const sharing=modules('sharing'),service=read(sharing+'java/expo/modules/sharing/SharingModule.kt');
  assert.match(service,/FileProvider\.getUriForFile/);
  assert.match(service,/Intent\.ACTION_SEND/);
  assert.match(service,/Intent\.FLAG_GRANT_READ_URI_PERMISSION/);
  const provider=read(sharing+'AndroidManifest.xml').match(/<provider\b[^>]+>/)?.[0]??'';
  assert.match(provider,/SharingFileProvider/);
  assert.match(provider,/android:exported="false"/);
  assert.match(provider,/android:grantUriPermissions="true"/);
  assert.match(read(sharing+'res/xml/sharing_provider_paths.xml'),/<cache-path\b/);
});

test('all Android backup formats allow only the trip database and its SQLite sidecars',()=>{
  assert.deepEqual(expo.plugins.find(entry=>entry[0]==='expo-secure-store'),
    ['expo-secure-store',{configureAndroidBackup:false,faceIDPermission:false}]);
  const plugin=read('deploy/with-android.cjs');
  assert.doesNotMatch(plugin,/<exclude\b|domain="sharedpref"/);
  for(const name of ['fullBackupContent','dataExtractionRules','cloud-backup','device-transfer'])
    assert.ok(plugin.includes(name),name);
  if(!generated)return;
  const manifest=read(source+'AndroidManifest.xml');
  assert.ok(manifest.includes('android:fullBackupContent="@xml/atlas_backup"'));
  assert.ok(manifest.includes('android:dataExtractionRules="@xml/atlas_extraction"'));
  const legacy=read(source+'res/xml/atlas_backup.xml'),rules=read(source+'res/xml/atlas_extraction.xml');
  const onlyTrips=['','-wal','-shm','-journal'].map(suffix=>
    '<include domain="file" path="SQLite/china-atlas-trips.db'+suffix+'"/>').join('');
  const compact=xml=>xml.trim().replace(/>\s+</g,'><');
  assert.equal(compact(legacy),'<full-backup-content>'+onlyTrips+'</full-backup-content>');
  assert.equal(compact(rules),'<data-extraction-rules><cloud-backup>'+onlyTrips+'</cloud-backup>'+
    '<device-transfer>'+onlyTrips+'</device-transfer></data-extraction-rules>');
});

test('developer overlays are debug-only and system launch colors follow the app in both modes',()=>{
  assert.ok(android.blockedPermissions.includes('android.permission.SYSTEM_ALERT_WINDOW'));
  const plugin=read('deploy/with-android.cjs');
  assert.match(plugin,/withAndroidColorsNight/);
  assert.match(plugin,/tools:node="replace"/);
  if(!generated)return;
  for(const variant of ['debug','debugOptimized']){
    const xml=read('android/app/src/'+variant+'/AndroidManifest.xml');
    assert.match(xml,/android\.permission\.SYSTEM_ALERT_WINDOW" tools:node="replace"/);
  }
  for(const mode of ['values','values-night']){
    const colors=read(source+'res/'+mode+'/colors.xml');
    for(const name of ['activityBackground','splashscreen_background'])
      assert.ok(colors.includes('<color name="'+name+'">@color/atlas_canvas</color>'));
  }
  const theme=read(source+'res/values/atlas_theme.xml');
  for(const bar of ['statusBarColor','navigationBarColor'])
    assert.ok(theme.includes('android:'+bar+'">@android:color/transparent'));
});

test('launch and day/night themes resolve from API 24 with navigation and splash attributes gated by API',()=>{
  const plugin=read('deploy/with-android.cjs');
  assert.match(plugin,/xml\('values-v27', 'atlas_theme'/);
  assert.match(plugin,/xml\('values-v31', 'atlas_launch'/);
  if(!generated)return;
  const res=source+'res/', base=read(res+'values/atlas_theme.xml');
  assert.match(read(source+'java/app/chinaatlas/travel/MainActivity.kt'),/setTheme\(R\.style\.AtlasTheme\)/);
  assert.match(read(res+'values/styles.xml'),/<style name="AppTheme"/);
  assert.match(base,/<style name="AtlasBaseTheme" parent="AppTheme">/);
  assert.match(base,/android:windowLightStatusBar">@bool\/atlas_light_bars/);
  assert.match(base,/<style name="AtlasTheme" parent="AtlasBaseTheme"\/>/);
  assert.doesNotMatch(base,/windowLightNavigationBar|windowSplashScreen/);
  const nav=read(res+'values-v27/atlas_theme.xml');
  assert.match(nav,/<style name="AtlasTheme" parent="AtlasBaseTheme">\s*<item name="android:windowLightNavigationBar">@bool\/atlas_light_bars/);
  assert.doesNotMatch(nav,/windowSplashScreen/);
  const splash=read(res+'values-v31/atlas_launch.xml');
  for(const xml of [base,splash])assert.match(xml,/<style name="AtlasLaunch" parent="AtlasTheme">/);
  assert.match(base,/android:windowBackground">@drawable\/atlas_launch/);
  assert.match(read(res+'drawable/atlas_launch.xml'),/android:drawable="@mipmap\/ic_launcher"/);
  assert.match(splash,/android:windowSplashScreenBackground">@color\/atlas_canvas/);
  assert.match(splash,/android:windowSplashScreenAnimatedIcon">@mipmap\/ic_launcher/);
  assert.ok(existsSync(res+'mipmap-mdpi/ic_launcher.webp'));
  for(const mode of ['values','values-night']){
    const colors=read(res+mode+'/atlas_colors.xml');
    assert.match(colors,/<color name="atlas_canvas">/);
    assert.ok(colors.includes('<bool name="atlas_light_bars">'+(mode==='values')+'</bool>'));
  }
});

test('Play artwork has the expected pixel dimensions and masks',()=>{
  for(const [file,w,h,alpha] of [['feature',1024,500,false],['icon',512,512,true],['foreground',1024,1024,true],['monochrome',1024,1024,true],['background',1024,1024,false]]){
    const b=readFileSync('assets/play/'+file+'.png');
    assert.deepEqual([b.readUInt32BE(16),b.readUInt32BE(20),b[25]],[w,h,alpha?6:2],file);
  }
  for(const file of Object.values(android.adaptiveIcon))assert.ok(existsSync(file));
});

test('the adaptive foreground and monochrome layers stay inside the mask with 10% motion',async()=>{
  const fromExpo=createRequire(import.meta.resolve('expo/package.json'));
  const {getPngInfo}=fromExpo('@expo/image-utils');
  for(const file of [android.adaptiveIcon.foregroundImage,android.adaptiveIcon.monochromeImage]){
    const {data,width,height}=await getPngInfo(file);
    // A 72 dp circle on a 108 dp layer, with 10% travel in any direction.
    // Checking just the outermost rows would miss the old inset square.
    const limit=width*(36/108-0.1);
    let visible=0;
    for(let y=0;y<height;y++)for(let x=0;x<width;x++){
      if(!data[(y*width+x)*4+3])continue;
      if(Math.hypot(x+0.5-width/2,y+0.5-height/2)>limit)
        assert.fail(file+' enters the motion margin at '+x+', '+y);
      visible++;
    }
    assert.ok(visible>0,file+' must contain visible artwork');
  }
});
