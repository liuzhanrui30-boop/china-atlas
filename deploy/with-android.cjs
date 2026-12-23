// Managed Android resources. Keep iPad and web orientation independent of the phone lock.
const {AndroidConfig, withAndroidManifest, withDangerousMod, withMainActivity} = require('expo/config-plugins');
const {mkdirSync, writeFileSync} = require('node:fs');
const {join} = require('node:path');
const {themeColor} = require('../src/themeTokens.ts');

module.exports = function withAtlasAndroid(config) {
  withAndroidManifest(config, mod => {
    const manifest = mod.modResults.manifest;
    const [queries] = manifest.queries ??= [{}];
    const intents = queries.intent ??= [];
    if (!intents.some(item => item.data?.some(d => d.$['android:scheme'] === 'google.navigation'))) {
      intents.push({action:[{$:{'android:name':'android.intent.action.VIEW'}}], data:[{$:{'android:scheme':'google.navigation'}}]});
    }
    const activity = AndroidConfig.Manifest.getMainActivityOrThrow(mod.modResults);
    activity.$['android:screenOrientation'] = 'portrait';
    activity.$['android:theme'] = '@style/AtlasLaunch';
    return mod;
  });
  withMainActivity(config, mod => {
    const code = mod.modResults;
    const anchor = 'setTheme(R.style.AppTheme);';
    if (code.contents.includes('setTheme(R.style.AtlasTheme)')) return mod;
    if (!code.contents.includes(anchor)) throw Error('Check the Expo MainActivity theme before building.');
    code.contents = code.contents.replace(anchor, `setTheme(R.style.AtlasTheme)
    if (resources.configuration.smallestScreenWidthDp >= 600) {
      requestedOrientation = android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    }`);
    return mod;
  });
  return withDangerousMod(config, ['android', mod => {
    const res = join(mod.modRequest.platformProjectRoot, 'app/src/main/res');
    function xml(dir, name, source) {
      mkdirSync(join(res, dir), {recursive:true});
      writeFileSync(join(res, dir, name + '.xml'), source + '\n');
    }
    for (const dark of [false,true]) {
      xml(dark ? 'values-night' : 'values', 'atlas_colors', `<resources>
  <color name="atlas_canvas">${dark ? themeColor.dark : themeColor.light}</color>
  <bool name="atlas_light_bars">${!dark}</bool>
</resources>`);
    }
    xml('values', 'atlas_theme', `<resources>
  <style name="AtlasTheme" parent="AppTheme">
    <item name="android:windowBackground">@color/atlas_canvas</item>
    <item name="android:windowLightStatusBar">@bool/atlas_light_bars</item>
    <item name="android:windowLightNavigationBar">@bool/atlas_light_bars</item>
  </style>
  <style name="AtlasLaunch" parent="AtlasTheme">
    <item name="android:windowBackground">@drawable/atlas_launch</item>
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
