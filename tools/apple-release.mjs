import eas from '../eas.json' with {type:'json'};
import listing from '../docs/app-store.json' with {type:'json'};
import links from '../deploy/play-links.json' with {type:'json'};
import {appLinks} from '../deploy/app-links.cjs';

const limits = {name:30,subtitle:30,promotionalText:170,description:4000};

export function listingProblems(copy = listing) {
  const errors = [];
  for (const lang of ['en','zh']) {
    const fields = copy[lang] ?? {};
    for (const [field,max] of Object.entries(limits)) {
      const value = fields[field], min = field==='name' ? 2 : 1;
      const count = typeof value==='string' ? [...value.trim()].length : 0;
      if (count<min || count>max || value!==value.trim())
        errors.push(lang+' '+field+' must have '+min+'–'+max+' characters without outer spaces.');
    }
    const words = fields.keywords;
    if (typeof words!=='string' || Buffer.byteLength(words,'utf8')>100 ||
        words.split(',').some(word=>[...word.trim()].length<=2 || /，/.test(word)))
      errors.push(lang+' keywords must use at most 100 UTF-8 bytes and more than two characters per comma-separated term.');
    for (const field of ['reviewNotes','safetyNotes','whatToTest'])
      if (!fields[field]?.trim()) errors.push('Add '+lang+' '+field+'.');
  }
  return errors;
}

// This runs on the release PC. It must work without server credentials.
export function appleReleaseProblems(env, expo, web, {profiles=eas, association=links}={}) {
  const errors = listingProblems();
  const check = (ok,message)=>{ if (!ok) errors.push(message); };
  for (const name of ['ATLAS_OPERATOR_NAME','ATLAS_OPERATOR_ADDRESS'])
    check(env[name]?.trim(),'Set '+name+' to the published operator details.');
  const email=env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim() ?? '';
  check(/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(email) &&
    !/(?:@|\.)(?:example\.(?:com|net|org)|test|invalid|example|local)$/i.test(email),
    'Set EXPO_PUBLIC_SUPPORT_EMAIL to a monitored address shown on the support page.');

  const ios=expo.ios, manifest=ios?.privacyManifests, plist=ios?.infoPlist;
  check(ios?.bundleIdentifier==='app.chinaatlas.travel' && ios.supportsTablet===false,
    'Check the iPhone bundle ID and supportsTablet before the first release.');
  for (const key of ['ATLAS_APPLE_CLIENT_ID','ATLAS_APPLE_BUNDLE_ID'])
    check(!env[key] || env[key]===ios?.bundleIdentifier,'Check '+key+' against the iPhone bundle ID.');
  check(ios?.usesAppleSignIn===true && ios.entitlements?.['com.apple.developer.applesignin']?.includes('Default'),
    'Enable Sign in with Apple and its entitlement.');
  check(plist?.ITSAppUsesNonExemptEncryption===false,
    'Review the encryption declaration against the signed app.');
  check(!Object.keys(plist ?? {}).some(key=>/^NS(Camera|Microphone|Location.*|UserTracking)UsageDescription$/.test(key)),
    'Check unexpected camera, microphone, location or tracking permissions.');
  const data=manifest?.NSPrivacyCollectedDataTypes;
  check(manifest?.NSPrivacyTracking===false && manifest.NSPrivacyTrackingDomains?.length===0 &&
    Array.isArray(data) && data.every(row=>row.NSPrivacyCollectedDataTypeTracking===false) &&
    data.some(row=>row.NSPrivacyCollectedDataType==='NSPrivacyCollectedDataTypePurchaseHistory'),
    'Check the privacy manifest, tracking and purchase history.');
  const production=profiles.build?.production;
  check(profiles.build?.['ios-simulator']?.ios?.simulator===true &&
    production?.ios?.simulator===false && production.autoIncrement===true &&
    (production.distribution??'store')==='store' && profiles.submit?.production,
    'Check EAS ios-simulator, production and submit.production profiles.');
  if (association.appleTeamId) {
    try {
      appLinks(web,{appleTeamId:association.appleTeamId});
      check(!env.ATLAS_APPLE_TEAM_ID || association.appleTeamId===env.ATLAS_APPLE_TEAM_ID,
        'Check the Apple team ID for Universal Links.');
    } catch { errors.push('Check appleTeamId in deploy/play-links.json.'); }
  }
  return errors;
}
