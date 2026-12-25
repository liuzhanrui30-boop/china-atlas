// Both the gate and the profiler replay the entire sequence, including the
// intervening gestures that set the camera, panel and route for the next one.
import {existsSync, readFileSync, statSync} from 'node:fs';
import {resolve, sep} from 'node:path';
import {setImmediate} from 'node:timers/promises';
import config from '../src/publicConfig.json' with {type: 'json'};
import {panPixels} from './smooth-trace.mjs';

export const root = new URL(config.web + '/');
export const cpuRate = 4, dragMs = 1500, dx = 143, dy = 92;
const deviceScaleFactor = 3;

export function pagesBuild(dir) {
  dir = resolve(dir);
  const fileFor = url => {
    if (!url.href.startsWith(root.href)) return;
    const path = resolve(dir, decodeURIComponent(url.pathname.slice(root.pathname.length)));
    if ((path !== dir && !path.startsWith(dir + sep)) || !existsSync(path)) return;
    return statSync(path).isDirectory() ? resolve(path, 'index.html') : path;
  };
  const html = readFileSync(resolve(dir, 'index.html'), 'utf8');
  const entry = html.match(/id="atlas-shell" src="([^"]+)"/)?.[1] ?? html.match(/<script[^>]+src="([^"]*\/index-[^"]+\.js)"/)?.[1];
  if (!entry) throw Error('Expected a Pages export in ' + dir);
  const first = readFileSync(fileFor(new URL(entry, root)));
  return {fileFor, entry: new URL(entry, root), first};
}

// Chrome 159 on the review PC delivers one CSS pixel for three CDP wheel
// units at 3x. Establish units on the initial blank document, independent
// of the app and its zoom result. Keep the gate's CSS distance unchanged.
export async function wheelUnits(page) {
  await page.setContent('<meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;height:100vh"></body>');
  await page.evaluate(() => {
    addEventListener('wheel', e => { e.preventDefault(); window.probeDelta = e.deltaY; }, {once: true, passive: false});
  });
  await page.mouse.move(190, 165);
  await page.mouse.wheel(0, 90);
  const delta = await (await page.waitForFunction(() => window.probeDelta)).jsonValue();
  await page.mouse.move(0, 0);
  const units = [1, deviceScaleFactor].find(n => Math.abs(delta * n - 90) < .01);
  if (!units) throw Error('Unexpected wheel calibration on blank document: ' + delta);
  return units;
}

export async function openScene(browser, fileFor, check, prepare) {
  const page = await browser.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor, hasTouch: true,
    isMobile: true, locale: 'en-US', colorScheme: 'light', serviceWorkers: 'block'});
  page.setDefaultTimeout(10000);
  const wheelScale = await wheelUnits(page);
  page.on('pageerror', error => check(false, error.message));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    check(!/\/(?:GuideGallery-[^/]+\.js|assets\/guides\/)/i.test(path), 'Discover requested the guide gallery: ' + path);
  });
  await page.route('**/*', route => {
    const request = route.request(), path = fileFor(new URL(request.url()));
    return path && request.method() === 'GET' ? route.fulfill({path}) : route.abort();
  });
  const session = await page.context().newCDPSession(page);
  await prepare?.(page, session);
  await session.send('Emulation.setCPUThrottlingRate', {rate: cpuRate});
  await page.goto(root.href);
  await page.getByTestId('atlas-ready').waitFor();
  const panel = page.locator('[data-detents]'), rail = page.locator('[data-snap]').first();
  const route = rail.locator('[data-photo-card]').first();
  const city = page.locator('[data-photo-card]:has([aria-label="Save Beijing"])').first();
  const map = page.locator('svg:has(path[role=button])').first();
  const view = () => map.getAttribute('viewBox');
  const top = () => panel.evaluate(el => el.scrollTop);
  const left = locator => locator.evaluate(el => el.scrollLeft);
  await route.waitFor();
  await map.waitFor();
  await page.waitForTimeout(1500);
  const cities = await city.evaluateHandle(card => {
    let el = card.parentElement;
    while (el && !/auto|scroll/.test(getComputedStyle(el).overflowX)) el = el.parentElement;
    if (!el) throw Error('Missing city rail');
    return el;
  });
  return {page, session, panel, rail, route, city, map, view, top, left, cities, wheelScale};
}

// Absolute deadlines avoid the Windows timer quantum. Don't serialize on
// Chrome's acknowledgements or the slowest device will get the least input.
async function paced(count, offset, dispatch, now = () => performance.now(), pause = setImmediate, sentAt) {
  const start = now(), pending = [];
  for (let i = 0; i < count; i++) {
    const target = start + offset(i);
    let time = now();
    while (time < target) { await pause(); time = now(); }
    if (sentAt) sentAt.push(Math.round((time - start) * 100) / 100);
    pending.push(dispatch(i));
  }
  const elapsed = now() - start;
  await Promise.all(pending);
  return {sentMoves: count, sentMovesPerSecond: count * 1000 / elapsed};
}

// The old 36 ticks yielded exactly 36 presentations. Model a trackpad
// at ~16 ms while keeping both its 180 px travel and first-to-last span.
export const trackpad = {samples: 72, spanMs: 35 * 1000 / 30, pixels: 180};
export async function sendWheel(page, now, pause, wheelScale = 1) {
  const {samples, spanMs, pixels} = trackpad;
  const sent = await paced(samples, i => i * spanMs / (samples - 1), () => page.mouse.wheel(0, wheelScale * pixels / samples), now, pause);
  return {...sent, input: 'trackpad', intervalMs: spanMs / (samples - 1), pixels, wheelScale};
}

async function sendPath(session, points, duration, mouse) {
  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', {type, touchPoints});
  const mouseEvent = (type, [{x, y}]) => session.send('Input.dispatchMouseEvent', {
    type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
  });
  const initial = points(0);
  const pairTimesMs = initial.length === 2 ? [] : undefined;
  const press = pairTimesMs ? performance.now() : undefined;
  if (mouse) await mouseEvent('mousePressed', initial);
  else await touch('touchStart', initial);
  const startAckMs = press === undefined ? undefined : Math.round((performance.now() - press) * 100) / 100;
  const steps = Math.ceil(duration * .1);
  const sent = await paced(steps, i => duration * (i + 1) / steps, i => {
    const at = points((i + 1) / steps);
    return mouse ? mouseEvent('mouseMoved', at) : touch('touchMove', at);
  }, undefined, undefined, pairTimesMs);
  if (mouse) await mouseEvent('mouseReleased', points(1));
  else await touch('touchEnd', []);
  return pairTimesMs ? {...sent, startAckMs, pairTimesMs} : sent;
}

// All three pinch measurements use the same CDP session, two contacts,
// press acknowledgement, 50 deadlines and final lift.
export function sendPinch(session) {
  return sendPath(session, t => [{id: 1, x: 150 - 55 * t, y: 160}, {id: 2, x: 240 + 55 * t, y: 160}], 500, false);
}

export async function onCard(locator, fraction, check) {
  const {x, y, width, height} = await locator.boundingBox();
  const point = {x: x + width * fraction, y: (Math.max(74, y) + Math.min(780, y + height)) / 2};
  check(await locator.evaluate((el, p) => el.contains(document.elementFromPoint(p.x, p.y)), point), 'Touch starts outside card');
  return point;
}

// Only the diagnostic replays use this wrapper. The gate reads the result
// at its original deadline. A slow profile can leave the new SVG pending
// after the trace closes, even though the moving layer already reached it.
export function profiledMeasure(scene, check, measure) {
  return async (name, send, options) => {
    const camera = options.drag || options.wheel || name === 'pinch';
    const before = camera && await scene.view();
    await measure(name, send, options);
    if (!camera) return;
    try {
      await scene.page.waitForFunction(old => {
        const svg = document.querySelector('svg:has(path[role=button])');
        const box = svg?.getAttribute('viewBox');
        return !!box && box !== old && !svg.closest('[data-map-layer]')?.style.transform;
      }, before, {timeout: 5000});
    } catch (error) {
      if (error.name !== 'TimeoutError') throw error;
      check(false, name + ' did not settle within 5 s after profiling');
    }
  };
}

export async function replay(scene, check, measure) {
  const {page, session, panel, rail, route, city, map, view, top, left} = scene;
  const initialTop = await top(), cityLeft = () => left(scene.cities);
  async function gesture(name, points, duration, options = {}) {
    if (options.mouse) await page.mouse.move(points(0)[0].x, points(0)[0].y);
    return measure(name, () => sendPath(session, points, duration, options.mouse), options);
  }
  const swipe = (name, x, y, dx, dy, ms, options) => gesture(name, t => [{id: 1, x: x + dx * t, y: y + dy * t}], ms, options);

  const nationalView = await view(), pans = [];
  async function mapDrag(name, zoomed, mouse = false) {
    const before = await view(), panelTop = await top();
    const width = await map.evaluate(el => el.getBoundingClientRect().width);
    if (zoomed) check(Number(before.split(' ')[2]) < Number(nationalView.split(' ')[2]) * .9, name + ' did not start zoomed in');
    await gesture(name, t => {
      const progress = mouse ? 1 - t : t;
      return [{id: 1, x: 112 + dx * progress, y: 155 + dy * progress}];
    }, dragMs, {mouse, drag: true});
    const after = await view(), travel = panPixels(before, after, width);
    pans.push({name, travel});
    const sign = mouse ? -1 : 1;
    check(travel && travel.x * sign >= 115 && travel.y * sign >= 74, name + ' lost the pointer or stopped short (' +
      (travel ? travel.x.toFixed(1) + ', ' + travel.y.toFixed(1) + ' px' : 'view width changed') + ')');
    check(after !== before && Math.abs(await top() - panelTop) < 3, name + ' moved the panel or failed to pan');
  }
  const reset = page.getByRole('button', {name: 'Reset', exact: true});
  check(!await reset.count(), 'Reset was visible on the untouched national map');
  await mapDrag('map drag', false);
  check(await reset.isVisible(), 'The first pan did not reveal Reset');
  const p = await onCard(route, .52, check), atRest = await view();
  await swipe('Discover scroll', p.x, p.y, 6, -245, 1050);
  check(await top() > initialTop + 90 && await view() === atRest, 'Vertical route swipe stuck or moved map');
  // Reproduce a small change of direction near the full stop. A snap back to
  // the same stop after release feels stuck even if the panel moved mid-gesture.
  await panel.evaluate(el => { el.scrollTop = el.scrollHeight - el.clientHeight - 40; });
  await page.waitForTimeout(450);
  const c = await onCard(city, .45, check), cityTop = await top();
  await swipe('city scroll', c.x, c.y, -4, 96, 650);
  check(await top() < cityTop - 35 && await view() === atRest, 'Vertical city swipe stuck or moved map');
  const startCity = await onCard(city, .8, check), y = await top(), cityX = await cityLeft();
  await swipe('city rail', startCity.x, startCity.y, -110, -5, 480);
  check(await cityLeft() > cityX + 55 && Math.abs(await top() - y) < 4, 'City rail failed to track the finger');
  await panel.evaluate((el, y) => { el.scrollTop = y; }, initialTop);
  await page.waitForTimeout(500);
  await swipe('map across panel', 260, 245, -110, 220, 720, {drag: true});
  check(await view() !== atRest && Math.abs(await top() - initialTop) < 4, 'Drag changed owners over sheet');
  const r = await onCard(route, .85, check), railTop = await top(), x = await left(rail);
  const preview = () => page.evaluate(() => document.querySelector('[data-line="draw"] path')?.getAttribute('d'));
  const previousRoute = await preview();
  await swipe('route rail', r.x, r.y, -250, -6, 850);
  check(await left(rail) > x + 120 && Math.abs(await top() - railTop) < 4, 'Rail failed to move independently');
  await page.waitForTimeout(550);
  const nextRoute = await preview();
  check(nextRoute && previousRoute && nextRoute !== previousRoute,
    'Route preview failed to update independently of Discover');
  const zoomBefore = await view();
  await measure('pinch', () => sendPinch(session), {});
  const zoomAfter = await view();
  check(zoomAfter !== zoomBefore, 'Pinch failed to settle once');
  const pinchScale = Number(zoomBefore.split(' ')[2]) / Number(zoomAfter.split(' ')[2]);
  await mapDrag('zoomed map drag', true);
  // Mouse has no implicit touch capture. This positive control keeps feeding
  // the old pointerMove handler even if a child's lostpointercapture ended touch.
  await mapDrag('zoomed mouse drag', true, true);
  const wheelBefore = await view();
  await page.mouse.move(190, 165);
  await measure('wheel', () => sendWheel(page, undefined, undefined, scene.wheelScale), {wheel: true});
  const wheelAfter = await view();
  check(wheelAfter !== wheelBefore, 'Wheel zoom failed to change the view');
  const widthRatio = Number(wheelAfter.split(' ')[2]) / Number(wheelBefore.split(' ')[2]);
  check(Math.abs(widthRatio - Math.exp(trackpad.pixels * .002)) < .02,
    'Wheel did not apply the full zoom distance (width ratio ' + widthRatio.toFixed(4) + ')');
  return {nationalView, reset, initialTop, cityTop, cityX, routeX: x, pans, pinchScale};
}
