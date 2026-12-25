import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, readdirSync, rmdirSync, unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {appLinks, writeAppLinks} from '../deploy/app-links.cjs';

const team = {appleTeamId:'ABC123DE45'};

test('the Apple association file and iOS entitlement cover only public guides on this host', t => {
  mkdirSync('dist', {recursive:true});
  const output = mkdtempSync('dist/apple-links-');
  const folder = join(output, '.well-known');
  const file = join(folder, 'apple-app-site-association');
  t.after(() => {
    unlinkSync(file);
    rmdirSync(folder);
    rmdirSync(output);
  });
  for (const base of ['', '/', '/china-atlas', '/china-atlas/']) {
    const web = 'https://atlas.example.org' + base;
    writeAppLinks(output, web, team);
    assert.deepEqual(readdirSync(folder), ['apple-app-site-association']);
    const prefix = base.length > 1 ? '/china-atlas' : '';
    const expected = {applinks:{apps:[], details:[{
      appID:'ABC123DE45.app.chinaatlas.travel',
      paths:['city','route','journey'].map(kind => prefix + '/guides/' + kind + '/*'),
    }]}};
    assert.deepEqual(JSON.parse(readFileSync(file, 'utf8')), expected);
    assert.deepEqual(appLinks(web, team).platforms, {ios:{associatedDomains:['applinks:atlas.example.org']}});
  }
});

test('no sample team is enabled and a malformed team ID cannot publish an association', () => {
  const web = 'https://atlas.example.org/travel';
  assert.deepEqual(appLinks(web, {appleTeamId:''}), {files:{},platforms:{}});
  for (const appleTeamId of ['abc123de45','ABC123DE4','ABC123DE456','ABC123DE4*'])
    assert.throws(() => appLinks(web, {appleTeamId}), /team ID/);
});
