import {providerProblems} from '../server/providers.mjs';
import {playReleaseProblems} from '../tools/play-release.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { isIP } from 'node:net';

if (!process.argv.includes('--no-env-file'))
  for (const file of ['.env.local', '.env']) if (existsSync(file)) process.loadEnvFile(file);
const { expo } = JSON.parse(readFileSync('app.json', 'utf8'));
const {config}=await import('../src/hosting.js');
const env = {...process.env};
if(config.target!=='sites'){
  for(const name of ['PRIVACY','SUPPORT','SYNC','PLANNER','MEDIA','CONTENT','WEATHER'])delete env['EXPO_PUBLIC_'+name+'_URL'];
}
env.EXPO_PUBLIC_PRIVACY_URL ||= config.privacy;
env.EXPO_PUBLIC_SUPPORT_URL ||= config.support;
env.EXPO_PUBLIC_SYNC_URL ||= config.cloud+'/api/sync';
env.EXPO_PUBLIC_PLANNER_URL ||= config.cloud+'/api/plan';
env.EXPO_PUBLIC_MEDIA_URL ||= config.cloud;
const errors = providerProblems(env);
const urls = [];
const check = (condition, message) => { if (!condition) errors.push(message); };

function publicUrl(name, required) {
  const value = env[name];
  if (!value && !required) return;
  try {
    const url = new URL(value);
    const host = url.hostname;
    if (url.protocol !== 'https:' || !host.includes('.') || isIP(host) || url.username || url.password ||
      /(^|\.)(localhost|local|example|invalid|test|example\.(com|org|net))$/i.test(host)) throw Error();
    if (required) urls.push([name, url]);
  } catch { errors.push(name + ' must be a public HTTPS URL.'); }
}

for (const name of ['EXPO_PUBLIC_PRIVACY_URL', 'EXPO_PUBLIC_SUPPORT_URL']) publicUrl(name, true);
for (const name of ['EXPO_PUBLIC_CONTENT_URL', 'EXPO_PUBLIC_SYNC_URL','EXPO_PUBLIC_WEATHER_URL', 'EXPO_PUBLIC_MEDIA_URL', 'EXPO_PUBLIC_PLANNER_URL']) publicUrl(name, false);
errors.push(...playReleaseProblems(env, expo));
check(!!env.ATLAS_GOVERNING_LAW?.trim(), 'Set ATLAS_GOVERNING_LAW for the terms of use.');
check(env.EXPO_PUBLIC_PREVIEW !== '1' && !env.EXPO_PUBLIC_PAGES_BASE, 'Disable preview and static web overrides for the store.');
check(!Object.keys(env).some(key => /^EXPO_PUBLIC_.*(SECRET|API_KEY|PASSWORD|PRIVATE_KEY)/i.test(key)), 'Remove secrets from public Expo variables.');
check(!!expo.ios?.bundleIdentifier && !!expo.version, 'Set iOS bundle ID and version.');
const icon = readFileSync(expo.icon);
check(icon.readUInt32BE(16) === 1024 && icon.readUInt32BE(20) === 1024 && icon[25] === 2, 'Provide a 1024px opaque RGB icon.');
if (process.argv.includes('--online')) {
  for (const [name, url] of urls) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(9000), redirect: 'error' });
      check(response.ok && response.headers.get('content-type')?.includes('text/html'), name + ' must return a public HTML page.');
      await response.body?.cancel();
    } catch { errors.push(name + ' unreachable or redirected. Check the final public URL.'); }
  }
}
console.log('iOS candidate:', expo.ios?.bundleIdentifier, expo.version);
console.log('Google Play candidate:', expo.android?.package, expo.version);
for (const message of errors) console.error('BLOCKED:', message);
if (errors.length) process.exitCode = 1;
else console.log('Configuration checks passed. Signing, privacy, content and physical device review are still required.');
