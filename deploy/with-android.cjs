// Managed Android resources. Keep iPad and web orientation independent of the phone lock.
const {AndroidConfig, withAndroidColors, withAndroidColorsNight, withAndroidManifest,
  withDangerousMod, withMainActivity} = require('expo/config-plugins');
const {existsSync, mkdirSync, readFileSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {themeColor} = require('../src/themeTokens.ts');
const {tripDatabase} = require('../src/localDatabase.ts');

// Expo SQLite opens filesDir/SQLite, not Android's databases directory.
// Android only derives journal names automatically in the database domain.
function backupRules(indent) {
  return ['', '-wal', '-shm', '-journal'].map(suffix =>
    indent + '<include domain="file" path="SQLite/' + tripDatabase + suffix + '"/>').join('\n');
}

module.exports = function withAtlasAndroid(config) {
  withAndroidManifest(config, mod => {
    const manifest = mod.modResults.manifest;
    const [queries] = manifest.queries ??= [{}];
    const intents = queries.intent ??= [];
    if (!intents.some(item => item.data?.some(d => d.$['android:scheme'] === 'google.navigation'))) {
      intents.push({action:[{$:{'android:name':'android.intent.action.VIEW'}}], data:[{$:{'android:scheme':'google.navigation'}}]});
    }
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.$['android:fullBackupContent'] = '@xml/atlas_backup';
    app.$['android:dataExtractionRules'] = '@xml/atlas_extraction';
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    activity.$['android:screenOrientation'] = 'portrait';
    activity.$['android:theme'] = '@style/AtlasLaunch';
    return mod;
  });
  for (const withColors of [withAndroidColors, withAndroidColorsNight]) {
    withColors(config, mod => {
      for (const name of ['activityBackground', 'splashscreen_background']) {
        mod.modResults = AndroidConfig.Colors.assignColorValue(mod.modResults, {name, value:'@color/atlas_canvas'});
      }
      return mod;
    });
  }
  withMainActivity(config, mod => {
    const code = mod.modResults;
    code.contents = code.contents.replace(/\r\n/g, '\n');
    const anchor = 'setTheme(R.style.AppTheme);';
    if (!code.contents.includes(anchor) && !code.contents.includes('setTheme(R.style.AtlasTheme)'))
      throw Error('Check the Expo MainActivity theme before building.');
    code.contents = code.contents.replace(anchor, `setTheme(R.style.AtlasTheme)
    if (resources.configuration.smallestScreenWidthDp >= 600) {
      requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    }`);
    // RN 0.88 registers the Activity dispatcher only when both target and OS
    // are 36+. On Android 13–15 bridge only committed system gestures to RN.
    const start = 'super.onCreate(null)';
    const fallback = 'override fun invokeDefaultOnBackPressed() {';
    if (!code.contents.includes(start) || !code.contents.includes(fallback))
      throw Error('Check MainActivity Back handling before building.');
    // Remove the previous generated bridge on an incremental prebuild.
    const previousBridge = `
    if (Build.VERSION.SDK_INT in 33..35) {
      onBackInvokedDispatcher.registerOnBackInvokedCallback(
        android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT
      ) { onBackPressed() }
    }`;
    code.contents = code.contents.replace(start + previousBridge, start);
    const bridge = `
    if (Build.VERSION.SDK_INT >= 33 && Build.VERSION.SDK_INT < 36) {
      onBackInvokedDispatcher.registerOnBackInvokedCallback(
        android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT
      ) {
        if (!getReactActivityDelegate().onBackPressed()) invokeDefaultOnBackPressed()
      }
    }`;
    // A declined event, including the asynchronous return from JS, must
    // terminate here without going through either Back dispatcher again.
    const leave = `
      if (Build.VERSION.SDK_INT >= 33 && Build.VERSION.SDK_INT < 36) {
          if (!moveTaskToBack(false)) finish()
          return
      }`;
    if (!code.contents.includes(bridge)) code.contents = code.contents.replace(start, start + bridge);
    if (!code.contents.includes(leave)) code.contents = code.contents.replace(fallback, fallback + leave);
    return mod;
  });
  return withDangerousMod(config, ['android', mod => {
    const res = join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
    function xml(dir, name, source) {
      mkdirSync(join(res, dir), {recursive:true});
      writeFileSync(join(res, dir, name + '.xml'), source + '\n');
    }
    xml('xml', 'atlas_backup', `<full-backup-content>
${backupRules('  ')}
</full-backup-content>`);
    xml('xml', 'atlas_extraction', `<data-extraction-rules>
  <cloud-backup>
${backupRules('    ')}
  </cloud-backup>
  <device-transfer>
${backupRules('    ')}
  </device-transfer>
</data-extraction-rules>`);
    // A debug source set outranks main's release-safe removal marker.
    for (const variant of ['debug', 'debugOptimized']) {
      const file = join(mod.modRequest.platformProjectRoot, 'app/src', variant, 'AndroidManifest.xml');
      if (!existsSync(file)) continue;
      const xml = readFileSync(file, 'utf8');
      const name = 'android.permission.SYSTEM_ALERT_WINDOW';
      const overlay = '<uses-permission android:name="' + name + '" tools:node="replace"/>';
      const updated = xml.includes(name)
        ? xml.replace(/<uses-permission\s+android:name="android\.permission\.SYSTEM_ALERT_WINDOW"[^>]*\/>/, overlay)
        : xml.replace('<application ', overlay + '\n    <application ');
      if (updated !== xml) writeFileSync(file, updated);
    }
    for (const dark of [false,true]) {
      xml(dark ? 'values-night' : 'values', 'atlas_colors', `<resources>
  <color name="atlas_canvas">${dark ? themeColor.dark : themeColor.light}</color>
  <bool name="atlas_light_bars">${!dark}</bool>
</resources>`);
    }
    xml('values', 'atlas_theme', `<resources>
  <style name="AtlasBaseTheme" parent="AppTheme">
    <item name="android:windowBackground">@color/atlas_canvas</item>
    <item name="android:statusBarColor">@android:color/transparent</item>
    <item name="android:navigationBarColor">@android:color/transparent</item>
    <item name="android:windowLightStatusBar">@bool/atlas_light_bars</item>
  </style>
  <style name="AtlasTheme" parent="AtlasBaseTheme"/>
  <style name="AtlasLaunch" parent="AtlasTheme">
    <item name="android:windowBackground">@drawable/atlas_launch</item>
  </style>
</resources>`);
    xml('values-v27', 'atlas_theme', `<resources>
  <style name="AtlasTheme" parent="AtlasBaseTheme">
    <item name="android:windowLightNavigationBar">@bool/atlas_light_bars</item>
  </style>
</resources>`);
    xml('values-v31', 'atlas_launch', `<resources>
  <style name="AtlasLaunch" parent="AtlasTheme">
    <item name="android:windowSplashScreenBackground">@color/atlas_canvas</item>
    <item name="android:windowSplashScreenAnimatedIcon">@mipmap/ic_launcher</item>
  </style>
</resources>`);
    xml('drawable', 'atlas_launch', `<layer-list xmlns:android="http://schemas.android.com/apk/res/android">
  <item android:drawable="@color/atlas_canvas"/>
  <item android:gravity="center" android:width="96dp" android:height="96dp" android:drawable="@mipmap/ic_launcher"/>
</layer-list>`);
    return mod;
  }]);
};
