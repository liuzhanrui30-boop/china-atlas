// node tests/gesture-trace.mjs --label r9b7-after
// Use the same local Pages export (with external maps) as smooth-browser.mjs.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {cpuRate, onCard, openScene, pagesBuild, profiledMeasure, replay} from './gesture-input.mjs';
import {releaseWindowMs, repeatCount} from './smooth-trace.mjs';
import {sourceIndex, registrationProbe, topCalls} from './gesture-sources.mjs';
import {analyze} from './gesture-analysis.mjs';
import {unpack, writeReports} from './gesture-report.mjs';

const names = ['city scroll', 'city rail', 'pinch', 'wheel', 'Discover scroll', 'map drag'];
const {values} = parseArgs({options: {
  build: {type: 'string', default: 'dist/github-pages'}, label: {type: 'string'}, read: {type: 'string'},
}});
if (values.read) {
  console.log(JSON.stringify(unpack(JSON.parse(readFileSync(values.read, 'utf8')))));
} else {
  if (!/^[\w-]{1,64}$/.test(values.label ?? '')) throw Error('Supply --label NAME using letters, digits, _ or -');
  await run(values.build, values.label);
}

async function run(folder, label) {
  const build = pagesBuild(folder), sources = sourceIndex(build.fileFor);
  if (!sources.script(build.entry.href)?.map) throw Error('Re-export Pages with --source-maps external. See docs/r9b-gestures.md');
  const firstScriptGzipBytes = gzipSync(build.first).length;
  const browser = await chromium.launch({channel: process.env.ATLAS_BROWSER || 'chrome'});
  const errors = [];
  let stage = 'Build';
  function check(ok, message) {
    if (!ok) errors.push(stage + ' | ' + message);
  }
  check(firstScriptGzipBytes <= firstScriptLimit, 'First script exceeds '+firstScriptLimit+' gzip bytes');
  const reports = new Map(names.map(name => [name, {
    name, label, browser: browser.version(), cpuRate, entry: build.entry.pathname.split('/').at(-1), firstScriptGzipBytes, runs: [],
  }]));
  try {
    console.log(label, browser.version(), '4x CPU, first script gzip bytes', firstScriptGzipBytes);
    for (let repeat = 1; repeat <= repeatCount; repeat++) {
      stage = 'Profile ' + repeat;
      const scene = await openScene(browser, build.fileFor, check);
      const {session, page} = scene;
      await session.send('Profiler.enable');
      await session.send('Profiler.setSamplingInterval', {interval: 1000});
      const layers = await watchLayers(session);
      let leadIn;
      await replay(scene, check, profiledMeasure(scene, check, async (name, send) => {
        // Start at rail release. Capture the focus, route stroke and detail
        // load without waiting for any of them or inserting page probes.
        if (name === 'route rail') {
          await send();
          const deadline = performance.now() + releaseWindowMs;
          leadIn = await startCapture(session,'pinch');
          leadIn.layerData = await layers('pinch');
          await page.waitForTimeout(Math.max(0,deadline-performance.now()));
          return;
        }
        const report = reports.get(name);
        if (!report) return settle(page, send);
        const run = await profileInput(scene, name, send, sources, layers, check, leadIn);
        leadIn = undefined;
        if (!run) return;
        report.runs.push({repeat, ...run});
        console.log('Run', repeat, name, run.frames.length, 'intervals,', run.fps, 'fps with profiler');
      }));
      await page.close();
    }

    console.log('Separate untimed replay for exact V8 call counts');
    stage = 'Coverage';
    const scene = await openScene(browser, build.fileFor, check);
    const {session, page} = scene;
    await session.send('Profiler.enable');
    await session.send('Profiler.startPreciseCoverage', {callCount: true, detailed: false});
    await replay(scene, check, profiledMeasure(scene, check, async (name, send) => {
      if (!reports.has(name)) return settle(page, send);
      await session.send('Profiler.takePreciseCoverage');
      await send();
      const {result} = await session.send('Profiler.takePreciseCoverage');
      const calls = topCalls(result, sources);
      check(calls.length, 'Missing V8 call counts for ' + name);
      reports.get(name).calls = calls;
      await page.waitForTimeout(releaseWindowMs);
    }));
    await session.send('Profiler.stopPreciseCoverage');
    await page.close();

    console.log('Separate listener registration audit');
    stage = 'Listener audit';
    let inventory;
    const audit = await openScene(browser, build.fileFor, check, async (auditPage, cdp) => {
      auditPage.setDefaultTimeout(60000);
      inventory = await registrationProbe(cdp, build.entry, build.first, sources);
    });
    // Include the window listeners which only exist while a map pointer is down.
    await audit.session.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{id: 1, x: 112, y: 155}]});
    const mapListeners = await inventory(await nodeNames(audit.session));
    await audit.session.send('Input.dispatchTouchEvent', {type: 'touchCancel', touchPoints: []});
    // The scroll listeners only exist after the browser takes ownership.
    // Inspect them in this disposable page, outside all timed gestures.
    const {x, y} = await onCard(audit.route, .52, check);
    const top = await audit.top();
    for (const dy of [0, 32, 64, 96]) {
      await audit.session.send('Input.dispatchTouchEvent', {type: dy ? 'touchMove' : 'touchStart', touchPoints: [{id: 1, x, y: y - dy}]});
    }
    await audit.page.waitForFunction(y => document.querySelector('[data-detents]').scrollTop > y, top);
    const scrollListeners = await inventory(await nodeNames(audit.session));
    await audit.session.send('Input.dispatchTouchEvent', {type: 'touchCancel', touchPoints: []});
    await audit.session.send('Debugger.disable');
    await audit.page.close();
    for (const report of reports.values()) {
      const listeners = /scroll|rail/.test(report.name) ? scrollListeners : mapListeners;
      const types = new Set(report.runs.flatMap(run => Object.keys(run.dispatches)));
      report.listeners = Object.fromEntries([...types].map(type => [type, listeners(type)]));
      for (const [type, info] of Object.entries(report.listeners)) {
        if (!info.registeredAt.length) console.warn(report.name, type, 'No registration breakpoint hit. Check CDP handler owners.');
      }
    }
  } catch (error) {
    check(false, error.message);
  } finally {
    await browser.close().catch(error => check(false, error.message));
  }
  const dir = resolve('dist/review/gestures', label);
  const {count, bytes} = writeReports(dir, [...reports.values()], errors);
  console.log(dir, count, 'files,', bytes, 'bytes. Use smooth-browser.mjs for the gate.');
}

async function settle(page, send) {
  await send();
  await page.waitForTimeout(releaseWindowMs);
}

async function nodeNames(session, artwork) {
  // No page-side observation or DOM writes. Retain only structural labels.
  const {documents, strings} = await session.send('DOMSnapshot.captureSnapshot', {computedStyles: []});
  const names = new Map();
  for (const {nodes} of documents) {
    const markers = new Set(), strokes = new Set(), details = new Set(), map = new Set();
    // Identify the existing regional detail group by its sea rectangle.
    nodes.backendNodeId.forEach((_, i) => {
      if (strings[nodes.nodeName[i]].toLowerCase() === 'rect') details.add(nodes.parentIndex[nodes.parentIndex[i]]);
    });
    nodes.backendNodeId.forEach((id, i) => {
      const attrs = nodes.attributes[i] ?? [];
      const keys = attrs.filter((_, j) => j % 2 === 0).map(k => strings[k])
        .filter(k => /^data-(?:rail|snap|photo-card|detents|map-layer|map-frame|marker|live|spacer|line)$/.test(k));
      const root = attrs.some((k, j) => j % 2 === 0 && strings[k] === 'id' && strings[attrs[j+1]] === 'root');
      const tag = strings[nodes.nodeName[i]].toLowerCase();
      if (keys.includes('data-map-layer') || map.has(nodes.parentIndex[i])) map.add(i);
      if (artwork && map.has(i)) {
        if (tag==='path') artwork.paths++;
        if (tag==='rect') artwork.detail = true;
        if (tag==='svg') {
          const key = attrs.findIndex((v,j)=>!(j%2) && strings[v].toLowerCase()==='viewbox');
          if (key>=0) artwork.viewBox = strings[attrs[key+1]];
        }
      }
      // A label's text or halo can own a layer independently of its button.
      const inMarker = markers.has(nodes.parentIndex[i]);
      if (inMarker || keys.includes('data-marker')) markers.add(i);
      if (strokes.has(nodes.parentIndex[i]) || keys.includes('data-line')) strokes.add(i);
      if (details.has(nodes.parentIndex[i])) details.add(i);
      names.set(id, tag + (root ? '#root' : '') +
        keys.map(k => '[' + k + ']').join('') + (inMarker ? ' in [data-marker]' :
          strokes.has(i) ? ' in route' : map.has(i) && details.has(i) ? ' in detail' : ''));
    });
  }
  return names;
}

async function watchLayers(session) {
  // LayerTree events lack timestamps. Align receipt times to Chrome's
  // monotonic clock outside input. Timed paint/raster records come directly
  // from the trace. Tree diffs additionally catch transform-only updates.
  await session.send('Performance.enable');
  const owners = new Map();
  let before = new Map(), offset = 0, changes = [], latest, trees;
  const record = ids => {
    if (ids.length) changes.push({ts: performance.now() * 1000 + offset, ids});
  };
  session.on('LayerTree.layerTreeDidChange', ({layers}) => {
    if (!layers) return;
    latest = layers;
    trees?.push({ts: performance.now() * 1000 + offset, layers});
    const after = new Map(), changed = [];
    for (const layer of layers) {
      const id = layer.layerId, state = JSON.stringify(layer);
      if (layer.backendNodeId) owners.set(id, layer.backendNodeId);
      if (before.get(id) !== state) changed.push(id);
      after.set(id, state);
    }
    for (const id of before.keys()) if (!after.has(id)) changed.push(id);
    if (before.size) record(changed);
    before = after;
  });
  session.on('LayerTree.layerPainted', ({layerId,clip}) => {
    record([layerId]);
    if (clip && trees) changes.at(-1).clip = clip;
  });
  await session.send('LayerTree.enable');
  return async name => {
    const start = performance.now();
    const {metrics} = await session.send('Performance.getMetrics');
    const stamp = metrics.find(m => m.name === 'Timestamp')?.value;
    if (!Number.isFinite(stamp)) throw Error('No Chrome monotonic clock for layer changes');
    offset = stamp * 1e6 - (performance.now() + start) * 500;
    changes = [];
    trees = name === 'pinch' ? (latest ? [{ts:-Infinity, layers:latest}] : []) : undefined;
    return {layerChanges: changes, layerOwners: owners, trees};
  };
}

async function startCapture(session, name) {
  const events = [];
  const collect = ({value}) => { for (const event of value) events.push(event); };
  session.on('Tracing.dataCollected', collect);
  await session.send('Tracing.start', {
    categories: ['benchmark', 'cc', 'viz', ...(name === 'pinch' ? ['gpu'] : []),
      ...(['pinch','map drag'].includes(name) ? ['v8','blink.animations'] : []),
      'toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline',
      'disabled-by-default-devtools.timeline.frame', 'disabled-by-default-devtools.timeline.stack',
      'disabled-by-default-devtools.timeline.invalidationTracking'].join(','),
    transferMode: 'ReportEvents',
  });
  return {events, collect};
}

async function profileInput({page, session}, name, send, sources, layers, check, leadIn) {
  // Include preparation and the full task containing first contact. Frame
  // accounting still starts at the first dispatch, never at trace start.
  if (name === 'map drag') leadIn = await startCapture(session, name);
  const artwork = name==='pinch' ? {paths:0,detail:false} : undefined;
  const nodes = await nodeNames(session,artwork);
  const layerData = leadIn?.layerData ?? await layers(name);
  const {events, collect} = leadIn ?? await startCapture(session, name);
  await session.send('Profiler.start');
  const sent = await send();
  await page.waitForTimeout(releaseWindowMs);
  const {profile} = await session.send('Profiler.stop');
  const complete = new Promise(resolve => session.once('Tracing.tracingComplete', resolve));
  await session.send('Tracing.end');
  const {dataLossOccurred} = await complete;
  session.off('Tracing.dataCollected', collect);
  if (dataLossOccurred) return check(false, 'Trace buffer overflow for ' + name);
  for (const [id, label] of await nodeNames(session)) nodes.set(id, label);
  try {
    const {sentMoves, ...input} = sent;
    return {sent: sentMoves, ...input, artwork, ...analyze({name, events, profile, sources, nodes, ...layerData})};
  } catch (error) {
    // This trace is closed. Keep profiling the other gestures and repeats.
    check(false, name + ' | ' + error.message);
  }
}
