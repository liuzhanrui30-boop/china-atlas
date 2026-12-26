import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {test} from 'node:test';
import {escapeAnnotation} from '../tools/ios-ci.mjs';

function report(t, diagnostics, passed, complete = false) {
  mkdirSync('dist', {recursive: true});
  const root = mkdtempSync(resolve('dist', 'ios-annotations-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const work = join(root, 'atlas-ios'), summary = join(root, 'summary');
  mkdirSync(work);
  writeFileSync(join(work, 'build.log'), diagnostics.join('\n'));
  writeFileSync(join(work, 'passed-screens'), passed.join('\n'));
  if (complete) writeFileSync(join(work, 'passed'), '');
  const {stdout, stderr, status} = spawnSync(process.execPath, ['tools/ios-ci.mjs', 'report'], {
    encoding: 'utf8', env: {HOME: root, RUNNER_TEMP: root, GITHUB_STEP_SUMMARY: summary},
  });
  return {status, stdout, stderr, lines: stdout.trim().split(/\r?\n/), summary: readFileSync(summary, 'utf8')};
}

test('workflow data cannot introduce another command or decode an existing percent sequence', () => {
  assert.equal(escapeAnnotation('50% %0A\r\n::error::next\rend\n'),
    '50%25 %250A%0D%0A%3A%3Aerror%3A%3Anext%0Dend%0A');
});

test('public diagnostics are local, cleaned and escaped, with only verified partial results', t => {
  const source = '/Users/runner/work/project/modules/atlas-backup/apple/AtlasBackupModule.swift:8:3: warning: ';
  const result = report(t, [
    source + '50% ::error:: example person@example.org ghp_example',
    source + 'directory /Users/privateUser/privateFolder and Bearer sampleValue',
    source + 'export BUILD_SETTING=doNotPrint',
    source + 'token: privateExample',
    'warning: example (in target \'AtlasStoreReview\' from project \'Pods\')',
    'Expo.swift:17:3: warning: unrelated AtlasStoreKitModule.swift:10',
    'Other.swift:5:4: error: unrelated',
    '::notice::untrusted',
  ], ['en-light', 'en-light', 'zh-dark', 'zh-dark-account', 'zh-light-plan', '::notice::untrusted']);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.lines.length, 6);
  assert.equal(result.lines[0], '::warning::AtlasBackupModule.swift:8:3: warning: 50%25 %3A%3Aerror%3A%3A example [email] [credential]');
  assert.ok(result.lines.slice(0, 5).every(line => line.startsWith('::warning::')));
  assert.equal(result.lines.at(-1), '::notice::Local Swift warnings 5, errors 0. Launches passed 2/4 (en-light, zh-dark). Screens passed 1/11 (zh-dark-account).');
  assert.doesNotMatch(result.stdout + result.stderr,
    /untrusted|unrelated|\/Users|privateFolder|project\/modules|example\.org|ghp_|sampleValue|doNotPrint|privateExample|::error::/);
});

test('only ten of each local diagnostic are annotated, all distinct messages still count and errors fail', t => {
  const warnings = Array.from({length: 13}, (_, i) => 'AppleSignInView.swift:1:2: warning: number ' + i);
  const errors = Array.from({length: 12}, (_, i) =>
    'AtlasStoreKitModule.swift:3:4: ' + (i % 2 ? 'fatal error' : 'error') + ': number ' + i);
  const result = report(t, [...warnings, warnings[0], ...errors, errors[0]], []);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Local Swift compilation failed/);
  assert.deepEqual(result.lines, [
    ...warnings.slice(0, 10).map(line => '::warning::' + line),
    ...errors.slice(0, 10).map(line => '::error::' + line),
    '::notice::Local Swift warnings 13, errors 12. Launches passed 0/4. Screens passed 0/11.',
  ]);
  for (const message of [...warnings, ...errors]) assert.ok(result.summary.includes(message));
});

test('one notice names all four launches and all eleven additional screens on success', t => {
  const launches = ['en-light', 'zh-light', 'en-dark', 'zh-dark'];
  const screens = ['en-light', 'zh-dark'].flatMap(run =>
    ['beijing', ...(run === 'en-light' ? ['beijing-scrolled', 'badaling'] : ['disneyland']), 'plan', 'trip', 'account'].map(screen => run + '-' + screen));
  const result = report(t, [], [...launches, ...screens], true);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.lines, ['::notice::Local Swift warnings 0, errors 0. Launches passed 4/4 (' +
    launches.join(', ') + '). Screens passed 11/11 (' + screens.join(', ') + ').']);
});
