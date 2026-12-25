import {cpuRate, root, sendPinch} from './gesture-input.mjs';
import {repeatCount} from './smooth-trace.mjs';

// Keep the original layer's markup at arming time. Copy styles outside the
// measurement, including rules inserted via CSSOM. Never copy the app shell.
export function readArtwork() {
  const {pinchMarkup} = window.atlasTest;
  if (!pinchMarkup) return null;
  const rules = Array.from(document.styleSheets, sheet =>
    Array.from(sheet.cssRules, rule => rule.cssText).join('\n')).join('\n');
  const root = document.documentElement;
  return {html: pinchMarkup, transform: window.atlasTest.pinchTransform, rules, theme: root.dataset.theme, lang: root.lang,
    className: root.className, style: root.style.cssText, base: document.baseURI};
}

// Runs in a fresh local document. Only these measurement listeners are
// needed. No import, React, camera, wheel handler, interpolation or inertia.
export function drivePinch({layer, x, y, host = window, clock = performance}) {
  let initial, started = false;
  const original = layer.style.transform === 'none' ? '' : layer.style.transform || '';
  const result = {updates: 0, scale: 1, initialTransform: original};
  const passive = {passive: true, capture: true};
  const position = ([a,b]) => ({
    span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
    x: (a.clientX + b.clientX) / 2 - x, y: (a.clientY + b.clientY) / 2 - y,
  });
  host.addEventListener('pointerdown', () => {
    if (!started) clock.mark('atlas:start');
    started = true;
  }, passive);
  host.addEventListener('touchstart', e => {
    if (e.touches.length === 2) initial = position(e.touches);
  }, passive);
  host.addEventListener('touchmove', e => {
    if (!initial || e.touches.length !== 2) return;
    const p = position(e.touches), k = p.span / initial.span;
    result.scale = k;
    result.updates++;
    layer.style.transform = 'translate3d(' + (p.x - initial.x * k) + 'px,' +
      (p.y - initial.y * k) + 'px,0) scale(' + k + ') ' + original;
  }, passive);
  host.addEventListener('touchend', e => {
    if (e.touches.length) return;
    clock.mark('atlas:end');
    result.finished = true;
  }, passive);
  return result;
}

async function prepare({bounds, artwork, transform}) {
  const html = document.documentElement;
  if (artwork) {
    const base = document.createElement('base');
    base.href = artwork.base;
    document.head.append(base);
    html.lang = artwork.lang;
    html.className = artwork.className;
    html.style.cssText = artwork.style;
    if (artwork.theme) html.dataset.theme = artwork.theme;
    const style = document.createElement('style');
    // Freeze the settled route stroke. No animation may present frames
    // independently of the two fingers.
    style.textContent = artwork.rules + '\n*,*::before,*::after{animation:none!important;transition:none!important}';
    document.head.append(style);
  }
  document.body.style.cssText = 'margin:0;overflow:hidden;touch-action:none';
  const stage = document.createElement('div');
  stage.style.cssText = 'position:fixed;inset:0;contain:strict;overflow:clip;touch-action:none';
  document.body.append(stage);
  // HTML serialization strips every JS listener. Use the actual route,
  // overscan, image, SVG paths, leaders and HTML labels at pinch start.
  const template = document.createElement('template');
  template.innerHTML = artwork?.html ?? '<div></div>';
  const layer = template.content.firstElementChild;
  if (!layer || layer.querySelector('script,iframe,canvas:not([hidden])')) throw Error('Unsupported pinch artwork');
  const {x, y, width, height} = bounds;
  Object.assign(layer.style, {position:'absolute', inset:'auto', left:x+'px', top:y+'px', width:width+'px',
    height:height+'px', transformOrigin:'0 0', willChange:'transform', transform:'none'});
  if (!artwork) layer.style.background = 'currentColor';
  stage.append(layer);
  const rect = layer.getBoundingClientRect();
  if (!width || !height || rect.width !== width || rect.height !== height || rect.x !== x || rect.y !== y)
    throw Error('Pinch reference bounds differ from map');
  const images = [...layer.querySelectorAll('img')];
  await Promise.all(images.map(img => img.decode()));
  const paths = layer.querySelectorAll('path').length;
  const markers = layer.querySelectorAll('[data-marker]').length;
  const svg = layer.querySelector('svg:has(path[role=button])');
  if (artwork && (!svg || !paths || !markers || !images.length)) throw Error('Incomplete map layer');
  layer.style.transform = artwork ? artwork.transform : transform;
  await document.fonts.ready;
  await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  return {images: images.length, paths, markers, viewBox: svg?.getAttribute('viewBox'),
    svgSize: svg && [svg.getAttribute('width'), svg.getAttribute('height')], dpr: devicePixelRatio};
}

async function measure(page, session, bounds, artwork, transform, startTrace) {
  // Keep the same foreground CDP target, DPR and local asset routing. A
  // same-origin empty document can load the export's relative fonts/images.
  const url = new URL('__pinch_reference__.html', root).href;
  await page.route(url, route => route.fulfill({contentType: 'text/html', body:
    '<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><body></body>'}), {times:1});
  await page.goto(url);
  await session.send('Emulation.setCPUThrottlingRate', {rate: cpuRate});
  const content = await page.evaluate(prepare, {bounds, artwork, transform});
  const layer = await page.locator('body > div > div').elementHandle();
  const state = await page.evaluateHandle(drivePinch, {layer, x:bounds.x, y:bounds.y});
  const finish = await startTrace(session);
  let input, stats;
  try {
    input = await sendPinch(session);
    await page.waitForFunction(result => result.finished, state);
  } finally {
    stats = await finish();
  }
  const motion = await state.jsonValue();
  const error = !stats.presented || !stats.samples || !motion.finished || !motion.updates ||
    Math.abs(motion.scale - 200 / 90) > .02 ? 'Incomplete pinch or missing frame measurements' : undefined;
  return {bounds, cpuRate, content, ...motion, ...input, ...stats, error};
}

export async function pinchReferences(page, session, bounds, artwork, startTrace, repeat) {
  const results = {};
  // Alternate order to expose warm-up bias. These results never enter
  // frameGate, the machine baseline, or the long-task strikes.
  for (const name of repeat % 2 ? ['plain', 'map'] : ['map', 'plain']) {
    try {
      if (name === 'map' && !artwork?.html) throw Error(artwork?.error ?? 'Missing map snapshot');
      results[name] = await measure(page, session, bounds, name === 'map' ? artwork : null, artwork?.transform ?? '', startTrace);
    } catch (error) {
      results[name] = {error: error.message};
    }
  }
  return results;
}

export function summarizePinches(runs) {
  return ['plain','map','app'].map(name => {
    const rates = runs.map(r => {
      const sample = name === 'app' ? r.gestures.pinch : r.pinchReferences[name];
      return sample && !sample.error && Number.isFinite(sample.fps) ? sample.fps : null;
    });
    const sorted = rates.length === repeatCount && !rates.includes(null) ? rates.toSorted((a,b) => a-b) : [];
    return {name, rates, medianFps: sorted[1] ?? null, lowestFps: sorted[0] ?? null,
      requirement: name === 'app' ? 'required' : 'recorded, not required'};
  });
}
