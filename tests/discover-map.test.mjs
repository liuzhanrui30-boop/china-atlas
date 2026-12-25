import assert from 'node:assert/strict';
import {test} from 'node:test';
import {gzipSync} from 'node:zlib';
import original from '../assets/map.json' with {type:'json'};
import packed from '../assets/discoverMap.json' with {type:'json'};
import {packMap} from '../deploy/pack-map.mjs';
import {createRequire} from 'node:module';
const webMap=createRequire(import.meta.url)('../src/discoverGeography.web.ts').default;

test('the web map reproduces every reviewed path and marker before the first gesture',()=>{
  assert.equal(Object.keys(webMap.regions).length,34);
  assert.deepEqual(webMap.regions,original.regions);
  assert.deepEqual(webMap.markers,original.markers);
  assert.deepEqual(Object.keys(webMap.regions),Object.keys(original.regions));
});

test('the compact web geography is current and stays under 17 KB gzip',()=>{
  assert.deepEqual(packed,packMap(),'Regenerate with node deploy/pack-map.mjs');
  assert.ok(gzipSync(JSON.stringify(packed)).length<17000);
});
