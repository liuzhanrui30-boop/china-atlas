import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runChecks} from './quiet-browser.mjs';

test('browser failures retain every failed page and still run later widths in order', async () => {
  const visited = [];
  await assert.rejects(runChecks([
    ['390px', () => runChecks([
      ['First page', async () => { visited.push(1); throw Error('missing button'); }],
      ['Second page', async () => { visited.push(2); }],
      ['Third page', () => { visited.push(3); throw Error('clipped'); }],
    ])],
    ['768px', () => { visited.push(4); }],
    ['1366px', () => { visited.push(5); throw Error('bad title'); }],
  ]), error => {
    assert.ok(error instanceof AggregateError);
    assert.equal(error.errors.length, 2);
    assert.match(error.message, /390px.*First page.*missing button.*Third page.*clipped.*1366px.*bad title/s);
    return true;
  });
  assert.deepEqual(visited, [1, 2, 3, 4, 5]);
});
