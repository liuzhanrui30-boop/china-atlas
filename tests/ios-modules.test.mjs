import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, readdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {test} from 'node:test';

const bridges = [
  ['atlas-apple-sign-in', 'AtlasAppleSignIn', 'modules/atlas-apple-sign-in/index.ts'],
  ['atlas-backup', 'AtlasBackup', 'src/storage.ios.ts'],
  ['atlas-store-kit', 'AtlasStoreKit', 'modules/atlas-store-kit/index.ios.ts', 'modules/atlas-store-kit/types.ts'],
  ['atlas-store-review', 'AtlasStoreReview', 'src/tripReview.ios.ts'],
];
const read = f => readFileSync(f, 'utf8');

test('installed Expo Apple resolver finds all four local pods and their Swift module classes', () => {
  const fromExpo = createRequire(createRequire(import.meta.url).resolve('expo/package.json'));
  const folder = dirname(fromExpo.resolve('expo-modules-autolinking/package.json'));
  const result = execFileSync(process.execPath,
    [join(folder, 'bin/expo-modules-autolinking.js'), 'resolve', '--platform', 'apple', '--json'], {
      encoding: 'utf8', env: {...process.env, EXPO_NO_DOTENV: '1', EXPO_NO_TELEMETRY: '1', EXPO_OFFLINE: '1'},
    });
  const {modules} = JSON.parse(result);
  for (const [folder, name] of bridges) {
    const matches = modules.filter(m => m.packageName === folder);
    assert.equal(matches.length, 1, folder);
    const [linked] = matches;
    assert.equal(linked.debugOnly, false);
    assert.deepEqual(linked.swiftModuleNames, [name]);
    assert.deepEqual(linked.modules.map(m => m.class), [name + 'Module']);
    assert.deepEqual(linked.pods.map(p => [p.podName, resolve(p.podspecDir)]),
      [[name, resolve('modules', folder, 'apple')]]);
  }
});

for (const [folder, name, bridge, types = bridge] of bridges) {
  test(name + ' exports an importable pod with matching JavaScript and native methods', () => {
    const root = 'modules/' + folder + '/apple/';
    const spec = read(root + name + '.podspec');
    const swift = readdirSync(root).filter(f => f.endsWith('.swift')).map(f => read(root + f)).join('\n');
    assert.ok(spec.includes("s.name = '" + name + "'"));
    assert.match(spec, /'DEFINES_MODULE' => 'YES'/);
    assert.match(spec, /s\.swift_version = '5\.9'/);
    assert.match(spec, /s\.source_files = '\*\.swift'/);
    for (const [, module] of swift.matchAll(/^import (\w+)$/gm)) {
      if (module === 'Foundation' || module === 'ExpoModulesCore') continue;
      assert.ok(spec.split('\n').some(line => line.includes('s.frameworks') && line.includes("'" + module + "'")), module);
    }
    assert.ok(swift.includes('Name("' + name + '")'));
    assert.ok(read(bridge).includes("('" + name + "')"));
    const native = [...swift.matchAll(/\b(?:Async)?Function\("(\w+)"\)/g)].map(m => m[1]);
    const js = [...read(types).matchAll(/\b(\w+):\([^)]*\)=>/g)].map(m => m[1]);
    assert.ok(native.length);
    for (const method of native) assert.ok(js.includes(method), method);
  });
}
