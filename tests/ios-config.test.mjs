import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';

const read=f=>readFileSync(f,'utf8');
const {expo}=JSON.parse(read('app.json'));
const {IOSConfig,compileModsAsync,withPlugins}=createRequire(import.meta.url)('expo/config-plugins');

test('version one targets iPhone and has separate simulator and signed production profiles',()=>{
  const {build}=JSON.parse(read('eas.json'));
  assert.equal(expo.ios.supportsTablet,false);
  assert.deepEqual(IOSConfig.DeviceFamily.getDeviceFamilies(expo),[1]);
  assert.equal(build['ios-simulator'].ios.simulator,true);
  assert.equal(build.production.ios.simulator,false);
  assert.equal(build.production.autoIncrement,true);
  assert.equal(expo.userInterfaceStyle,'automatic');
  for(const [folder,name] of [['backup','AtlasBackup'],['store-review','AtlasStoreReview'],['store-kit','AtlasStoreKit']]){
    const path='modules/atlas-'+folder+'/';
    const {platforms,apple}=JSON.parse(read(path+'expo-module.config.json'));
    assert.deepEqual(platforms,['apple']);
    assert.deepEqual(apple.modules,[name+'Module']);
    const pod=read(path+apple.podspecPath);
    assert.match(pod,/s.platform = :ios, '16.4'/);
    assert.deepEqual([...pod.matchAll(/s.dependency '([^']+)'/g)].map(m=>m[1]),['ExpoModulesCore']);
    const swift=read(path+'apple/'+name+'Module.swift');
    assert.ok(swift.includes('class '+name+'Module: Module'));
    assert.ok(swift.includes('Name("'+name+'")'));
  }
});

test('Expo permission plugins leave no protected resource prompt for a single system picker photo',async()=>{
  const config=withPlugins({...structuredClone(expo),_internal:{projectRoot:process.cwd()}},expo.plugins.filter(Array.isArray));
  const result=await compileModsAsync(config,{platforms:['ios'],projectRoot:process.cwd(),introspect:true});
  const info=result._internal.modResults.ios.infoPlist;
  assert.equal(info.ITSAppUsesNonExemptEncryption,false);
  assert.deepEqual(Object.keys(info).filter(k=>k.endsWith('UsageDescription')),[]);
  const picker=read('src/photoPreview.native.ts');
  assert.match(picker,/mediaTypes:\['images'\],legacy:false,allowsEditing:false,allowsMultipleSelection:false/);
  assert.doesNotMatch(picker,/request\w+Permissions|launchCamera/);
  const native=read('node_modules/expo-image-picker/ios/ImagePickerModule.swift');
  assert.match(native,/if !options.allowsEditing && sourceType != .camera/);
  assert.match(native,/PHPickerViewController\(configuration:/);
});

test('Expo merges the app disclosure for optional content, accounts, service use and anonymous diagnostics without tracking',()=>{
  const privacy=IOSConfig.PrivacyInfo.mergePrivacyInfo({},expo.ios.privacyManifests);
  assert.equal(privacy.NSPrivacyTracking,false);
  assert.deepEqual(privacy.NSPrivacyTrackingDomains,[]);
  const data=privacy.NSPrivacyCollectedDataTypes;
  const types=['PurchaseHistory','EmailAddress','UserID','DeviceID','OtherUserContent','EmailsOrTextMessages','PhotosorVideos',
    'Health','OtherFinancialInfo','OtherDataTypes','CustomerSupport','SearchHistory','CoarseLocation',
    'ProductInteraction','CrashData','OtherDiagnosticData','PerformanceData'];
  assert.deepEqual(data.map(d=>d.NSPrivacyCollectedDataType).sort(),types.map(k=>'NSPrivacyCollectedDataType'+k).sort());
  for(const row of data){
    const type=row.NSPrivacyCollectedDataType.slice('NSPrivacyCollectedDataType'.length);
    const diagnostics=['CrashData','OtherDiagnosticData','PerformanceData'].includes(type);
    assert.equal(row.NSPrivacyCollectedDataTypeTracking,false);
    assert.equal(row.NSPrivacyCollectedDataTypeLinked,!diagnostics&&type!=='CoarseLocation');
    const purposes=diagnostics?['Analytics']:['DeviceID','ProductInteraction'].includes(type)?
      ['AppFunctionality','Analytics']:['AppFunctionality'];
    assert.deepEqual(row.NSPrivacyCollectedDataTypePurposes,purposes.map(p=>'NSPrivacyCollectedDataTypePurpose'+p));
  }
  // Inspect our own modules independently of the SDKs' bundled declarations.
  assert.deepEqual(privacy.NSPrivacyAccessedAPITypes,[]);
  for(const path of ['atlas-backup/apple/AtlasBackupModule','atlas-store-review/apple/AtlasStoreReviewModule','atlas-store-kit/apple/AtlasStoreKitModule'])
    assert.doesNotMatch(read('modules/'+path+'.swift'),/UserDefaults|systemUptime|mach_absolute_time|volumeAvailableCapacity|contentModificationDate|creationDate|attributesOfItem|activeInputModes/);
  const policy=read('deploy/store-pages.mjs');
  for(const heading of ['Diagnostics','Trip backup','Accounts and shared trips','Online features are optional',
    'Translating a menu or sign','Planning with a travel agency','Reports and blocked contributors','Service limits'])
    assert.ok(policy.includes(heading),heading);
});
