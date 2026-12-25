import {existsSync, readFileSync} from 'node:fs';

const read = path => readFileSync(path, 'utf8');
const catalogue = 'node_modules/react-native/gradle/libs.versions.toml';
const billing = 'modules/atlas-play-billing/android/build.gradle';

// The managed build inherits targetSdk from React Native via Expo's version
// catalogue. A generated Gradle project may also carry a local override.
export function playReleaseProblems(env, expo, files = {read, exists: existsSync}) {
  const errors = [];
  for (const key of ['ATLAS_OPERATOR_NAME', 'ATLAS_OPERATOR_ADDRESS']) {
    if (!env[key]?.trim()) errors.push('Set ' + key + ' to the operator’s published contact details.');
  }
  if (!/^[^\s@?#]+@[^\s@?#]+\.[^\s@?#]+$/.test(env.EXPO_PUBLIC_SUPPORT_EMAIL ?? ''))
    errors.push('Set EXPO_PUBLIC_SUPPORT_EMAIL to a monitored support address.');
  if (expo.android?.package !== 'app.chinaatlas.travel') errors.push('Check the Play package name.');
  if (env.ATLAS_PLAY_ALLOW_TEST_PURCHASES === '1') errors.push('Turn off ATLAS_PLAY_ALLOW_TEST_PURCHASES before public release.');

  const sdk = files.read(catalogue).match(/^targetSdk\s*=\s*"(\d+)"\s*$/m)?.[1];
  const valid = value => /^\d+$/.test(value) && Number(value) >= 36;
  if (!valid(sdk)) errors.push('Android targetSdk must be at least API 36 in ' + catalogue + '.');
  const properties = 'android/gradle.properties';
  if (files.exists(properties)) {
    for (const [, value] of files.read(properties).matchAll(/^\s*android\.targetSdkVersion\s*[=:]\s*(\S*)/gm))
      if (!valid(value)) errors.push('Check android.targetSdkVersion in ' + properties + ' (minimum API 36).');
  }
  const gradle = 'android/app/build.gradle';
  if (files.exists(gradle)) {
    const targets = [...files.read(gradle).matchAll(/^\s*targetSdk(?:Version)?\s*=?\s*([^\s/]+)/gm)];
    if (!targets.length || targets.some(([, value]) => value !== 'rootProject.ext.targetSdkVersion' && !valid(value)))
      errors.push('Verify the generated app targetSdk (minimum API 36).');
  }
  const module = files.read(billing);
  if (!module.includes("implementation('com.android.billingclient:billing:9.1.0')") || !module.includes("strictly '9.1.0'"))
    errors.push('Review the pinned Play Billing version against Google’s release and deprecation dates.');
  return errors;
}
