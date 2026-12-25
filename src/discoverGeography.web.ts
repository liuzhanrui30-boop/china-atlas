import packed from '../assets/discoverMap.json';

// Decode once, before the first map render. The SVG paths, hit testing and
// region bounds use the same coordinates at every zoom and never swap data.
function unpack({scale, rings}: {scale: number; rings: string[]}) {
  const coordinate = (n: number) => scale === 100 ? (n / scale).toFixed(2) : String(n / scale);
  return rings.map(ring => {
    let i = 0, x = 0, y = 0, path = '';
    function next() {
      let value = 0, shift = 0, part;
      do {
        part = ring.charCodeAt(i++) - 63;
        value |= (part & 31) << shift;
        shift += 5;
      } while (part >= 32);
      return value & 1 ? ~(value >>> 1) : value >>> 1;
    }
    while (i < ring.length) {
      x += next();
      y += next();
      path += (path ? 'L' : 'M') + coordinate(x) + ',' + coordinate(y);
    }
    return path + 'Z';
  }).join('');
}

const regions = Object.fromEntries(Object.entries(packed.regions).map(([id, data]) => [id, unpack(data)]));
export default {markers:packed.markers, regions};
