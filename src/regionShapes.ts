import geography from './discoverGeography';

type Shape = {box: [number, number, number, number]; middle: [number, number]};
const shapes = new Map<string, Shape>();
function shape(id: string): Shape {
  let found = shapes.get(id);
  if (!found) {
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity, largest = 0;
    let middle: [number, number] = [0, 0];
    for (const ring of (geography.regions as Record<string, string>)[id]!.split('Z')) {
      const points = [...ring.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map(([, x, y]) => [Number(x), Number(y)] as const);
      if (!points.length) continue;
      const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
      const l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
      left = Math.min(left, l); right = Math.max(right, r); top = Math.min(top, t); bottom = Math.max(bottom, b);
      if ((r - l) * (b - t) >= largest) { largest = (r - l) * (b - t); middle = [(l + r) / 2, (t + b) / 2]; }
    }
    found = {box: [left, top, right - left, bottom - top], middle};
    shapes.set(id, found);
  }
  return found;
}
export const regionBox = (id: string) => shape(id).box;

const reach = 22, fingertip = 38;
/** Regions a finger could have meant: the one below it, plus any that are too small to hit. */
export function nearbyRegions(hit: string, x: number, y: number, scale: number): string[] {
  const small = Object.keys(geography.regions).flatMap(id => {
    const {box: [, , w, h], middle} = shape(id);
    const distance = Math.hypot(middle[0] - x, middle[1] - y) * scale;
    return Math.max(w, h) * scale < fingertip && distance <= reach ? [{id, distance, size: Math.max(w, h) * scale}] : [];
  }).sort((a, b) => a.distance - b.distance);
  if (!small.length) return [hit];
  // A direct hit on something reasonably large needs no question.
  if (small[0]!.id === hit && small[0]!.size >= 24 && (small[1]?.distance ?? reach) > 12) return [hit];
  return [...new Set([...small.map(item => item.id), hit])].slice(0, 4);
}
