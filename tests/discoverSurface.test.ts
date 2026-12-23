import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {basename} from 'node:path';
import {test} from 'node:test';

test('backdrop blur is reserved for fixed search and tab bars across all pages', () => {
  const files = ['App.tsx', ...readdirSync('src').filter(f => /\.tsx?$/.test(f)).map(f => 'src/' + f)];
  const glass: string[] = [];
  for (const file of files) {
    const code = readFileSync(file, 'utf8');
    for (const [call] of code.matchAll(/\bmark\([^)]*['"]glass['"][^)]*\)/g)) {
      glass.push(basename(file) + ' ' + call);
    }
    if (file !== 'src/motion.ts') assert.doesNotMatch(code, /backdrop-?filter/i, file);
  }
  assert.deepEqual(glass.sort(), ["Explore.tsx mark('glass', 'search')", "Shell.tsx mark('glass', 'tabbar')"]);
});

test('deferred Discover covers use the existing city, route and saved regional photos', () => {
  const loader = createRequire(import.meta.url);
  const extensions = ['.jpg', '.png', '.mp4'];
  const before = extensions.map(ext => loader.extensions[ext]);
  try {
    for (const ext of extensions) loader.extensions[ext] = (module, file) => { module.exports = file; };
    const {coverSource} = loader('../src/discoverMedia') as typeof import('../src/discoverMedia');
    const {images} = loader('../src/regionMedia') as typeof import('../src/regionMedia');
    const {cityPhotos} = loader('../src/cityPhotos') as typeof import('../src/cityPhotos');
    const {templates} = loader('../src/planner') as typeof import('../src/planner');
    const {routeCover} = loader('../src/routeCover') as typeof import('../src/routeCover');
    for (const route of templates.slice(0, 6)) {
      const photo = coverSource({route});
      assert.ok(photo);
      assert.equal(photo, routeCover(route));
    }
    assert.equal(basename(String(coverSource({route: templates[0]!}))), 'great-wall.jpg');
    assert.equal(coverSource({city: 'beijing'}), cityPhotos.beijing);
    assert.equal(coverSource({region: 'yn'}), images.yn0!.source);
    assert.equal(coverSource({region: 'yn', photo: 2}), images.yn2!.source);
  } finally {
    extensions.forEach((ext, i) => {
      if (before[i]) loader.extensions[ext] = before[i]!;
      else delete loader.extensions[ext];
    });
  }
});
