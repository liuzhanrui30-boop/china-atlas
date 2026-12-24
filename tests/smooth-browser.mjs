// ATLAS_BROWSER=chrome pnpm test:smooth [--build dist/github-pages] [--before dist/old] [--report-only]
// Use the same touch input, CPU throttle and trace for each export, including uninstrumented 0.9.0.
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {setImmediate} from 'node:timers/promises';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import config from '../src/publicConfig.json' with {type: 'json'};
import {frameGate, installCommitProbe, panelPaint, panPixels, releaseWindowMs, repeatCount, repeatedLongTasks, smoothExitCode, summarizeTrace, taskWindow} from './smooth-trace.mjs';

const {values} = parseArgs({args: process.argv.slice(2).filter(arg => arg !== '--'), options: {
  build: {type: 'string', default: 'dist/github-pages'}, before: {type: 'string'}, 'report-only': {type: 'boolean'},
}});
const root = new URL(config.web + '/');
let exitCode;
const cpuRate = 4, dragMs = 1500, dx = 143, dy = 92;
const browser = await chromium.launch({channel: process.env.ATLAS_BROWSER || 'chrome'});
try {
  if (values.before) await run(values.before, 'before', true);
  exitCode = await run(values.build, values['report-only'] ? 'report' : 'after', values['report-only']);
} finally {
  await browser.close();
}
process.exitCode = exitCode;
if (exitCode === 2) {
  console.error('INCONCLUSIVE, run again. Plain layer below 57 fps. / 基准帧率低于 57，无法判定，请重新运行。');
} else if (exitCode === 1) {
  console.error('FAILED. See the checks above. / 检查未通过，详情见上方。');
}

function instrument() {
  const state = window.atlasTest ??= {};
  state.tasks = [];
  state.cardLayouts = 0;
  const record = entries => {
    for (const entry of entries) state.tasks.push([entry.startTime, entry.duration]);
  };
  const observer = new PerformanceObserver(list => record(list.getEntries()));
  observer.observe({type: 'longtask', buffered: true});
  state.readTasks = () => { record(observer.takeRecords()); return state.tasks; };
  const capture = {capture: true, passive: true};
  const start = () => {
    if (!state.armed || state.start != null) return;
    state.base = state.commits;
    state.parentBase = state.explore;
    state.beforeChanges = state.readChanges();
    state.beforeLayouts = state.cardLayouts;
    performance.clearMarks('atlas:lift');
    state.start = performance.mark('atlas:start').startTime;
  };
  const end = () => {
    if (!state.armed) return;
    state.end = performance.mark('atlas:end').startTime;
    state.delta = state.commits - state.base;
    state.atLiftChanges = state.readChanges();
    state.armed = false;
    // Record motion before the browser's release animation or snap can do the work.
    if (state.scrolling) state.atLift = {panel: state.panel.scrollTop, rail: state.rail.scrollLeft, cities: state.cities.scrollLeft};
  };
  const target = el => el.closest?.('[aria-label]')?.getAttribute('aria-label') || el.nodeName;
  addEventListener('pointerdown', event => {
    if (!state.armed) return;
    start();
    state.input.down.push(target(event.target));
  }, capture);
  addEventListener('pointermove', () => { if (state.armed) state.input.moves++; }, capture);
  addEventListener('pointercancel', () => { if (state.armed) state.input.cancels++; }, capture);
  addEventListener('lostpointercapture', event => {
    // A child loses implicit capture when the map takes over, before pointerup.
    if (state.armed && !state.releasing) state.input.lost.push(target(event.target));
  }, capture);
  addEventListener('pointerup', () => {
    if (!state.armed) return;
    if (!state.releasing) performance.mark('atlas:lift');
    state.releasing = true;
    state.transformed ||= !!state.layer?.style.transform;
    if (state.mouse) end();
  }, capture);
  addEventListener('touchstart', start, capture);
  addEventListener('touchend', event => { if (!event.touches.length) end(); }, capture);
  addEventListener('wheel', () => {
    state.lastWheel = state.measuringWheel ? performance.mark('atlas:end').startTime : performance.now();
    state.wheelCommits = state.commits;
  }, capture);
  addEventListener('contentvisibilityautostatechange', event => {
    if (!event.skipped && event.target.matches('[data-photo-card]')) state.cardLayouts++;
  }, capture);
}

// The control and the app use exactly the same Chrome trace and presentation
// counter. requestAnimationFrame drives the layer, never the FPS measurement.
async function startTrace(session) {
  const trace = [];
  const collect = ({value}) => { for (const event of value) trace.push(event); };
  session.on('Tracing.dataCollected', collect);
  await session.send('Tracing.start', {categories: 'benchmark,cc,viz,devtools.timeline,disabled-by-default-devtools.timeline,disabled-by-default-devtools.timeline.frame,blink.user_timing',
    transferMode: 'ReportEvents'});
  return async shadowNodes => {
    const done = new Promise(resolve => session.once('Tracing.tracingComplete', resolve));
    await session.send('Tracing.end');
    await done;
    session.off('Tracing.dataCollected', collect);
    return summarizeTrace(trace, shadowNodes);
  };
}

async function calibrate(page, session, bounds) {
  // Discard the app document and its timers, keeping the same emulated device
  // and foreground CDP target. No app runs behind the reference layer.
  await page.goto('about:blank');
  await session.send('Emulation.setCPUThrottlingRate', {rate: cpuRate});
  await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body style="margin:0;overflow:hidden"><div></div></body>');
  await page.evaluate(async ({x, y, width, height}) => {
    const layer = document.querySelector('div');
    Object.assign(layer.style, {position: 'absolute', left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px',
      background: 'currentColor', transform: 'translate3d(0,0,0)'});
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const rect = layer.getBoundingClientRect();
    if (!width || !height || rect.width !== width || rect.height !== height) throw Error('Invalid plain layer size');
  }, bounds);
  const finishTrace = await startTrace(session);
  await page.evaluate(({dragMs, dx, dy}) => new Promise(resolve => {
    const layer = document.querySelector('div');
    const start = performance.mark('atlas:start').startTime;
    function move() {
      const t = Math.min(1, (performance.now() - start) / dragMs);
      layer.style.transform = 'translate3d(' + t * dx + 'px,' + t * dy + 'px,0)';
      if (t < 1) requestAnimationFrame(move);
      else { performance.mark('atlas:end'); resolve(); }
    }
    requestAnimationFrame(move);
  }), {dragMs, dx, dy});
  const stats = await finishTrace();
  if (!stats.presented || !stats.samples) throw Error('Missing plain layer frame or draw measurements');
  return {bounds, cpuRate, ...stats};
}

async function checkSurfaces(page, tag, check) {
  const effects = await page.evaluate(() => {
    let backdrops = 0, extraLayers = 0, mapLayers = 0, movingShadows = 0;
    for (const node of document.querySelectorAll('*')) {
      const style = getComputedStyle(node);
      if ([style.backdropFilter, style.webkitBackdropFilter].some(value => value && value !== 'none')) backdrops++;
      if (node.hasAttribute('data-map-layer')) {
        if (style.willChange === 'transform') mapLayers++;
        if (style.boxShadow !== 'none' || style.textShadow !== 'none') movingShadows++;
      } else if (style.willChange && style.willChange !== 'auto') extraLayers++;
    }
    return {backdrops, extraLayers, mapLayers, movingShadows};
  });
  console.log(tag, 'Discover surfaces', effects);
  check(effects.backdrops === 0, tag + ' has a backdrop filter');
  check(effects.mapLayers === 1 && !effects.extraLayers, tag + ' must reserve will-change for the map');
  check(!effects.movingShadows, tag + ' has a shadow on the transformed map layer');
  return effects;
}

// Read styles outside the trace. ResizeObserver is idle during a transform,
// and the snapshot lets us match Chrome Paint events to shadow owners without
// reading layout or inspecting the DOM on each pointer move.
async function watchShadows(page, session) {
  await page.evaluate(() => {
    const state = window.atlasTest, seen = new WeakSet();
    state.shadowResizes = 0;
    state.resizeObserver = new ResizeObserver(entries => {
      for (const {target} of entries) {
        if (seen.has(target) && state.armed && !state.releasing) state.shadowResizes++;
        seen.add(target);
      }
    });
    for (const node of document.querySelectorAll('*')) {
      const style = getComputedStyle(node);
      if (style.boxShadow !== 'none' || style.textShadow !== 'none') state.resizeObserver.observe(node);
    }
  });
  const {documents, strings} = await session.send('DOMSnapshot.captureSnapshot', {
    computedStyles: ['box-shadow', 'text-shadow'], includePaintOrder: true,
  });
  const ids = new Set();
  for (const {nodes, layout} of documents) {
    layout.styles.forEach((styles, index) => {
      if (styles.some(i => strings[i] && strings[i] !== 'none')) ids.add(nodes.backendNodeId[layout.nodeIndex[index]]);
    });
  }
  return {ids, panel: panelPaint(documents, strings)};
}

async function run(folder, label, reportOnly) {
  const dir = resolve(folder), output = resolve('dist/checks/smooth');
  mkdirSync(output, {recursive: true});
  const failures = [];
  const check = (ok, message) => {
    if (ok) return;
    console.warn(label + ' | ' + message);
    failures.push(message);
  };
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
  const bytes = gzipSync(first).length;
  check(!first.includes('assets/guides/') && !first.includes('Painted eaves in the Forbidden City'), 'Gallery in first script');
  console.log(label + ' | ' + dir + ' | first script gzip ' + bytes + ' bytes | ' + browser.version());
  check(bytes <= 505000, 'First script exceeds 505 KB gzip');
  const runs = [];
  for (let repeat = 1; repeat <= repeatCount; repeat++) {
    runs.push(await measure({label, repeat, output, fileFor, check: (ok, message) => check(ok, 'run ' + repeat + ' | ' + message)}));
  }
  const frames = frameGate(runs);
  for (const {repeat, fps} of frames.lowBaselines) {
    console.warn(label + ' | run ' + repeat + ' | plain layer ' + fps + ' fps, below 57');
  }
  for (const {name, medianFps, lowestFps, requirement, belowTarget} of frames.gestures) {
    console.log(label + ' | ' + name + ' | median ' + medianFps.toFixed(2) + ' fps | lowest ' + lowestFps.toFixed(2) + ' fps | ' + requirement);
    if (frames.status === 'fail') check(!belowTarget, name + ' needs median ≥ 50 fps and every run ≥ 40 fps');
  }
  const recurring = repeatedLongTasks(runs);
  for (const {name, repeats} of recurring) {
    check(false, name + ' exceeded 80 ms during input or within 700 ms of release in runs ' + repeats.join(', '));
  }
  const report = resolve(output, label + '.json');
  const code = smoothExitCode(frames, failures);
  writeFileSync(report, JSON.stringify({label, dir, browser: browser.version(), firstScriptGzipBytes: bytes,
    runs, frames, recurring, failures, reportOnly: !!reportOnly, exitCode: reportOnly ? null : code}, null, 2) + '\n');
  console.log(label, 'three-run report', report);
  return reportOnly ? 0 : code;
}

async function measure({label, repeat, output, fileFor, check}) {
  const tag = label + ' | run ' + repeat;
  const gestures = {};
  const page = await browser.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 3, hasTouch: true,
    isMobile: true, locale: 'en-US', colorScheme: 'light', serviceWorkers: 'block'});
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => check(false, error.message));
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    check(!/\/(?:GuideGallery-[^/]+\.js|assets\/guides\/)/i.test(path), 'Discover requested the guide gallery: ' + path);
  });
  await page.addInitScript(installCommitProbe);
  await page.addInitScript(instrument);
  await page.route('**/*', route => {
    const request = route.request(), path = fileFor(new URL(request.url()));
    return path && request.method() === 'GET' ? route.fulfill({path}) : route.abort();
  });
  const session = await page.context().newCDPSession(page);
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
  const shot = name => page.screenshot({path: resolve(output, label + '-' + name + '.png')});
  if (repeat === 1) await shot('light');
  const initialTop = await top();
  await city.evaluate(card => {
    let cities = card.parentElement;
    while (cities && !/auto|scroll/.test(getComputedStyle(cities).overflowX)) cities = cities.parentElement;
    if (!cities) throw Error('Missing city rail');
    Object.assign(window.atlasTest, {cities, panel: document.querySelector('[data-detents]'), rail: document.querySelector('[data-snap]')});
  });
  const bounds = await map.evaluate(svg => {
    const state = window.atlasTest;
    let changes = 0;
    const observer = new MutationObserver(records => { changes += records.length; });
    observer.observe(svg, {attributes: true, attributeFilter: ['viewBox']});
    state.layer = svg.closest('[data-map-layer]');
    state.readChanges = () => { changes += observer.takeRecords().length; return changes; };
    // Older exports have an untransformed plane directly around the SVG.
    const {x, y, width, height} = (state.layer ?? svg.parentElement).getBoundingClientRect();
    return {x, y, width, height};
  });
  const cityLeft = () => page.evaluate(() => window.atlasTest.cities.scrollLeft);
  const lazy = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-photo-card]')];
    return {cards: cards.length, loaded: cards.filter(card => card.querySelector('img[src]')).length,
      deferredLayouts: cards.filter(card => getComputedStyle(card).contentVisibility === 'auto').length};
  });
  console.log(tag, 'rail photos at rest', lazy);
  check(lazy.loaded > 0 && lazy.loaded < lazy.cards, 'Expected visible photos with distant cards deferred');
  check(!lazy.deferredLayouts, 'Discover card layouts are deferred until scroll');
  const filters = await page.locator('[data-map-layer], [data-map-layer] *').evaluateAll(nodes =>
    nodes.filter(el => getComputedStyle(el).filter !== 'none').length);
  check(!filters, 'Map artwork has a live CSS filter');
  const effects = await checkSurfaces(page, tag, check);
  check(await page.evaluate(() => window.atlasTest.commits && window.atlasTest.explore), 'AtlasMap or Explore React commit probe did not attach');

  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', {type, touchPoints});
  const mouseEvent = (type, [{x, y}]) => session.send('Input.dispatchMouseEvent', {
    type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1,
  });
  async function gesture(name, points, duration, {mouse = false, drag = false} = {}) {
    if (mouse) await page.mouse.move(points(0)[0].x, points(0)[0].y);
    const snapshot = drag ? await watchShadows(page, session) : undefined;
    await page.evaluate(({mouse, scrolling}) => {
      performance.clearMarks('atlas:start');
      performance.clearMarks('atlas:end');
      const state = window.atlasTest;
      Object.assign(state, {armed: true, mouse, scrolling, start: null, end: null, delta: null, transformed: false,
        releasing: false, atLift: null, input: {down: [], moves: 0, cancels: 0, lost: []}, otherWrites: undefined});
      // Observe the artwork and panel, excluding the transform node itself.
      // A clean drag should incur no observer callbacks on its hot path.
      if (!scrolling && state.layer) {
        state.otherWrites = {count: 0, examples: []};
        state.mutations = new MutationObserver(records => {
          if (state.start == null || state.releasing) return;
          const writes = state.otherWrites;
          writes.count += records.length;
          for (const record of records) {
            if (writes.examples.length === 4) break;
            writes.examples.push([record.target.nodeName, record.attributeName ?? record.type]);
          }
        });
        for (const node of [state.panel, ...state.layer.children]) {
          state.mutations.observe(node, {attributes: true, characterData: true, childList: true, subtree: true});
        }
      }
    }, {mouse, scrolling: /scroll|rail/.test(name)});
    const finishTrace = await startTrace(session);
    if (mouse) await mouseEvent('mousePressed', points(0));
    else await touch('touchStart', points(0));
    // The Windows timer quantum can exceed the 10 ms sample interval. Yield
    // to CDP I/O until each absolute deadline, without waiting for its ACK.
    const start = performance.now(), steps = Math.ceil(duration * .1);
    const pending = [];
    for (let i = 1; i <= steps; i++) {
      const target = start + duration * i / steps;
      while (performance.now() < target) await setImmediate();
      pending.push(mouse ? mouseEvent('mouseMoved', points(i / steps)) : touch('touchMove', points(i / steps)));
    }
    const sentMovesPerSecond = steps * 1000 / (performance.now() - start);
    await Promise.all(pending);
    if (mouse) await mouseEvent('mouseReleased', points(1));
    else await touch('touchEnd', []);
    // Keep tracing through inertia, React effects and layout. Reading the
    // observer on the main thread also waits for any straddling task to finish.
    await page.waitForFunction(() => window.atlasTest.end != null);
    const {start: from, end, tasks, atLift, transformed, ...work} = await page.evaluate(async windowMs => {
      const s = window.atlasTest;
      const remaining = s.end + windowMs - performance.now();
      await new Promise(resolve => setTimeout(resolve, Math.max(1, remaining + 1)));
      const shadowResizes = s.resizeObserver && s.shadowResizes;
      s.resizeObserver?.disconnect();
      s.resizeObserver = undefined;
      s.mutations?.disconnect();
      s.mutations = undefined;
      return {start: s.start, end: s.end, tasks: s.readTasks(), atLift: s.atLift, transformed: s.transformed,
        shadowResizes, otherWrites: s.otherWrites,
        input: s.input, commits: s.delta, commitsThroughSettle: s.commits - s.base, exploreCommits: s.explore - s.parentBase,
        lastExploreFromReleaseMs: s.explore > s.parentBase ? Math.round(s.lastExplore - s.end) : null,
        unlockedCards: s.cardLayouts - s.beforeLayouts,
        viewBoxChanges: s.atLiftChanges - s.beforeChanges, changesThroughSettle: s.readChanges() - s.beforeChanges};
    }, releaseWindowMs);
    const stats = await finishTrace(snapshot?.ids);
    // Chrome cancels the pointer stream when it takes over native scrolling.
    // Keep pointer delivery separate from the parallel touch/mouse stream.
    const result = gestures[name] = {fps: stats.fps, deliveredPointerMovesPerSecond: work.input.moves / stats.seconds,
      deliveredMovesPerSecond: stats.dispatched[mouse ? 'mousemove' : 'touchmove'] / stats.seconds,
      sentMoves: steps, sentMovesPerSecond, panelBefore: snapshot?.panel, ...stats,
      ...work, atLift, transformed, ...taskWindow(tasks, from, end)};
    console.log(tag, name, JSON.stringify(result));
    if (drag) check(!work.shadowResizes && !stats.shadowPaints, name + ' resized or repainted an element with a shadow');
    check(stats.presented > 0 && stats.samples > 0, name + ' missing frame or compositor measurements');
    return result;
  }
  const swipe = (name, x, y, dx, dy, ms, options) => gesture(name, t => [{id: 1, x: x + dx * t, y: y + dy * t}], ms, options);
  async function onCard(locator, fraction) {
    const {x, y, width, height} = await locator.boundingBox();
    const point = {x: x + width * fraction, y: (Math.max(74, y) + Math.min(780, y + height)) / 2};
    check(await locator.evaluate((el, p) => el.contains(document.elementFromPoint(p.x, p.y)), point), 'Touch starts outside card');
    return point;
  }

  const nationalView = await view();
  async function mapDrag(name, zoomed, mouse = false) {
    const before = await view(), panelTop = await top();
    const width = await map.evaluate(el => el.getBoundingClientRect().width);
    if (zoomed) check(Number(before.split(' ')[2]) < Number(nationalView.split(' ')[2]) * .9, name + ' did not start zoomed in');
    const drag = await gesture(name, t => {
      const progress = mouse ? 1 - t : t;
      return [{id: 1, x: 112 + dx * progress, y: 155 + dy * progress}];
    }, dragMs, {mouse, drag: true});
    const after = await view(), travel = panPixels(before, after, width);
    drag.panPixels = travel;
    console.log(tag, name, 'pan in CSS pixels', travel);
    check(drag.commits != null && drag.commits <= 2, name + ' exceeded two AtlasMap commits before release');
    check(drag.commits >= drag.viewBoxChanges && drag.changesThroughSettle > 0 && drag.commitsThroughSettle >= drag.changesThroughSettle,
      name + ' React probe missed viewBox updates or never saw the camera settle');
    check(drag.exploreCommits === 0, name + ' rerendered Discover');
    check(drag.transformed, name + ' did not move its layer before pointer release');
    const sign = mouse ? -1 : 1;
    check(!drag.input.cancels && travel && travel.x * sign >= 115 && travel.y * sign >= 74, name + ' lost the pointer or stopped short');
    check(after !== before && Math.abs(await top() - panelTop) < 3, name + ' moved the panel or failed to pan');
  }
  const reset = page.getByRole('button', {name: 'Reset', exact: true});
  check(!await reset.count(), 'Reset was visible on the untouched national map');
  await mapDrag('map drag', false);
  check(await reset.isVisible(), 'The first pan did not reveal Reset');
  const p = await onCard(route, .52), atRest = await view();
  const scroll = await swipe('Discover scroll', p.x, p.y, 6, -245, 1050);
  check(scroll.drawMs != null && scroll.drawMs <= 1.5, 'Discover median compositor draw exceeds 1.5 ms');
  check(scroll.exploreCommits === 0, 'Vertical swipe rerendered Discover');
  check(scroll.unlockedCards === 0, 'Scrolling brought deferred card layouts onto the main thread');
  check(scroll.atLift.panel > initialTop + 90 && await top() > initialTop + 90 && await view() === atRest, 'Vertical route swipe stuck or moved map');
  // Reproduce a small change of direction near the full stop. A snap back to
  // the same stop after release feels stuck even if the panel moved mid-gesture.
  await panel.evaluate(el => { el.scrollTop = el.scrollHeight - el.clientHeight - 40; });
  await page.waitForTimeout(450);
  const c = await onCard(city, .45), cityTop = await top();
  const cityScroll = await swipe('city scroll', c.x, c.y, -4, 96, 650);
  check(cityScroll.atLift.panel < cityTop - 35 && await top() < cityTop - 35 && await view() === atRest, 'Vertical city swipe stuck or moved map');
  const startCity = await onCard(city, .8), y = await top(), cityX = await cityLeft();
  const cities = await swipe('city rail', startCity.x, startCity.y, -110, -5, 480);
  check(cities.atLift.cities > cityX + 55 && await cityLeft() > cityX + 55 && Math.abs(await top() - y) < 4, 'City rail failed to track the finger');
  await panel.evaluate((el, y) => { el.scrollTop = y; }, initialTop);
  await page.waitForTimeout(500);
  const crossing = await swipe('map across panel', 260, 245, -110, 220, 720, {drag: true});
  check(crossing.commits <= 2 && await view() !== atRest && Math.abs(await top() - initialTop) < 4, 'Drag changed owners over sheet');
  const r = await onCard(route, .85), railTop = await top(), x = await left(rail);
  const preview = () => page.evaluate(() => document.querySelector('[data-line="draw"] path')?.getAttribute('d'));
  const previousRoute = await preview();
  const routeSwipe = await swipe('route rail', r.x, r.y, -250, -6, 850);
  check(routeSwipe.atLift.rail > x + 120 && await left(rail) > x + 120 && Math.abs(await top() - railTop) < 4, 'Rail failed to move independently');
  await page.waitForTimeout(550);
  const nextRoute = await preview();
  check(routeSwipe.exploreCommits === 0 && nextRoute && previousRoute && nextRoute !== previousRoute,
    'Route preview failed to update independently of Discover');
  const zoomBefore = await view();
  const pinch = await gesture('pinch', t => [{id: 1, x: 150 - 55 * t, y: 160}, {id: 2, x: 240 + 55 * t, y: 160}], 500);
  check(pinch.transformed && pinch.commits <= 2 && await view() !== zoomBefore, 'Pinch failed to settle once');
  await mapDrag('zoomed map drag', true);
  // Mouse has no implicit touch capture. This positive control keeps feeding
  // the old pointerMove handler even if a child's lostpointercapture ended touch.
  await mapDrag('zoomed mouse drag', true, true);
  const wheelBefore = await view();
  await page.mouse.move(190, 165);
  const finishWheelTrace = await startTrace(session);
  const wheelStart = await page.evaluate(() => {
    window.atlasTest.measuringWheel = true;
    return {time: performance.mark('atlas:start').startTime, commits: window.atlasTest.commits};
  });
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 30);
  const wheelEnd = await page.evaluate(() => ({time: performance.mark('atlas:end').startTime, commits: window.atlasTest.commits}));
  const wheel = await page.evaluate(async ({sent, windowMs}) => {
    const state = window.atlasTest;
    // mouse.wheel can resolve before Chrome delivers the last wheel event.
    let remaining;
    while ((remaining = Math.max(sent, state.lastWheel ?? 0) + windowMs - performance.now()) > 0) {
      await new Promise(resolve => setTimeout(resolve, remaining + 1));
    }
    state.measuringWheel = false;
    return {last: state.lastWheel, commits: state.wheelCommits, tasks: state.readTasks()};
  }, {sent: wheelEnd.time, windowMs: releaseWindowMs});
  const end = Math.max(wheel.last, wheelEnd.time);
  const commits = Math.max(wheel.commits, wheelEnd.commits) - wheelStart.commits;
  gestures.wheel = {commits, ...await finishWheelTrace(), ...taskWindow(wheel.tasks, wheelStart.time, end)};
  console.log(tag, 'wheel', JSON.stringify(gestures.wheel));
  check(await view() !== wheelBefore && commits <= 2, 'Wheel zoom failed to settle once');

  // The camera and every gesture start fresh for each repeat. Exercise the
  // separate focus, keyboard and appearance checks once per build.
  if (repeat === 1) await checkInterface({page, route, reset, view, nationalView, check, shot, tag});
  const reference = await calibrate(page, session, bounds);
  console.log(tag, 'plain layer', JSON.stringify(reference));
  if (repeat === repeatCount) {
    await page.setViewportSize({width: 1280, height: 844});
    await page.goto(root.href);
    await page.locator('[data-topbar]').waitFor();
    await map.waitFor();
    await checkSurfaces(page, tag + ' desktop', check);
  }
  await page.close();
  return {repeat, reference, effects, lazy, gestures};
}

async function checkInterface({page, route, reset, view, nationalView, check, shot, tag}) {
  if (await reset.isVisible()) {
    await reset.tap();
    await page.waitForTimeout(850);
    check(!await reset.count() && await view() === nationalView, 'Reset did not restore the national map');
  }

  const search = page.getByRole('button', {name: 'Search cities, sights or food', exact: true});
  await search.tap();
  const field = page.getByRole('textbox', {name: 'Destination search'});
  await field.tap();
  const ring = el => getComputedStyle(el).outlineStyle !== 'none' && parseFloat(getComputedStyle(el).outlineWidth) > 0;
  check(!await field.evaluate(ring), 'Pointer focus shows a text field outline');
  const dialog = page.locator('[aria-modal=true]').last();
  await dialog.evaluate(el => { el.tabIndex = -1; el.focus(); });
  check(await dialog.evaluate(el => el === document.activeElement), 'Could not test script focus on dialog');
  check(!await dialog.evaluate(ring), 'Script focus outlines the dialog');
  await field.focus();
  await page.keyboard.press('Tab');
  check(await page.locator(':focus').evaluate(ring), 'Keyboard focus ring missing');
  await page.getByRole('button', {name: 'Close', exact: true}).last().tap();
  await dialog.waitFor({state: 'hidden'});
  check(!await search.evaluate(ring), 'Restoring pointer focus outlined the search control');
  await page.locator('path[role=button][aria-label="Yunnan"]').press('Enter');
  await page.getByRole('button', {name: 'Open Yunnan guide', exact: true}).waitFor();
  await page.getByRole('button', {name: 'Back to all of China', exact: true}).tap();
  await route.waitFor();

  // Keep comparison images out of the trace. Storage belongs to this isolated browser context.
  for (const [language, appearance] of [['en', 'dark'], ['zh', 'light']]) {
    await page.evaluate(([lang, theme]) => {
      localStorage.setItem('china-atlas:language', lang);
      localStorage.setItem('china-atlas:appearance', theme);
    }, [language, appearance]);
    await page.reload();
    await page.getByTestId('atlas-ready').waitFor();
    await page.getByText(language === 'zh' ? '探索中国' : 'Explore China', {exact: true}).first().waitFor();
    await route.waitFor();
    await page.waitForTimeout(1300);
    check(await page.evaluate(theme => document.documentElement.dataset.theme === theme, appearance), 'Appearance was not restored');
    if (appearance === 'dark') {
      const terrain = page.locator('[data-map-layer] canvas').first();
      check(await terrain.count() > 0 && await terrain.evaluate(canvas => !canvas.hidden && canvas.width > 300),
        'Dark relief was not pre-rendered');
    }
    const name = language === 'zh' ? 'chinese' : 'dark';
    await checkSurfaces(page, tag + ' ' + name, check);
    await shot(name);
  }
}
