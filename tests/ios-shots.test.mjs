import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {existsSync, linkSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync,
  symlinkSync, truncateSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {test} from 'node:test';

const require = createRequire(import.meta.url);
const yaml = createRequire(require.resolve('expo/package.json'))('js-yaml');
const workflows = readdirSync('.github/workflows').filter(name => /\.ya?ml$/.test(name)).map(name => {
  const text = readFileSync(join('.github/workflows', name), 'utf8');
  return {file: name, text, ...yaml.load(text)};
});
const ios = workflows.find(file => file.file === 'ios.yml');
const {simulator, screenshots} = ios.jobs;
const [reserve, download, prepare, replace] = screenshots.steps;
const bash = process.platform === 'win32'
  ? resolve(dirname(execFileSync('where.exe', ['git.exe'], {encoding: 'utf8'}).split(/\r?\n/)[0]), '../bin/bash.exe')
  : 'bash';
const guests = ['en-light', 'zh-light', 'en-dark', 'zh-dark'];
const pictures = guests.flatMap(run => [run, ...(['en-light', 'zh-dark'].includes(run)
  ? ['beijing', ...(run === 'en-light' ? ['beijing-scrolled', 'badaling'] : ['disneyland']), 'plan', 'trip', 'account'].map(screen => run + '-' + screen) : [])]).map(name => name + '.png');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

test('only the isolated screenshot job can write, after the exact source branch succeeds', () => {
  const writers = [], pushes = [];
  for (const file of workflows) {
    assert.deepEqual(file.permissions, {contents: 'read'});
    assert.deepEqual(file.on.push.branches, file === ios ? ['codex/**'] : ['source', 'codex/**']);
    for (const job of Object.values(file.jobs)) {
      if (job.permissions?.contents === 'write') writers.push(job);
      if (job.uses) assert.match(job.uses, /^actions\//);
      for (const step of job.steps) if (step.uses) assert.match(step.uses, /^actions\/[\w-]+@v\d+$/);
    }
    const commands = file.text.replace(/\\\r?\n\s*/g, ' ').split('\n');
    pushes.push(...commands.filter(line => /\bgit\b.*\bpush\b/.test(line)).map(line => line.trim()));
  }
  assert.deepEqual(writers, [screenshots]);
  assert.deepEqual(pushes, ['git push --force "$GITHUB_SERVER_URL/$GITHUB_REPOSITORY.git" HEAD:refs/heads/ios-shots']);
  assert.deepEqual(screenshots.permissions, {contents: 'write'});
  assert.equal(screenshots.needs, 'simulator');
  assert.equal(screenshots.if, "needs.simulator.result == 'success' && github.ref == 'refs/heads/codex/round-1.0' && " +
    "needs.simulator.outputs.exact_source == 'true' && (github.event_name == 'push' || github.event_name == 'workflow_dispatch')");
  assert.equal(screenshots['runs-on'], 'ubuntu-latest');
  assert.equal(screenshots['timeout-minutes'], 5);
  assert.deepEqual(screenshots.concurrency, {group: 'ios-shots', 'cancel-in-progress': false});
  assert.equal(screenshots.steps.length, 4);
  assert.deepEqual(screenshots.steps.filter(step => step.uses), [download]);
  assert.deepEqual(download, {uses: 'actions/download-artifact@v8',
    with: {name: 'ios-simulator', path: '${{ runner.temp }}/ios-input'}});
  assert.equal(download.with.name, simulator.steps.find(step => step.uses?.startsWith('actions/upload-artifact@')).with.name);
  assert.deepEqual(replace.env, {PUSH_TOKEN: '${{ github.token }}'});
  assert.equal(ios.text.match(/github\.token/g)?.length, 1);
  assert.match(replace.run, /GIT_CONFIG_KEY_0=http\.extraHeader/);
  assert.equal(replace.if, undefined, 'a failed validation must stop the job');
  for (const step of [reserve, prepare, replace]) {
    assert.equal(step['continue-on-error'], undefined);
    assert.equal(step.shell, 'bash');
    assert.match(step.run, /^set -euo pipefail\n/);
    assert.doesNotMatch(step.run, /\$\{\{|--(?:all|tags|mirror|delete)\b|set\s+-\w*x|xtrace|git\s+(?:checkout|clone|config)|GITHUB_WORKSPACE/);
  }
});

// Run the workflow's unmodified shell in disposable directories. Never inherit
// a real token, Git directory, credentials, hooks or network transport.
function sandbox(t) {
  mkdirSync('dist', {recursive: true});
  const root = mkdtempSync(resolve('dist', 'ios-shots-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const env = {PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, HOME: root,
    ...screenshots.env, GIT_CEILING_DIRECTORIES: root, GIT_ALLOW_PROTOCOL: 'file',
    RUNNER_TEMP: '.', GITHUB_SERVER_URL: '../..', GITHUB_REPOSITORY: 'origin',
    GITHUB_REF: 'refs/heads/codex/round-1.0', GITHUB_EVENT_NAME: 'push', GITHUB_SHA: 'a'.repeat(40)};
  function run(step, cwd, extra = {}, success = true) {
    const result = spawnSync(bash, ['--noprofile', '--norc'], {
      cwd, env: {...env, ...extra}, input: step.run, encoding: 'utf8',
    });
    assert.ifError(result.error);
    assert.equal(result.status, success ? 0 : 1, result.stdout + result.stderr);
    return result.stdout + result.stderr;
  }
  function downloadToEmpty() {
    const cwd = mkdtempSync(join(root, 'run-'));
    run(reserve, cwd);
    const input = join(cwd, 'ios-input'), screens = join(input, 'screens');
    assert.deepEqual(readdirSync(input), []);
    mkdirSync(screens);
    return {cwd, input, screens};
  }
  return {root, run, downloadToEmpty, env};
}

test('the read-only source check is case-sensitive even for a manual run', t => {
  const {root, run} = sandbox(t);
  const gate = simulator.steps.find(step => step.id === 'source');
  assert.equal(simulator.outputs.exact_source, '${{ steps.source.outputs.allowed }}');
  for (const ref of ['refs/heads/codex/ROUND-1.0', 'refs/heads/codex/round-1.0-test', 'refs/pull/1/merge',
    'refs/heads/ios-shots', 'refs/heads/codex/round-1.0']) {
    const output = join(root, 'result');
    writeFileSync(output, '');
    run(gate, root, {GITHUB_OUTPUT: 'result', GITHUB_REF: ref, GITHUB_EVENT_NAME: 'workflow_dispatch'});
    assert.equal(readFileSync(output, 'utf8').trim(), ref === 'refs/heads/codex/round-1.0' ? 'allowed=true' : '');
  }
});

test('empty, invalid, oversized, excessive and linked screenshots fail before creating a commit', t => {
  const {downloadToEmpty, run} = sandbox(t);
  assert.equal(new Set(pictures).size, 15);
  for (const kind of ['empty', 'incomplete', 'substitution', 'signature', 'size', 'count', 'hardlink', 'symlink']) {
    const {cwd, input, screens} = downloadToEmpty();
    const file = join(screens, 'en-light.png');
    writeFileSync(join(input, 'en-light.png'), png);
    writeFileSync(join(screens, 'failure-en-light.png'), png);
    writeFileSync(join(screens, 'splash-dark.png'), png);
    if (kind !== 'empty' && kind !== 'count') {
      for (const name of pictures.slice(1)) writeFileSync(join(screens, name), png);
    }
    if (kind === 'substitution') writeFileSync(join(screens, 'zh-dark-badaling.png'), png);
    if (kind === 'signature') writeFileSync(file, 'not a PNG');
    if (kind === 'size') { writeFileSync(file, png); truncateSync(file, 6 * 1024 * 1024 + 1); }
    if (kind === 'count') for (const name of [...pictures, 'en-dark-trip.png']) writeFileSync(join(screens, name), png);
    if (kind === 'hardlink') linkSync(join(input, 'en-light.png'), file);
    if (kind === 'symlink') {
      if (process.platform === 'win32') symlinkSync(mkdtempSync(join(cwd, 'target-')), file, 'junction');
      else symlinkSync(join(input, 'en-light.png'), file);
    }
    const output = run(prepare, cwd, {}, false);
    const reason = ['empty','incomplete','count'].includes(kind) ? /Expected exactly 15 screenshots/
      : kind === 'substitution' ? /Unexpected screenshot name/
      : kind === 'signature' ? /Invalid PNG signature/ : /Invalid screenshot file/;
    assert.match(output, reason, kind);
    assert.ok(!existsSync(join(cwd, 'ios-pictures', '.git')));
  }
  const pattern = prepare.run.match(/const allowed = \/(.*)\/;/)[1];
  const allowed = new RegExp(pattern);
  for (const name of pictures) assert.match(name, allowed);
  for (const name of ['failure-en-light.png', 'splash-light.png', '../en-dark.png', 'sub/../zh-light.png',
    'zh-dark-badaling.png', 'en-light-disneyland.png', 'en-dark-trip.png', 'zh-light-account.png', 'zh-dark-beijing-scrolled.png', 'en-light..png', 'en-light.png\n', 'zh-dark.png.exe', 'en-light/zh-dark.png']) assert.doesNotMatch(name, allowed);
});

test('two offline replacements leave the other refs intact and only one parentless PNG snapshot', t => {
  const {root, env, run, downloadToEmpty} = sandbox(t);
  const git = (...args) => execFileSync('git', ['--git-dir=origin.git', ...args], {cwd: root, env, input: '', encoding: 'utf8'}).trim();
  execFileSync('git', ['init', '--bare', '--quiet', '--template=', '--initial-branch=main', 'origin.git'], {cwd: root, env});
  const tree = git('mktree');
  const imageHash = input => execFileSync('git', ['--git-dir=origin.git', 'hash-object', '--stdin'],
    {cwd: root, env, input, encoding: 'utf8'}).trim();
  for (const branch of ['main', 'codex/round-1.0']) {
    const id = git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.org', 'commit-tree', tree, '-m', branch);
    git('update-ref', 'refs/heads/' + branch, id);
  }
  const refs = () => git('show-ref').split('\n').map(line => line.split(' '));
  const before = refs(), ref = 'refs/heads/ios-shots';
  assert.deepEqual(before.map(([, name]) => name).sort(), ['refs/heads/codex/round-1.0', 'refs/heads/main']);
  let last;
  for (const [hash, image] of [['a', png], ['b', readFileSync('assets/mark.png')]]) {
    const names = pictures, blob = imageHash(image);
    const {cwd, input, screens} = downloadToEmpty();
    for (const name of [...names, 'failure-en-light.png', 'splash-dark.png']) writeFileSync(join(screens, name), image);
    writeFileSync(join(input, 'build.log'), 'private');
    writeFileSync(join(screens, 'README.md'), 'excluded');
    writeFileSync(join(input, 'en-dark.png'), png);
    run(prepare, cwd, {GITHUB_SHA: hash.repeat(40)});
    const output = run(replace, cwd, {PUSH_TOKEN: 'offline-fixture'});
    const config = readFileSync(join(cwd, 'ios-pictures', '.git', 'config'), 'utf8');
    assert.doesNotMatch(config + output, /offline-fixture|extraheader|authorization: basic/i);
    assert.ok(!(config + output).includes(Buffer.from('x-access-token:offline-fixture').toString('base64')));
    assert.deepEqual(refs().filter(([, name]) => name !== ref), before);
    const tip = git('rev-parse', ref);
    assert.notEqual(tip, last);
    assert.equal(git('rev-list', '--parents', ref), tip);
    assert.equal(git('show', '-s', '--format=%an <%ae> %s', ref),
      'github-actions[bot] <41898282+github-actions[bot]@users.noreply.github.com> iPhone screenshots for ' + hash.repeat(12));
    assert.deepEqual(git('ls-tree', '-r', ref).split('\n'), [...names].sort().map(name => '100644 blob ' + blob + '\t' + name));
    last = tip;
  }
});
