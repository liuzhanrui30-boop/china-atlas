// Lossless signed coordinate deltas for the web map. Rebuild from the reviewed
// source with node deploy/pack-map.mjs whenever assets/map.json changes.
import {writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import map from '../assets/map.json' with {type:'json'};

// Encoded polyline, in the original units (tenths or hundredths of a pixel).
function delta(n) {
  let value = n < 0 ? -2*n-1 : 2*n, text = '';
  while (value >= 32) {
    text += String.fromCharCode(95 + (value & 31));
    value >>>= 5;
  }
  return text + String.fromCharCode(63 + value);
}

function pack(path) {
  const scale = /\.\d\d/.test(path) ? 100 : 10;
  const rings = path.split('Z').slice(0,-1).map(ring=>{
    let x = 0, y = 0, text = '';
    for (const [,a,b] of ring.matchAll(/[ML]([\d.]+),([\d.]+)/g)) {
      const u = Math.round(a*scale), v = Math.round(b*scale);
      text += delta(u-x)+delta(v-y);
      x = u;
      y = v;
    }
    return text;
  });
  return {scale,rings};
}

export function packMap() {
  const regions = Object.fromEntries(Object.entries(map.regions).map(([id,path])=>[id,pack(path)]));
  return {markers:map.markers,regions};
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  writeFileSync(new URL('../assets/discoverMap.json',import.meta.url),JSON.stringify(packMap())+'\n');
}
