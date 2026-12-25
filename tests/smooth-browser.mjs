// ATLAS_BROWSER=chrome pnpm test:smooth [--build dist/github-pages] [--before dist/old] [--report-only [--slowdown 6]]
// Use the same touch input, CPU throttle and trace for each export, including uninstrumented 0.9.0.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {cpuRate, dragMs, dx, dy, openScene, pagesBuild, replay, root} from './gesture-input.mjs';
import {pinchReferences, readArtwork, summarizePinches} from './pinch-baseline.mjs';
import {frameGate, installCommitProbe, panelPaint, releaseWindowMs, repeatCount, repeatedLongTasks, smoothExitCode, summarizeTrace, taskWindow} from './smooth-trace.mjs';

export function smoothOptions(args) {
  const {values} = parseArgs({args: args.filter(arg => arg !== '--'), options: {
    build: {type: 'string', default: 'dist/github-pages'}, before: {type: 'string'}, 'report-only': {type: 'boolean'},
    slowdown: {type: 'string', multiple: true},
  }});
  const reportOnly = !!values['report-only'];
  const slowdown = values.slowdown && Number(values.slowdown[0]);
  if (values.slowdown) {
    if (!reportOnly) throw Error('--slowdown requires --report-only');
    if (values.slowdown.length !== 1 || !Number.isFinite(slowdown) || slowdown < 1)
      throw Error('Supply one --slowdown number of at least 1');
  }
  return {build: values.build, before: values.before, reportOnly, slowdown};
}

export async function runBuilds({build, before, reportOnly, slowdown}, measureBuild, log = console.log) {
  const suffix = slowdown === undefined ? '' : '-' + slowdown + 'x';
  if (suffix) log('comparison, not the gate | CPU ' + slowdown + '× | 仅作比较，不用于判定');
  if (before) await measureBuild(before, 'before' + suffix, true, slowdown);
  const code = await measureBuild(build, reportOnly ? 'report' + suffix : 'after', reportOnly, slowdown);
  return reportOnly ? 0 : code;
}

// openScene and both pinch references reapply 4× after navigation. Override
// only that command on this comparison's own CDP session, before page load.
export function comparisonRate(session, slowdown) {
  if (slowdown === undefined) return;
  const send = session.send.bind(session);
  session.send = (method, ...args) => {
    if (method === 'Emulation.setCPUThrottlingRate') args[0] = {...args[0], rate: slowdown};
    return send(method, ...args);
  };
}

if (import.meta.main) {
  const options = smoothOptions(process.argv.slice(2));
  const {chromium} = await import('playwright');
  const browser = await chromium.launch({channel: process.env.ATLAS_BROWSER || 'chrome'});
  let exitCode;
  try {
    exitCode = await runBuilds(options, run.bind(null, browser));
  } finally {
    await browser.close();
  }
  process.exitCode = exitCode;
  if (exitCode === 2) {
    console.error('INCONCLUSIVE, run again. Plain layer below 57 fps. / 基准帧率低于 57，无法判定，请重新运行。');
  } else if (exitCode === 1) {
    console.error('FAILED. See the checks above. / 检查未通过，详情见上方。');
  }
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
  addEventListener('wheel', event => {
    state.lastWheel = state.measuringWheel ? performance.mark('atlas:end').startTime : performance.now();
    if (state.measuringWheel) {
      state.firstWheel ??= state.lastWheel;
      state.wheelPixels += event.deltaY;
      // Two inline style reads, no layout or animation callbacks. Prove
      // that the camera tracks input before the idle commit.
      if (state.wheelPixels >= 60) state.earlyWheel ??= state.layer?.style.transform;
      if (state.wheelPixels >= 120) state.lateWheel ??= state.layer?.style.transform;
    }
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

async function calibrate(page, session, bounds, rate) {
  // Discard the app document and its timers, keeping the same emulated device
  // and foreground CDP target. No app runs behind the reference layer.
  await page.goto('about:blank');
  await session.send('Emulation.setCPUThrottlingRate', {rate});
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
  return {bounds, cpuRate: rate, ...stats};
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

async function run(browser, folder, label, reportOnly, slowdown) {
  const dir = resolve(folder), output = resolve('dist/checks/smooth');
  mkdirSync(output, {recursive: true});
  const failures = [];
  const check = (ok, message) => {
    if (ok) return;
    console.warn(label + ' | ' + message);
    failures.push(message);
  };
  const {fileFor, first} = pagesBuild(dir);
  const bytes = gzipSync(first).length;
  check(!first.includes('assets/guides/') && !first.includes('Painted eaves in the Forbidden City'), 'Gallery in first script');
  console.log(label + ' | ' + dir + ' | first script gzip ' + bytes + ' bytes | ' + browser.version());
  check(bytes <= firstScriptLimit, 'First script exceeds '+firstScriptLimit+' gzip bytes');
  const runs = [];
  for (let repeat = 1; repeat <= repeatCount; repeat++) {
    runs.push(await measure({browser, slowdown, label, repeat, output, fileFor, check: (ok, message) => check(ok, 'run ' + repeat + ' | ' + message)}));
  }
  const frames = frameGate(runs);
  const pinches = summarizePinches(runs);
  for (const {name, medianFps, lowestFps, requirement} of pinches) {
    const timing = medianFps === null ? 'incomplete' : 'median ' + medianFps.toFixed(2) + ' fps | lowest ' + lowestFps.toFixed(2) + ' fps';
    console.log(label + ' | pinch comparison | ' + name + ' | ' + timing + ' | ' + requirement);
  }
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
    ...(slowdown === undefined ? {} : {cpuRate: slowdown, comparison: true}),
    runs, frames, pinches, recurring, failures, reportOnly: !!reportOnly, exitCode: reportOnly ? null : code}, null, 2) + '\n');
  console.log(label, 'three-run report', report);
  return code;
}

async function measure({browser, slowdown, label, repeat, output, fileFor, check}) {
  const tag = label + ' | run ' + repeat;
  const gestures = {};
  const scene = await openScene(browser, fileFor, check, async (page, session) => {
    comparisonRate(session, slowdown);
    await page.addInitScript(installCommitProbe);
    await page.addInitScript(instrument);
  });
  const {page, session, route, view, map} = scene;
  const shot = name => page.screenshot({path: resolve(output, label + '-' + name + '.png')});
  if (repeat === 1) await shot('light');
  await scene.cities.evaluate(cities => {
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

  let artwork;
  async function record(name, send, {mouse = false, drag = false, wheel = false}) {
    if (wheel) return recordWheel(send);
    const snapshot = drag ? await watchShadows(page, session) : undefined;
    await page.evaluate(({mouse, scrolling, pinch}) => {
      performance.clearMarks('atlas:start');
      performance.clearMarks('atlas:end');
      const state = window.atlasTest;
      if (pinch) {
        state.pinchMarkup = state.layer?.outerHTML;
        state.pinchTransform = state.layer?.style.transform;
      }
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
    }, {mouse, scrolling: /scroll|rail/.test(name), pinch: name === 'pinch'});
    const finishTrace = await startTrace(session);
    const sent = await send();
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
    if (name === 'pinch') artwork = await page.evaluate(readArtwork).catch(error => ({error: error.message}));
    // Chrome cancels the pointer stream when it takes over native scrolling.
    // Keep pointer delivery separate from the parallel touch/mouse stream.
    const result = gestures[name] = {fps: stats.fps, deliveredPointerMovesPerSecond: work.input.moves / stats.seconds,
      deliveredMovesPerSecond: stats.dispatched[mouse ? 'mousemove' : 'touchmove'] / stats.seconds,
      ...sent, panelBefore: snapshot?.panel, ...stats,
      ...work, atLift, transformed, ...taskWindow(tasks, from, end)};
    console.log(tag, name, JSON.stringify(result));
    if (drag) check(!work.shadowResizes && !stats.shadowPaints, name + ' resized or repainted an element with a shadow');
    check(stats.presented > 0 && stats.samples > 0, name + ' missing frame or compositor measurements');
    return result;
  }
  async function recordWheel(send) {
    const finishWheelTrace = await startTrace(session);
    const wheelStart = await page.evaluate(() => {
      Object.assign(window.atlasTest, {measuringWheel: true, firstWheel: null, wheelPixels: 0, earlyWheel: null, lateWheel: null});
      return {time: performance.mark('atlas:start').startTime, commits: window.atlasTest.commits};
    });
    const sent = await send();
    const wheelEnd = await page.evaluate(() => ({time: performance.mark('atlas:end').startTime, commits: window.atlasTest.commits}));
    const wheel = await page.evaluate(async ({sent, windowMs}) => {
      const state = window.atlasTest;
      // mouse.wheel can resolve before Chrome delivers the last wheel event.
      let remaining;
      while ((remaining = Math.max(sent, state.lastWheel ?? 0) + windowMs - performance.now()) > 0) {
        await new Promise(resolve => setTimeout(resolve, remaining + 1));
      }
      state.measuringWheel = false;
      return {first: state.firstWheel, last: state.lastWheel, commits: state.wheelCommits, tasks: state.readTasks(),
        pixels: state.wheelPixels, tracking: !!state.earlyWheel && !!state.lateWheel && state.earlyWheel !== state.lateWheel};
    }, {sent: wheelEnd.time, windowMs: releaseWindowMs});
    const end = Math.max(wheel.last, wheelEnd.time);
    const commits = Math.max(wheel.commits, wheelEnd.commits) - wheelStart.commits;
    gestures.wheel = {commits, ...sent, deliveredMs: wheel.last - wheel.first, deliveredPixels: wheel.pixels,
      tracking: wheel.tracking, ...await finishWheelTrace(), ...taskWindow(wheel.tasks, wheelStart.time, end)};
    console.log(tag, 'wheel', JSON.stringify(gestures.wheel));
    check(wheel.first != null && wheel.last - wheel.first >= 1000, 'Wheel input lasted less than a second');
    check(wheel.tracking, 'Wheel did not track input before release');
    check(commits <= 2, 'Wheel zoom failed to settle once');
  }

  const {nationalView, reset, initialTop, cityTop, cityX, routeX, pans, pinchScale} = await replay(scene, check, record);
  gestures.pinch.scale = pinchScale;
  for (const {name, travel} of pans) {
    const drag = gestures[name];
    drag.panPixels = travel;
    console.log(tag, name, 'pan in CSS pixels', travel);
    check(drag.commits != null && drag.commits <= 2, name + ' exceeded two AtlasMap commits before release');
    check(drag.commits >= drag.viewBoxChanges && drag.changesThroughSettle > 0 && drag.commitsThroughSettle >= drag.changesThroughSettle,
      name + ' React probe missed viewBox updates or never saw the camera settle');
    check(drag.exploreCommits === 0, name + ' rerendered Discover');
    check(drag.transformed, name + ' did not move its layer before pointer release');
    check(!drag.input.cancels, name + ' lost the pointer');
  }
  const scroll = gestures['Discover scroll'];
  check(scroll.drawMs != null && scroll.drawMs <= 1.5, 'Discover median compositor draw exceeds 1.5 ms');
  check(scroll.exploreCommits === 0, 'Vertical swipe rerendered Discover');
  check(scroll.unlockedCards === 0, 'Scrolling brought deferred card layouts onto the main thread');
  check(scroll.atLift.panel > initialTop + 90, 'Vertical route swipe stuck before release');
  check(gestures['city scroll'].atLift.panel < cityTop - 35, 'Vertical city swipe stuck before release');
  check(gestures['city rail'].atLift.cities > cityX + 55, 'City rail failed to track the finger');
  check(gestures['map across panel'].commits <= 2, 'Drag changed owners over sheet');
  check(gestures['route rail'].atLift.rail > routeX + 120, 'Rail failed to move independently');
  check(gestures['route rail'].exploreCommits === 0, 'Route preview rerendered Discover');
  check(gestures.pinch.transformed && gestures.pinch.commits <= 2, 'Pinch failed to settle once');

  // The camera and every gesture start fresh for each repeat. Exercise the
  // separate focus, keyboard and appearance checks once per build.
  if (repeat === 1) await checkInterface({page, route, reset, view, nationalView, check, shot, tag});
  const reference = await calibrate(page, session, bounds, slowdown ?? cpuRate);
  console.log(tag, 'plain layer', JSON.stringify(reference));
  const controls = await pinchReferences(page, session, bounds, artwork, startTrace, repeat);
  for (const [name, result] of Object.entries(controls)) {
    if (slowdown !== undefined) result.cpuRate = slowdown;
    console.log(tag, name, 'pinch (recorded, not required)', JSON.stringify(result));
  }
  if (repeat === repeatCount) {
    await page.setViewportSize({width: 1280, height: 844});
    await page.goto(root.href);
    await page.locator('[data-topbar]').waitFor();
    await map.waitFor();
    await checkSurfaces(page, tag + ' desktop', check);
  }
  await page.close();
  return {repeat, reference, pinchReferences: controls, effects, lazy, gestures};
}

async function checkInterface({page, route, reset, view, nationalView, check, shot, tag}) {
  if (await reset.isVisible()) {
    await reset.tap();
    await page.waitForTimeout(850);
    const remaining = await reset.count(), actual = await view();
    const restored = !remaining && actual === nationalView;
    if (!restored) {
      const transform = await page.evaluate(() => window.atlasTest.layer?.style.transform);
      check(false, 'Reset did not restore the national map ' + JSON.stringify({remaining, actual, nationalView, transform}));
    }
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
