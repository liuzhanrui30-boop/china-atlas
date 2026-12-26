import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {test} from 'node:test';
import manifest from '../package.json' with {type:'json'};

test('browser scripts link their complete static imports with the runner in package.json', () => {
  const entries = {node: [], tsx: []};
  for (const [name, command] of Object.entries(manifest.scripts)) {
    const [runner, file] = command.split(/\s+/);
    if (!name.startsWith('test:') && !file?.startsWith('tests/')) continue;
    assert.ok(Object.hasOwn(entries, runner) && file?.startsWith('tests/'), 'Check the runner for ' + name);
    entries[runner].push(file);
  }

  for (const [runner, files] of Object.entries(entries)) {
    assert.ok(files.length, 'No suites found for ' + runner);
    // Use a fresh process so the unit runner's tsx loader cannot help plain Node.
    // ESM links the entire graph before evaluating the first import. End the
    // child there, before a suite can start Chrome, a server or the Pages export.
    const source = ['import "data:text/javascript,process.exit(0)";',
      ...files.map(file => 'import ' + JSON.stringify('./' + file) + ';')].join('\n');
    const args = runner === 'tsx' ? ['node_modules/tsx/dist/cli.mjs'] : [];
    const result = spawnSync(process.execPath, [...args, '--input-type=module', '--eval', source], {encoding:'utf8'});
    assert.ifError(result.error);
    assert.equal(result.status, 0, runner + ' ' + files.join(', ') + '\n' + result.stderr);
  }
});
