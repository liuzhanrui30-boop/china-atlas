import {fit, limit, national, type Box} from './mapLayout';

export type Point = {x: number; y: number};
type Sample = Point & {span: number};
type Paint = (x: number, y: number, scale: number) => void;

/** The SVG and labels use the same top-left origin, even with asymmetric panel insets. */
export function transformBetween(from: Box, to: Box, width: number) {
  const unit = width / to[2];
  return [(from[0] - to[0]) * unit, (from[1] - to[1]) * unit, from[2] / to[2]] as const;
}

function sample([a, b]: Point[]): Sample {
  if (!b) return {...a!, span: 0};
  return {x: (a!.x + b.x) / 2, y: (a!.y + b.y) / 2, span: Math.max(5, Math.hypot(a!.x - b.x, a!.y - b.y))};
}

/** One transient camera per viewport. Only finish() hands a view back to React.
 * The layer retains its last transform until the layout effect installs the new artwork. */
export function mapMotion(width: number, height: number, paint: Paint, commit: (box: Box) => void) {
  const largest = fit(national, width, height)[2];
  let base = national, live = national;
  let frame: number | undefined, idle: ReturnType<typeof setTimeout> | undefined;
  let drag: {from: Box; start: Sample; last: Sample; time: number; vx: number; vy: number} | undefined;
  let moved = false, pinched = false, interrupted = false;
  const draw = () => { frame = undefined; paint(...transformBetween(base, live, width)); };
  function queue(next: Box) {
    // Further motion against an edge cannot reveal any new pixels.
    if (next.every((v, i) => v === live[i])) return;
    live = next;
    if (frame === undefined) frame = requestAnimationFrame(draw);
  }
  function stop() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    clearTimeout(idle);
    frame = undefined;
    idle = undefined;
    drag = undefined;
    moved = pinched = interrupted = false;
  }
  function finish(target = live) {
    stop();
    live = fit(target, width, height);
    // A fresh tuple also settles a gesture that returned exactly to its origin.
    commit([...target]);
  }
  function glide(target: Box, duration: number) {
    const from = live, to = fit(target, width, height);
    stop();
    if (!duration || !width || !height || typeof requestAnimationFrame !== 'function' ||
      from.every((v, i) => v === to[i])) return finish(target);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / duration);
      if (t >= 1) return finish(target);
      const eased = 1 - (1 - t) ** 3;
      live = from.map((v, i) => v + (to[i]! - v) * eased) as Box;
      draw();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  // Preserve the geographic point under the finger(s) as their midpoint moves.
  function anchored(from: Box, scale: number, anchor: Point, next: Point) {
    const w = scale === 1 ? from[2] : Math.max(largest / 16, Math.min(largest, from[2] * scale));
    const unit = from[2] / width;
    return limit([from[0] + anchor.x * unit - next.x * w / width,
      from[1] + anchor.y * unit - next.y * w / width, w, w * height / width]);
  }
  function begin(points: Point[]) {
    if (!width || !height || !points.length) return;
    // Rebase a pinch when another finger lands or lifts, without committing mid-gesture.
    if (!drag) {
      const running = frame !== undefined || idle !== undefined;
      stop();
      interrupted = running;
    }
    const start = sample(points);
    pinched ||= !!start.span;
    drag = {from: live, start, last: start, vx: 0, vy: 0, time: pinched ? 0 : performance.now()};
  }
  function move(points: Point[]) {
    if (!drag || !points.length) return false;
    const next = sample(points), {from, start, last} = drag;
    if (!!next.span !== !!start.span) { begin(points); return false; }
    if (!moved && !next.span && Math.hypot(next.x - start.x, next.y - start.y) <= 6) return false;
    // A pinch never coasts, even if one finger moves after the other lifts.
    if (!pinched) {
      const now = performance.now(), dt = Math.max(1, now - drag.time);
      const blend = Math.min(1, dt / 40);
      drag.vx += ((next.x - last.x) / dt - drag.vx) * blend;
      drag.vy += ((next.y - last.y) / dt - drag.vy) * blend;
      drag.time = now;
      drag.last = next;
    }
    const first = !moved;
    moved = true;
    queue(anchored(from, start.span ? start.span / next.span : 1, start, next));
    return first;
  }
  function end(reduced: boolean) {
    if (!drag) return;
    if (!moved) {
      if (interrupted) finish();
      else stop();
      return;
    }
    if (reduced || pinched) return finish();
    const {time, vx, vy} = drag;
    const speed = Math.hypot(vx, vy);
    if (performance.now() - time > 70 || speed < .12) return finish();
    const travel = Math.min(76, 105 / speed) * live[2] / width;
    glide(limit([live[0] - travel * vx, live[1] - travel * vy, live[2], live[3]]), 230);
  }
  function zoom(scale: number, anchor = {x: width / 2, y: height / 2}, wheel = false) {
    if (!width || !height || drag) return;
    if (idle === undefined) stop();
    const next = anchored(live, scale, anchor, anchor);
    const target = next[2] === largest && scale > 1 ? national : next;
    if (!wheel) return finish(target);
    queue(fit(target, width, height));
    clearTimeout(idle);
    idle = setTimeout(() => finish(target), 150);
  }
  return {begin, move, end, zoom, glide, stop,
    busy: () => !!drag || frame !== undefined || idle !== undefined,
    current: () => live,
    sync(box: Box) {
      base = box;
      if (!drag && frame === undefined && idle === undefined) live = box;
      paint(...transformBetween(base, live, width));
    },
  };
}
