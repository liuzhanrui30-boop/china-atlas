// ATLAS_BROWSER=chrome pnpm test:smooth [--build dist/github-pages] [--before dist/old] [--report-only]
// Use the same touch input, CPU throttle and trace for each export, including uninstrumented 0.9.0.
import {existsSync, mkdirSync, readFileSync, statSync} from 'node:fs';
import {resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import config from '../src/publicConfig.json' with {type: 'json'};
import {summarizeTrace} from './smooth-trace.mjs';

const {values} = parseArgs({args: process.argv.slice(2).filter(arg => arg !== '--'), options: {
  build: {type: 'string', default: 'dist/github-pages'}, before: {type: 'string'}, 'report-only': {type: 'boolean'},
}});
const root = new URL(config.web + '/');
const failures = [];
const browser = await chromium.launch({channel: process.env.ATLAS_BROWSER || 'chrome'});
try {
  if (values.before) await run(values.before, 'before', true);
  await run(values.build, values['report-only'] ? 'report' : 'after', values['report-only']);
} finally {
  await browser.close();
}
if (failures.length) throw Error(failures.join('\n'));

// Installed before React starts. Match the map by its component props, since Metro
// minifies names. PerformedWork excludes child-only and bailed-out parent updates.
function instrument() {
  const state = window.atlasTest = {commits: 0, seen: false, tasks: []};
  let previousMap;
  window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true, inject: () => 1, onCommitFiberUnmount() {},
    onCommitFiberRoot(_renderer, root) {
      const stack = [root.current];
      while (stack.length) {
        const fiber = stack.pop(), props = fiber.memoizedProps;
        if (props?.camera && props.memory && props.onRegion && props.onCity && props.full) {
          if (fiber !== previousMap && (fiber.flags & 1)) { state.seen = true; state.commits++; }
          previousMap = fiber;
          return;
        }
        if (fiber.sibling) stack.push(fiber.sibling);
        if (fiber.child) stack.push(fiber.child);
      }
    },
  };
  new PerformanceObserver(list => {
    for (const entry of list.getEntries()) state.tasks.push([entry.startTime, entry.duration]);
  }).observe({type: 'longtask', buffered: true});
  addEventListener('touchstart', () => {
    if (!state.armed || state.start != null) return;
    state.base = state.commits;
    state.start = performance.mark('atlas:start').startTime;
  }, {capture: true, passive: true});
  addEventListener('pointerup', () => {
    if (state.armed) state.transformed ||= !!document.querySelector('[data-map-layer]')?.style.transform;
  }, {capture: true, passive: true});
  addEventListener('touchend', event => {
    if (!state.armed || event.touches.length) return;
    state.end = performance.mark('atlas:end').startTime;
    state.delta = state.commits - state.base;
    state.armed = false;
    // Record motion before the browser's release animation or snap can do the work.
    state.atLift = {panel: state.panel.scrollTop, rail: state.rail.scrollLeft, cities: state.cities.scrollLeft};
  }, {capture: true, passive: true});
}

async function run(folder, label, reportOnly) {
  const dir = resolve(folder), output = resolve('dist/checks/smooth');
  mkdirSync(output, {recursive: true});
  const check = (ok, message) => {
    if (ok) return;
    console.warn(label + ' | ' + message);
    if (!reportOnly) failures.push(message);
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
  const bytes = gzipSync(readFileSync(fileFor(new URL(entry, root)))).length;
  console.log(label + ' | ' + dir + ' | first script gzip ' + bytes + ' bytes | ' + browser.version());
  check(bytes <= 505000, 'First script exceeds 505 KB gzip');
  const page = await browser.newPage({viewport: {width: 390, height: 844}, deviceScaleFactor: 3, hasTouch: true,
    isMobile: true, locale: 'en-US', colorScheme: 'light', serviceWorkers: 'block'});
  page.setDefaultTimeout(10000);
  page.on('pageerror', error => check(false, error.message));
  await page.addInitScript(instrument);
  await page.route('**/*', route => {
    const request = route.request(), path = fileFor(new URL(request.url()));
    return path && request.method() === 'GET' ? route.fulfill({path}) : route.abort();
  });
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', {rate: 4});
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
  await shot('light');
  const initialTop = await top();
  await city.evaluate(card => {
    let cities = card.parentElement;
    while (cities && !/auto|scroll/.test(getComputedStyle(cities).overflowX)) cities = cities.parentElement;
    if (!cities) throw Error('Missing city rail');
    Object.assign(window.atlasTest, {cities, panel: document.querySelector('[data-detents]'), rail: document.querySelector('[data-snap]')});
  });
  const cityLeft = () => page.evaluate(() => window.atlasTest.cities.scrollLeft);
  const lazy = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('[data-photo-card]')];
    return {cards: cards.length, loaded: cards.filter(card => card.querySelector('img[src]')).length};
  });
  console.log(label, 'rail photos at rest', lazy);
  check(lazy.loaded > 0 && lazy.loaded < lazy.cards, 'Expected visible photos with distant cards deferred');
  const filters = await page.locator('[data-map-layer], [data-map-layer] *').evaluateAll(nodes =>
    nodes.filter(el => getComputedStyle(el).filter !== 'none').length);
  check(!filters, 'Map artwork has a live CSS filter');
  const effects = await page.evaluate(() => {
    const blurred = [...document.querySelectorAll('*')].filter(el => {
      const style = getComputedStyle(el);
      return (style.backdropFilter || style.webkitBackdropFilter || 'none') !== 'none';
    });
    return {count: blurred.length, scrolling: blurred.some(el => {
      for (let n = el.parentElement; n; n = n.parentElement) {
        const style = getComputedStyle(n);
        if (/auto|scroll/.test(style.overflowX + ' ' + style.overflowY)) return true;
      }
      return false;
    })};
  });
  console.log(label, 'Discover backdrop filters', effects);
  check(effects.count <= 3 && !effects.scrolling, 'Excess blur or blur in scrolling content');
  check(await page.evaluate(() => window.atlasTest.seen), 'AtlasMap React commit probe did not attach');

  const touch = (type, touchPoints) => session.send('Input.dispatchTouchEvent', {type, touchPoints});
  async function gesture(name, points, duration) {
    const trace = [];
    const collect = ({value}) => { for (const event of value) trace.push(event); };
    session.on('Tracing.dataCollected', collect);
    await page.evaluate(() => {
      performance.clearMarks('atlas:start');
      performance.clearMarks('atlas:end');
      Object.assign(window.atlasTest, {armed: true, start: null, end: null, delta: null, transformed: false});
    });
    await session.send('Tracing.start', {categories: 'benchmark,cc,viz,devtools.timeline,disabled-by-default-devtools.timeline.frame,blink.user_timing',
      transferMode: 'ReportEvents'});
    await touch('touchStart', points(0));
    // Schedule against the clock, not a sleep after each protocol round trip.
    const start = performance.now(), steps = Math.ceil(duration * .1);
    const pending = [];
    for (let i = 1; i <= steps; i++) {
      const target = start + duration * i / steps;
      const wait = target - performance.now();
      if (wait > 0) await delay(wait);
      pending.push(touch('touchMove', points(i / steps)));
    }
    await Promise.all(pending);
    await touch('touchEnd', []);
    await page.waitForTimeout(160);
    const done = new Promise(resolve => session.once('Tracing.tracingComplete', resolve));
    await session.send('Tracing.end');
    await done;
    session.off('Tracing.dataCollected', collect);
    const {start: from, end, delta, tasks, atLift, transformed} = await page.evaluate(() => {
      const {start, end, delta, tasks, atLift, transformed} = window.atlasTest;
      return {start, end, delta, tasks, atLift, transformed};
    });
    const long = tasks.filter(([t, ms]) => t < end && t + ms > from && ms > 80);
    const stats = summarizeTrace(trace);
    console.log(label, name, {...stats, commits: delta, longTasksMs: long.map(([, ms]) => ms)});
    check(!long.length, name + ' had a task over 80 ms');
    check(stats.presented > 0 && stats.samples > 0, name + ' missing frame or compositor measurements');
    await page.waitForTimeout(650);
    return {...stats, commits: delta, atLift, transformed};
  }
  const swipe = (name, x, y, dx, dy, ms) => gesture(name, t => [{id: 1, x: x + dx * t, y: y + dy * t}], ms);
  async function onCard(locator, fraction) {
    const {x, y, width, height} = await locator.boundingBox();
    const point = {x: x + width * fraction, y: (Math.max(74, y) + Math.min(780, y + height)) / 2};
    check(await locator.evaluate((el, p) => el.contains(document.elementFromPoint(p.x, p.y)), point), 'Touch starts outside card');
    return point;
  }

  const before = await view();
  const drag = await swipe('map drag', 112, 155, 143, 92, 1500);
  check(drag.commits != null && drag.commits <= 2, 'More than two AtlasMap commits before release');
  check(drag.transformed, 'The map did not move its layer before pointer release');
  check(drag.fps >= 50, 'Map presented fewer than 50 frames per second');
  check(await view() !== before && Math.abs(await top() - initialTop) < 3, 'Map drag moved the panel or failed to pan');
  const p = await onCard(route, .52), atRest = await view();
  const scroll = await swipe('Discover scroll', p.x, p.y, 6, -245, 1050);
  check(scroll.drawMs != null && scroll.drawMs <= 1.5, 'Discover median compositor draw exceeds 1.5 ms');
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
  const crossing = await swipe('map across panel', 260, 245, -110, 220, 720);
  check(crossing.commits <= 2 && await view() !== atRest && Math.abs(await top() - initialTop) < 4, 'Drag changed owners over sheet');
  const r = await onCard(route, .85), railTop = await top(), x = await left(rail);
  const routeSwipe = await swipe('route rail', r.x, r.y, -250, -6, 850);
  check(routeSwipe.atLift.rail > x + 120 && await left(rail) > x + 120 && Math.abs(await top() - railTop) < 4, 'Rail failed to move independently');
  await page.waitForTimeout(550);
  const zoomBefore = await view();
  const pinch = await gesture('pinch', t => [{id: 1, x: 150 - 55 * t, y: 160}, {id: 2, x: 240 + 55 * t, y: 160}], 500);
  check(pinch.transformed && pinch.commits <= 2 && await view() !== zoomBefore, 'Pinch failed to settle once');
  const wheelBefore = await view();
  await page.mouse.move(190, 165);
  const wheelStart = await page.evaluate(() => ({time: performance.now(), commits: window.atlasTest.commits}));
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 30);
  const wheelEnd = await page.evaluate(() => ({time: performance.now(), commits: window.atlasTest.commits}));
  await page.waitForTimeout(400);
  check(await view() !== wheelBefore && wheelEnd.commits - wheelStart.commits <= 2, 'Wheel zoom failed to settle once');
  check(!await page.evaluate(([a, b]) => window.atlasTest.tasks.some(([t, ms]) => ms > 80 && t < b && t + ms > a),
    [wheelStart.time, wheelEnd.time]), 'Wheel zoom had a task over 80 ms');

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
    await shot(language === 'zh' ? 'chinese' : 'dark');
  }
  await page.close();
}
