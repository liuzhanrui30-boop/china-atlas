import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {basename} from 'node:path';
import {test} from 'node:test';

const files = ['App.tsx', 'index.ts', ...readdirSync('src', {recursive: true, encoding: 'utf8'})
  .filter(f => /\.(?:[jt]sx?|css)$/.test(f)).map(f => 'src/' + f)];

test('all pages and fixed bars are free of live blur and glass marks', () => {
  for (const file of files) {
    const code = readFileSync(file, 'utf8');
    assert.doesNotMatch(code, /backdrop-?filter|\bBlurView\b|\bblur\(\s*[.\d]|data-glass\b|\bmark\([^)]*['"]glass['"]/i, file);
  }
  assert.match(readFileSync('src/Explore.tsx', 'utf8'), /search: \{[^}]*backgroundColor: palette\.(?:bar|glassSolid)\b/);
  assert.match(readFileSync('src/Shell.tsx', 'utf8'), /tabBar: \{[^}]*backgroundColor: palette\.(?:bar|glassSolid)\b/);
});

test('only the map layer requests promotion and touching a marker cannot animate its size', () => {
  const promoted = files.flatMap(file => [...readFileSync(file, 'utf8').matchAll(/will-?change/gi)].map(() => file));
  assert.deepEqual(promoted, ['src/AtlasMap.tsx']);
  const map = readFileSync('src/AtlasMap.tsx', 'utf8');
  assert.match(map, /data-map-layer[^>]*willChange:\s*['"]transform['"]/);
  assert.match(map, /<button[^>]*data-marker[^>]*data-still/);
  assert.match(readFileSync('src/motion.ts', 'utf8'), /button:active:not\([^)]*\[data-still\]/);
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
