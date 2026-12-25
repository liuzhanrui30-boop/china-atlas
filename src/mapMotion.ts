import {fit, limit, national, type Box} from './mapLayout';

export type Point = {x: number; y: number};
type Sample = Point & {span: number};
type Paint = (x: number, y: number, scale: number) => void;

function same(a: Box, b: Box) {
  return a[0] === b[0] && a[1] === b[1] && a[2] === b[2] && a[3] === b[3];
}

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
  let base = national, live = national, shown = national;
  let frame: number | undefined, idle: ReturnType<typeof setTimeout> | undefined;
  let drag: {from: Box; start: Sample; last: Sample; time: number; vx: number; vy: number} | undefined;
  let fingers: Point[] | undefined;
  let pendingPointer: number | undefined;
  let wheel: {at: number; from: Box; target: Box; reduced: boolean} | undefined;
  let moved = false, pinched = false, interrupted = false;
  // Rebase, release and unmount can all precede a pending frame.
  function current() {
    if (fingers && drag) {
      const next = sample(fingers);
      const box = anchored(drag.from, drag.start.span / next.span, drag.start, next);
      live = same(box, shown) ? shown : box;
      fingers = undefined;
    }
    return live;
  }
  function present(box: Box) {
    shown = box;
    paint(...transformBetween(base, box, width));
  }
  function drawDrag() {
    frame = undefined;
    if (fingers) current();
    if (live !== shown) present(live);
  }
  function drawWheel(now: number) {
    frame = undefined;
    const target = live;
    if (same(target, shown)) return;
    if (wheel && !wheel.reduced && now < wheel.at + 64) {
      // Follow sparse wheel ticks between deliveries. Accumulate input on
      // the exact camera, never on the intermediate picture.
      const {from, at} = wheel;
      const remaining = 1 - Math.max(0, now - at) / 64;
      const fraction = 1 - .75 * remaining ** 2;
      present(target.map((v, i) => from[i]! + (v - from[i]!) * fraction) as Box);
      frame = requestAnimationFrame(drawWheel);
    } else present(target);
  }
  function queue(next: Box, draw: (now: number) => void) {
    // Further motion against an edge cannot reveal any new pixels.
    if (same(next, live)) return;
    live = next;
    if (frame === undefined) frame = requestAnimationFrame(draw);
  }
  function stop() {
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (idle !== undefined) clearTimeout(idle);
    frame = undefined;
    idle = undefined;
    wheel = undefined;
    fingers = undefined;
    drag = undefined;
    moved = pinched = interrupted = false;
  }
  function finish(target = current()) {
    stop();
    live = fit(target, width, height);
    // A fresh tuple also settles a gesture that returned exactly to its origin.
    commit([...target]);
  }
  function glide(target: Box, duration: number) {
    const from = wheel ? shown : current(), to = fit(target, width, height);
    stop();
    if (!duration || !width || !height || typeof requestAnimationFrame !== 'function' ||
      from.every((v, i) => v === to[i])) return finish(target);
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.max(0, (now - start) / duration);
      if (t >= 1) return finish(target);
      const eased = 1 - (1 - t) ** 3;
      live = from.map((v, i) => v + (to[i]! - v) * eased) as Box;
      present(live);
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
      if (wheel) live = shown;
      stop();
      interrupted = running;
    }
    const start = sample(points);
    pinched ||= !!start.span;
    drag = {from: current(), start, last: start, vx: 0, vy: 0, time: pinched ? 0 : performance.now()};
  }
  function move(points: Point[], pointerId?: number) {
    if (!drag || !points.length) return false;
    const {from, start, last} = drag;
    if (!!points[1] !== !!start.span) { begin(points); return false; }
    if (start.span) {
      const first = !moved;
      moved = true;
      // A completed web pair can update the layer now, even if the browser
      // has already selected this frame's animation callbacks. A stationary
      // finger or a native sample still gets the next frame without waiting
      // for a partner. Never pair two moves from the same pointer.
      const paired = fingers && pointerId !== undefined && pendingPointer !== undefined && pendingPointer !== pointerId;
      fingers = points;
      pendingPointer = pointerId;
      if (paired) {
        if (frame !== undefined) cancelAnimationFrame(frame);
        drawDrag();
      } else frame ??= requestAnimationFrame(drawDrag);
      return first;
    }
    const next = sample(points);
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
    queue(anchored(from, 1, start, next), drawDrag);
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
  // One outstanding deadline per burst. Don't cancel and create a timer on
  // every high-frequency trackpad sample.
  function settleWheel(delay: number) {
    const observed = wheel!.at;
    idle = setTimeout(() => {
      if (!wheel) return;
      const remaining = wheel.at + 150 - performance.now();
      if (wheel.at !== observed && remaining > 0) settleWheel(remaining);
      else finish(wheel.target);
    }, delay);
  }
  function zoom(scale: number, anchor = {x: width / 2, y: height / 2}, fromWheel = false, reduced = false) {
    if (!width || !height || drag) return;
    if (idle === undefined) stop();
    const next = anchored(live, scale, anchor, anchor);
    const target = next[2] === largest && scale > 1 ? national : next;
    if (!fromWheel) return finish(target);
    wheel = {at: performance.now(), from: shown, target, reduced};
    queue(fit(target, width, height), drawWheel);
    if (idle === undefined) settleWheel(150);
  }
  return {begin, move, end, zoom, glide, stop,
    busy: () => !!drag || frame !== undefined || idle !== undefined,
    current,
    sync(box: Box) {
      base = box;
      if (!drag && frame === undefined && idle === undefined) live = box;
      present(wheel ? shown : current());
    },
  };
}
