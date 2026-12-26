import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {cleanLine, diagnostic, simulator} from '../tools/ios-ci.mjs';
import {all, host, load} from './ios-host.mjs';
import {buildTrip, defaultPreferences} from '../src/planner.ts';
import {places} from '../src/catalog.ts';
import {sightWarnings} from '../src/signatureAdvice.ts';
import {hubTitle} from '../src/tripHub.ts';

const read = file => readFileSync(file, 'utf8');
const require = createRequire(import.meta.url);
const expo = createRequire(require.resolve('expo/package.json'));
const workflow = read('.github/workflows/ios.yml');
const jobFile = expo('js-yaml').load(workflow);
const job = jobFile.jobs.simulator;
const build = read('tools/ios-build.sh'), smoke = read('tools/ios-smoke.sh');
const bash = process.platform === 'win32'
  ? resolve(dirname(execFileSync('where.exe', ['git.exe'], {encoding: 'utf8'}).split(/\r?\n/)[0]), '../bin/bash.exe')
  : 'bash';

test('iOS CI is a read-only, cancellable standard Mac job for native pushes and manual runs', () => {
  assert.deepEqual(Object.keys(jobFile.on).sort(), ['push', 'workflow_dispatch']);
  assert.deepEqual(jobFile.on.push.branches, ['codex/**']);
  assert.deepEqual(jobFile.on.push.paths, ['modules/**', 'app.json', 'app.config.js', 'package.json',
    'pnpm-lock.yaml', 'assets/**', '.github/workflows/ios.yml', 'tools/ios-*']);
  assert.deepEqual(jobFile.permissions, {contents: 'read'});
  assert.deepEqual(Object.keys(jobFile.jobs), ['simulator', 'screenshots']);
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
    /\b(?:secrets|GITHUB_TOKEN|publish|deploy|submit|eas|fastlane|altool|notarytool|login|upload-package)\b|printenv|set -x/i);
  // Only the isolated screenshots job may use the run token or write Git refs.
  assert.doesNotMatch(JSON.stringify({...jobFile, jobs: {simulator: job}}) + build + smoke,
    /\bgithub\.token\b|git\s+(?:push|commit)/i);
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
  assert.equal(job.steps.find(step => step.run?.includes('bash tools/ios-smoke.sh'))['timeout-minutes'], 15);
  assert.equal(job.steps.find(step => step.run?.includes('bash tools/ios-build.sh'))['timeout-minutes'], 55);
  assert.equal(JSON.parse(read('package.json')).main, 'index.ts');
  for (const file of ['index.ts', 'App.tsx', 'src/initialApp.tsx', 'src/screenObserver.ts', 'src/ui.tsx'])
    assert.doesNotMatch(read(file), /ios-entry|atlas-request|atlas-shown-|2030-05-13/);
});

test('all iOS workflow shell blocks, Bash files and Node entry points parse', () => {
  const steps = Object.values(jobFile.jobs).flatMap(item => item.steps);
  for (const script of [build, smoke, ...steps.filter(step => step.run).map(step => step.run)]) {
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

// Exercise the actual guest loop, without simulator setup, devices, real waits
// or process signals. Each install gets an empty Documents directory.
for (const faults of [false, true]) test('simulator capture matrix ' + (faults ? 'keeps going after individual failures' : 'passes in order'), t => {
  const guests = ['en-light', 'zh-light', 'en-dark', 'zh-dark'];
  const pictures = guests.flatMap(guest => [guest, ...(['en-light', 'zh-dark'].includes(guest)
    ? ['beijing', ...(guest === 'en-light' ? ['beijing-scrolled', 'badaling'] : ['disneyland']), 'plan', 'trip', 'account'].map(screen => guest + '-' + screen) : [])]);
  mkdirSync('dist', {recursive: true});
  const temp = mkdtempSync(resolve('dist', 'ios-loop-'));
  t.after(() => rmSync(temp, {recursive: true, force: true}));
  for (const guest of guests) mkdirSync(join(temp, guest, 'Documents'), {recursive: true});
  const start = smoke.indexOf('check_process() {');
  assert.ok(start > 0);
  const fixture = [
    'set -euo pipefail',
    'work=. shots=. device=sim app=app bundle=bundle executable=Atlas pid="" failures=""',
    'app_log() { echo "$caseName" >> logs; }',
    'kill() { [[ $1 == -0 && $2 == 123 ]]; }',
    'ps() { if [[ -f exited ]]; then echo Other; else echo /test/Atlas; fi; }',
    'sleep() {',
    '  echo "$1" >> waits',
    '  if [[ -n $pid && -s "$container/Documents/atlas-request" ]]; then',
    '    local asked=$(<"$container/Documents/atlas-request")',
    '    if [[ $faults == yes && $caseName-$asked == en-light-beijing ]]; then return 0; fi',
    '    echo heading > "$container/Documents/atlas-shown-$asked"',
    '  fi',
    '}',
    'xcrun() {',
    '  case $2 in',
    '    get_app_container) echo "./$caseName" ;;',
    '    launch) if [[ $3 != --wait-for-debugger ]]; then',
    '      echo "$caseName" >> launches; printf "%s" "$caseName" > "$ready"; echo "bundle: 123"',
    '    fi ;;',
    '    io) if [[ $faults == yes && $6 == ./zh-dark-trip.png ]]; then touch exited; fi ;;',
    '  esac',
    '}',
    'node() {',
    '  [[ $1 == tools/ios-screen.mjs && $3 == "./splash-$appearance.png" ]] || exit 3',
    '  echo "$2" >> checked',
    '  [[ $faults != yes || $2 != ./en-light-plan.png ]]',
    '}',
    faults ? 'faults=yes' : 'faults=no',
    smoke.slice(start),
  ].join('\n');
  const result = spawnSync(bash, ['--noprofile', '--norc'], {input: fixture, cwd: temp, encoding: 'utf8'});
  assert.equal(result.status, faults ? 1 : 0, result.stderr + result.stdout);
  const lines = file => read(join(temp, file)).trim().split(/\r?\n/);
  assert.deepEqual(lines('launches'), guests);
  assert.deepEqual(lines('checked'), pictures.map(name => './' + name + '.png'));
  assert.equal(readdirSync(temp).includes('passed'), !faults);
  assert.equal(lines('waits').filter(seconds => seconds === '31').length, 4);
  if (faults) {
    const failed = ['en-light-beijing', 'en-light-plan', 'zh-dark-trip', 'zh-dark-account'];
    assert.deepEqual(lines('failed-screens'), failed);
    assert.deepEqual(lines('passed-screens'), pictures.filter(name => !failed.includes(name)));
    assert.deepEqual(lines('logs'), ['en-light', 'zh-dark']);
    for (const name of failed) assert.ok(result.stdout.includes('::error::' + name + ' failed'));
    assert.match(result.stdout, /en-light-beijing failed \(missing expected heading\)/);
    assert.match(result.stdout, /zh-dark-trip failed \(original process exited\)/);
    assert.ok(result.stdout.includes('Failed simulator screens: ' + failed.join(' ')));
  } else {
    assert.deepEqual(lines('passed-screens'), pictures);
    // Four 31s mount checks, two splash holds, one poll and one settle per
    // screen, plus the two extra seconds on each of the saved trips.
    assert.equal(lines('waits').reduce((sum,n)=>sum+Number(n),0), 4*31 + 2*2 + 11*2 + 2*2);
  }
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
  writeFileSync(join(work, 'failed-screens'), 'en-light-trip\nzh-dark-account\nuntrusted input\n');
  writeFileSync(join(crash, 'ChinaAtlas-123.ips'), 'crash');
  writeFileSync(join(crash, 'Other-123.ips'), 'other');
  const warned = report();
  assert.equal(warned.status, 0, warned.stderr);
  assert.ok(read(summary).includes(warning));
  assert.match(read(summary), /Failed screens\n\n- en-light-trip\n- zh-dark-account/);
  assert.doesNotMatch(read(summary), /untrusted input/);
  assert.deepEqual(readdirSync(results).sort(), ['ChinaAtlas-123.ips', 'app-system.log', 'build.log']);
  assert.doesNotMatch(read(join(results, 'app-system.log')), /hidden/);
  writeFileSync(join(work, 'build.log'), error);
  const failed = report();
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /Local Swift compilation failed/);
  assert.ok(read(summary).includes(error));
});

const modules = ['AtlasAppleSignIn', 'AtlasBackup', 'AtlasStoreKit', 'AtlasStoreReview'];
function runProbe(language, appearance, missing, exercise) {
  const log = [], storage = new Map(), files = new Map();
  let wrapper, observer, poll, cleanup;
  const local = {read: key => storage.get(key) ?? null, write: (key, value) => storage.set(key, value)};
  const trips = load('tripsStore.ts', {'./storage': local});
  const provider = {};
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
    react: {
      useEffect: fn => { cleanup = fn(); },
      createElement(type, props, children) {
        assert.equal(type, provider);
        observer = props.value;
        return children;
      },
    },
    'expo-file-system': {Paths: {document: 'Documents'}, File: class {
      constructor(folder, name) { assert.equal(folder, 'Documents'); this.name = name; }
      get exists() { return files.has(this.name); }
      textSync() { return files.get(this.name); }
      create() { assert.equal(this.exists, false); files.set(this.name, ''); }
      write(value) { files.set(this.name, value); log.push(value); }
    }},
    '../src/storage': local,
    '../src/tripsStore': trips,
    '../src/planner': {defaultPreferences},
    '../src/catalog': {places},
    '../src/screenObserver': {ScreenObserver: {Provider: provider}},
  };
  runInNewContext(read('tools/ios-entry.js'), {
    setInterval(fn) { poll = fn; return 1; },
    clearInterval(timer) { assert.equal(timer, 1); poll = undefined; },
    require(name) {
    if (name === '../index') {
      log.push('entry-' + storage.get('language'));
      assert.equal(wrapper({children: 'home'}), 'home');
    } else return provided[name];
  }});
  assert.equal(trips.loadTrips().items.length, 0);
  assert.equal(!!poll, ['en-light', 'zh-dark'].includes(language.slice(0, 2) + '-' + appearance));
  exercise?.({observer, files, poll, trips});
  cleanup?.();
  assert.equal(poll, undefined);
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

for (const zh of [false, true]) test('the simulator confirms laid-out headings and a saved planner trip · ' + (zh ? 'zh' : 'en'), () => {
  runProbe(zh ? 'zh-Hans' : 'en', zh ? 'dark' : 'light', undefined, ({observer, files, poll, trips}) => {
    const {bindings, mount, t} = host(zh);
    const {T} = load('ui.tsx', {...bindings, './screenObserver': {ScreenObserver: {_currentValue: observer}}});
    const render = mount(T);
    const requests = [];
    let trip;
    const actions = {
      scrollTo: y => requests.push(y),
      onCity: name => requests.push(name),
      onPlace: place => requests.push(place.id),
      onPlan: () => requests.push('plan'),
      onAccount: () => requests.push('account'),
      onBuild(preferences, pins) {
        requests.push('trip');
        assert.equal(preferences.start, '2030-05-13');
        assert.deepEqual([...preferences.cities], ['beijing', 'xian', 'shanghai']);
        trip = buildTrip(preferences, undefined, pins);
        assert.equal(trip.days.length, 8);
        assert.deepEqual(sightWarnings(trip, places, true), []);
        return true;
      },
    };
    let disconnect = observer.connect('discover', actions);
    const request = name => { files.set('atlas-request', name); poll(); poll(); };
    request('unknown');
    request(zh ? 'badaling' : 'disneyland');
    assert.deepEqual(requests, []);
    const route = zh ? '北京 → 西安 → 上海' : 'Beijing → Xi’an → Shanghai';
    const layout = (node, width = 300) => node.props.onLayout({nativeEvent: {layout: {width, height: 40}}});
    for (const [name, page, title] of [
      ['beijing', 'city', 'Beijing'],
      zh ? ['disneyland', 'place', 'Shanghai Disneyland'] : ['badaling', 'place', 'Badaling Great Wall'],
      ['plan', 'plan', zh ? '想去哪里？' : 'Where do you want to go?'],
      ['trip', 'trips', route], ['account', 'account', 'Account and settings'],
    ]) {
      const key = 'atlas-shown-' + name;
      request(name);
      const heading = render({kind: name === 'trip' || name === 'account' ? 'heading' : 'title',
        children: title, raw: name === 'trip' || name === 'plan'});
      layout(heading); // The route has not committed yet.
      assert.equal(files.has(key), false);
      disconnect();
      disconnect = observer.connect(page, actions);
      assert.equal(render({children: title}).props.onLayout, undefined);
      layout(render({kind: 'heading', children: 'Wrong heading'}));
      layout(heading, 0);
      assert.equal(files.has(key), false);
      if (name === 'trip') {
        layout(heading);
        assert.equal(files.has(key), false, 'an in-memory itinerary is not a saved trip');
        trips.persistTrips(trips.saveTrip(trips.loadTrips(), trip));
        const [item] = trips.loadTrips().items;
        assert.equal(hubTitle({kind: 'city', item}, zh, t), route);
      }
      layout(heading);
      layout(heading);
      assert.equal(files.get(key), name === 'trip' ? route : t(title));
      if (name === 'beijing') {
        request('beijing-scrolled');
        const scrolled = key + '-scrolled';
        layout(heading); // The original title may lay out again before scrolling.
        observer.pinned('Wrong title');
        assert.equal(files.has(scrolled), false);
        const {PageBar} = load('Shell.tsx', {...bindings, './providerChoice': {useHiddenHelper: () => false}});
        const bar = mount(PageBar)({title: t(title), shown: true, onPinned: observer.pinned});
        const pinned = all(bar).find(node => node.props.onLayout);
        layout(pinned, 0);
        assert.equal(files.has(scrolled), false);
        layout(pinned);
        assert.equal(files.get(scrolled), zh ? undefined : 'Beijing');
      }
    }
    assert.deepEqual(requests, ['Beijing', ...(zh ? ['shanghai-disneyland'] : [340, 'badaling']), 'plan', 'trip', 'account']);
    disconnect();
  });
});
