import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {cleanLine, diagnostic, simulator} from '../tools/ios-ci.mjs';

const read = file => readFileSync(file, 'utf8');
const require = createRequire(import.meta.url);
const expo = createRequire(require.resolve('expo/package.json'));
const workflow = read('.github/workflows/ios.yml');
const jobFile = expo('js-yaml').load(workflow);
const job = jobFile.jobs.simulator;
const build = read('tools/ios-build.sh'), smoke = read('tools/ios-smoke.sh');

test('iOS CI is a read-only, cancellable standard Mac job for native pushes and manual runs', () => {
  assert.deepEqual(Object.keys(jobFile.on).sort(), ['push', 'workflow_dispatch']);
  assert.deepEqual(jobFile.on.push.branches, ['codex/**']);
  assert.deepEqual(jobFile.on.push.paths, ['modules/**', 'app.json', 'app.config.js', 'package.json',
    'pnpm-lock.yaml', 'assets/**', '.github/workflows/ios.yml', 'tools/ios-*']);
  assert.deepEqual(jobFile.permissions, {contents: 'read'});
  assert.deepEqual(Object.keys(jobFile.jobs), ['simulator']);
  assert.equal(job.permissions, undefined);
  assert.equal(job['runs-on'], 'macos-26');
  assert.ok(job['timeout-minutes'] > 0 && job['timeout-minutes'] <= 75);
  assert.equal(jobFile.concurrency['cancel-in-progress'], true);
  assert.match(jobFile.concurrency.group, /github\.ref/);
  assert.equal(job.env.EXPO_NO_TELEMETRY, '1');
  assert.equal(job.env.DEVELOPER_DIR, '/Applications/Xcode_26.6.app/Contents/Developer');
  const actions = job.steps.filter(step => step.uses);
  assert.deepEqual(actions.map(step => step.uses),
    ['actions/checkout@v6', 'actions/setup-node@v6', 'actions/upload-artifact@v7']);
  assert.equal(actions[0].with['persist-credentials'], false);
  assert.equal(actions[1].with['node-version'], 24);
  assert.equal(actions[2].if, 'always()');
  assert.equal(actions[2].with['retention-days'], 7);
  assert.match(actions[2].with.path, /runner\.temp.*\/atlas-results\/$/);
  assert.doesNotMatch(workflow + build + smoke,
    /\b(?:secrets|github\.token|GITHUB_TOKEN|publish|deploy|submit|eas|fastlane|altool|notarytool|login|upload-package)\b|git\s+(?:push|commit)|printenv|set -x/i);
  assert.match(workflow, /corepack enable\s+pnpm install --frozen-lockfile/);
  assert.match(build, /expo prebuild --platform ios --no-install[\s\S]*pod install[\s\S]*xcodebuild -workspace/);
  for (const s of ['-configuration Release', '-sdk iphonesimulator', 'CODE_SIGNING_ALLOWED=NO',
    'ARCHS=arm64', 'ONLY_ACTIVE_ARCH=YES', 'main.jsbundle', 'tools/ios-entry.js', '-hideShellScriptEnvironment'])
    assert.ok(build.includes(s), s);
  assert.match(read('.gitignore'), /^ios\/$/m);
  for (const s of ['simctl list -j', 'simctl bootstatus', 'simctl install', 'simctl launch', 'simctl uninstall',
    'simctl ui', 'light dark', 'en zh', '-AppleLanguages', '-AppleLocale', 'simctl io', 'tools/ios-screen.mjs'])
    assert.ok(smoke.includes(s), s);
  assert.match(smoke, /sleep 31\s+check_process[\s\S]*screenshot[\s\S]*check_process/);
});

test('all iOS workflow shell blocks, Bash files and Node entry points parse', () => {
  const bash = process.platform === 'win32'
    ? resolve(dirname(execFileSync('where.exe', ['git.exe'], {encoding: 'utf8'}).split(/\r?\n/)[0]), '../bin/bash.exe')
    : 'bash';
  for (const script of [build, smoke, ...job.steps.filter(step => step.run).map(step => step.run)]) {
    assert.match(script, /^(?:#![^\n]+\n)?set -euo pipefail\n/);
    assert.doesNotMatch(script, /\r/);
    execFileSync(bash, ['--noprofile', '--norc', '-n'], {input: script});
  }
  for (const file of ['tools/ios-entry.js', 'tools/ios-screen.mjs', 'tools/ios-ci.mjs'])
    execFileSync(process.execPath, ['--check', file]);
});

test('selection uses the newest installed compatible runtime and an available iPhone type', () => {
  const phone = {name: 'iPhone Air', identifier: 'type-from-list'};
  const runtime = (version, isAvailable, supportedDeviceTypes) => ({
    name: 'iOS ' + version, version, isAvailable, supportedDeviceTypes, identifier: 'runtime-' + version,
  });
  const list = {devicetypes: [phone], runtimes: [runtime('26.2', true), runtime('26.5', false),
    runtime('26.4', true, [phone]), runtime('26.6', true, [{name: 'iPad'}])]};
  assert.deepEqual(simulator(list), ['type-from-list', 'runtime-26.4']);
  assert.throws(() => simulator({...list, runtimes: [runtime('26.4', false)]}), /No available/);
});

test('only local Swift warnings are summarized, errors fail and failure artifacts stay scoped to the app', t => {
  const warning = '/src/modules/atlas-store-kit/apple/AtlasStoreKitModule.swift:10:2: warning: example';
  const error = 'AppleSignInView.swift:8:3: error: bad argument';
  assert.equal(diagnostic(warning), 'warning');
  assert.equal(diagnostic('Expo.swift:17:3: warning: other'), undefined);
  assert.equal(diagnostic(error), 'error');
  assert.doesNotMatch(cleanLine('export CI_VALUE=hidden'), /hidden/);
  assert.doesNotMatch(cleanLine('Authorization: Bearer hidden'), /hidden/);
  mkdirSync('dist', {recursive: true});
  const temp = mkdtempSync(resolve('dist', 'ios-test-'));
  t.after(() => rmSync(temp, {recursive: true, force: true}));
  const work = join(temp, 'atlas-ios'), results = join(temp, 'atlas-results');
  const crash = join(temp, 'Library/Logs/DiagnosticReports');
  mkdirSync(work);
  mkdirSync(crash, {recursive: true});
  const summary = join(temp, 'summary');
  const report = () => spawnSync(process.execPath, ['tools/ios-ci.mjs', 'report'], {
    encoding: 'utf8', env: {...process.env, HOME: temp, RUNNER_TEMP: temp, GITHUB_STEP_SUMMARY: summary},
  });
  writeFileSync(join(work, 'build.log'), warning + '\n');
  writeFileSync(join(work, 'device'), 'device');
  writeFileSync(join(work, 'executable'), 'ChinaAtlas');
  writeFileSync(join(work, 'app-system.log'), 'launch failed\nAuthorization: Bearer hidden');
  writeFileSync(join(crash, 'ChinaAtlas-123.ips'), 'crash');
  writeFileSync(join(crash, 'Other-123.ips'), 'other');
  const warned = report();
  assert.equal(warned.status, 0, warned.stderr);
  assert.ok(read(summary).includes(warning));
  assert.deepEqual(readdirSync(results).sort(), ['ChinaAtlas-123.ips', 'app-system.log', 'build.log']);
  assert.doesNotMatch(read(join(results, 'app-system.log')), /hidden/);
  writeFileSync(join(work, 'build.log'), error);
  const failed = report();
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /Local Swift compilation failed/);
  assert.ok(read(summary).includes(error));
});

const modules = ['AtlasAppleSignIn', 'AtlasBackup', 'AtlasStoreKit', 'AtlasStoreReview'];
function runProbe(language, appearance, missing) {
  const log = [], storage = new Map();
  let wrapper;
  const provided = {
    '@expo/metro-runtime': {},
    expo: {requireNativeModule(name) {
      log.push(name);
      if (name === missing) throw Error('Missing ' + name);
      return new Proxy({}, {get: (_, key) => key === missing ? undefined : () => {}});
    }},
    'react-native': {
      AppRegistry: {setWrapperComponentProvider: value => {wrapper = value()}},
      Appearance: {getColorScheme: () => appearance},
      Settings: {get: key => key === 'AppleLanguages' ? [language] : undefined},
    },
    react: {useEffect: fn => fn()},
    'expo-file-system': {Paths: {document: 'Documents'}, File: class {
      create() {}
      write(value) { log.push(value); }
    }},
    '../src/storage': {read: key => storage.get(key), write: (key, value) => storage.set(key, value)},
  };
  runInNewContext(read('tools/ios-entry.js'), {require(name) {
    if (name === '../index') {
      log.push('entry-' + storage.get('language'));
      assert.equal(wrapper({children: 'home'}), 'home');
    } else return provided[name];
  }});
  return log;
}

test('simulator entry requires all four bridges and writes a matching mount after the real entry', () => {
  for (const lang of ['en', 'zh-Hans']) for (const mode of ['light', 'dark']) {
    const code = lang.slice(0, 2);
    assert.deepEqual(runProbe(lang, mode), [...modules, 'entry-' + code, code + '-' + mode]);
  }
  for (const missing of [...modules, 'credentialState', 'prepare', 'finish', 'requestReview'])
    assert.throws(() => runProbe('en', 'light', missing), /Missing/);
});
