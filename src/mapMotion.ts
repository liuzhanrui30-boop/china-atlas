import {fit, limit, national, type Box} from './mapLayout';

export type Point = {x: number; y: number};
type Sample = Point & {span: number};
type Paint = (x: number, y: number, scale: number) => void;
// A web release can prepare new artwork in interruptible React work.
// Until sync() installs it, the camera owns the cancellation callback.
type Commit = (box: Box, release: boolean) => void | (() => void);
// Give a second contact twelve frames at 60 Hz to take over the existing
// artwork. A 230 ms coast or a 560 ms focus already spans this interval.
const quietMs = 200;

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
export function mapMotion(width: number, height: number, paint: Paint, commit: Commit, web = false) {
  const largest = fit(national, width, height)[2];
  let base = national, live = national, shown = national;
  let frame: number | undefined, idle: ReturnType<typeof setTimeout> | undefined;
  let destination: Box | undefined;
  let cancelInstall: (() => void) | undefined;
  const waiting = new Set<() => void>();
  let detailTimer: ReturnType<typeof setTimeout> | undefined, detailAfter = 0;
  let drag: {from: Box; start: Sample; last: Sample; time: number; vx: number; vy: number} | undefined;
  let fingers: Point[] | undefined;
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
    // Arm the next frame before the next input batch. A move delivered
    // after callback selection is still visible to this frame's reader.
    frame = drag && (pinched || web) ? requestAnimationFrame(drawDrag) : undefined;
    // A lift can have a newer sample than the last picture. A second
    // press inherits that position but must not write it on contact.
    if (!moved) return;
    if (fingers) current();
    if (live !== shown && !same(live, shown)) present(live);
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
    cancelInstall?.();
    cancelInstall = undefined;
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (idle !== undefined) clearTimeout(idle);
    if (detailTimer !== undefined) clearTimeout(detailTimer);
    detailTimer = undefined;
    frame = undefined;
    destination = undefined;
    idle = undefined;
    wheel = undefined;
    fingers = undefined;
    drag = undefined;
    moved = pinched = interrupted = false;
  }
  function busy() { return !!drag || frame !== undefined || idle !== undefined || !!cancelInstall; }
  function whenStill(ready: () => void) {
    waiting.add(ready);
    notify();
    return () => { waiting.delete(ready); };
  }
  function notify() {
    if (!waiting.size || busy() || detailTimer !== undefined) return;
    const remaining = web ? detailAfter - performance.now() : 0;
    if (remaining > 0) {
      detailTimer = setTimeout(() => { detailTimer = undefined; notify(); }, remaining);
      return;
    }
    for (const ready of waiting) {
      waiting.delete(ready);
      ready();
    }
  }
  function finish(target: Box, cause: 'lift' | 'coast' | 'control' = 'control') {
    stop();
    live = fit(target, width, height);
    // Glides reach their exact endpoint even on a late frame. On lift
    // the final sample belongs to the settled view, never a stale drag frame.
    if (web && cause !== 'lift' && !same(live, shown)) present(live);
    const install = () => {
      frame = undefined;
      // A fresh tuple also settles a gesture that returned exactly to its origin.
      const cancel = commit([...target], cause !== 'control');
      if (cancel) cancelInstall = cancel;
      else notify();
    };
    // While the last transform is visible, a fresh press cancels the timer,
    // the selected frame or the concurrent render. Do not poll each frame.
    if (web && cause === 'lift') {
      idle = setTimeout(() => {
        idle = undefined;
        frame = requestAnimationFrame(install);
      }, quietMs);
    } else {
      // A late chunk should not cause another SVG paint directly after
      // the camera has installed the new view.
      if (web) detailAfter = performance.now() + quietMs;
      install();
    }
  }
  function glide(target: Box, duration: number, coast = false) {
    if (web && drag && !coast) return;
    if (duration && destination && same(destination, target)) return;
    const from = wheel ? shown : current(), to = fit(target, width, height);
    stop();
    if (!duration || !width || !height || typeof requestAnimationFrame !== 'function' ||
      from.every((v, i) => v === to[i])) return finish(target, coast ? 'lift' : 'control');
    destination = target;
    const start = performance.now();
    const tick = (now: number) => {
      frame = undefined;
      const t = Math.max(0, (now - start) / duration);
      if (t >= 1) return finish(target, coast ? 'coast' : 'control');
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
      const running = busy();
      if (wheel) live = shown;
      stop();
      interrupted = running;
    }
    const start = sample(points);
    pinched ||= !!start.span;
    drag = {from: current(), start, last: start, vx: 0, vy: 0, time: pinched ? 0 : performance.now()};
    if (pinched || web) frame ??= requestAnimationFrame(drawDrag);
  }
  function move(points: Point[]) {
    if (!drag || !points.length) return false;
    const {from, start, last} = drag;
    if (!!points[1] !== !!start.span) { begin(points); return false; }
    if (start.span) {
      const first = !moved;
      moved = true;
      // The input owner keeps both coordinates current, even when one
      // finger is stationary. No scheduling, geometry or writes per move.
      fingers = points;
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
    if (web) detailAfter = performance.now() + quietMs;
    if (!moved) {
      if (interrupted) finish(current(), 'lift');
      else { stop(); notify(); }
      return;
    }
    if (reduced || pinched) return finish(current(), 'lift');
    const {time, vx, vy} = drag;
    const speed = Math.hypot(vx, vy);
    if (performance.now() - time > 70 || speed < .12) return finish(current(), 'lift');
    const travel = Math.min(76, 105 / speed) * live[2] / width;
    glide(limit([live[0] - travel * vx, live[1] - travel * vy, live[2], live[3]]), 230, true);
  }
  // One outstanding deadline per burst. Don't cancel and create a timer on
  // every high-frequency trackpad sample.
  const wheelPause = web ? quietMs : 150;
  function settleWheel(delay: number) {
    const observed = wheel!.at;
    idle = setTimeout(() => {
      if (!wheel) return;
      const remaining = wheel.at + wheelPause - performance.now();
      if (wheel.at !== observed && remaining > 0) settleWheel(remaining);
      else finish(wheel.target);
    }, delay);
  }
  function zoom(scale: number, anchor = {x: width / 2, y: height / 2}, fromWheel = false, reduced = false) {
    if (!width || !height || drag) return;
    if (!wheel) stop();
    const next = anchored(live, scale, anchor, anchor);
    const target = next[2] === largest && scale > 1 ? national : next;
    if (!fromWheel) return finish(target);
    wheel = {at: performance.now(), from: shown, target, reduced};
    queue(fit(target, width, height), drawWheel);
    if (idle === undefined) settleWheel(wheelPause);
  }
  return {begin, move, end, zoom, glide, stop, busy, whenStill,
    dragging: () => !!drag,
    current,
    sync(box: Box) {
      base = box;
      const installed = !!cancelInstall;
      cancelInstall = undefined;
      if (!drag && frame === undefined && idle === undefined) live = box;
      present(wheel ? shown : current());
      if (installed) notify();
    },
  };
}

// React rechecks the selected snapshot before committing concurrent work.
// A new gesture invalidates the pending read, even after rendering began.
// The displayed value stays stable until the accepted layout effect runs.
export function mapSnapshot<T>(initial: T) {
  let value = initial;
  let pending: object | undefined;
  const listeners = new Set<() => void>();
  return {
    read: () => value,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    publish(next: T) {
      pending = undefined;
      if (value === next) return;
      value = next;
      for (const listener of listeners) listener();
    },
    prepare(next: T) {
      const ticket = pending = {};
      return {
        read: () => pending === ticket ? next : value,
        cancel() { if (pending === ticket) pending = undefined; },
        accept() {
          if (pending !== ticket) return;
          value = next;
          pending = undefined;
        },
      };
    },
  };
}
