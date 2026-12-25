// A separate, untimed structural trace. Run against each export without
// changing the gate, its input, the app or the measured CPU profiles.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import {cpuRate, openScene, pagesBuild, profiledMeasure, replay} from './gesture-input.mjs';
import {pinchReferences} from './pinch-baseline.mjs';
import {releaseWindowMs, summarizeTrace} from './smooth-trace.mjs';
import {compareGeometry, describeLayers, layerTable, markerGeometry, rendererWork, surfaces, watchWrites} from './layer-analysis.mjs';

const {values:{build, label, compare}} = parseArgs({options:{
  build:{type:'string',default:'dist/github-pages'}, label:{type:'string'}, compare:{type:'string'},
}});
function folder(id) {
  if (!/^[\w-]{1,64}$/.test(id ?? '')) throw Error('Supply --label NAME using letters, digits, _ or -');
  return resolve('dist/review/layers',id);
}
const dir = folder(label);
if (compare === label) throw Error('Supply a different label for the new capture');
const before = compare ? JSON.parse(readFileSync(resolve(folder(compare),'layers.json'),'utf8')) : undefined;
const {first,fileFor,entry} = pagesBuild(build);
const browser = await chromium.launch({channel:process.env.ATLAS_BROWSER || 'chrome'});
const errors = [];
const report = {label,browser:browser.version(),cpuRate,entry:entry.pathname.split('/').at(-1),
  firstScriptGzipBytes:gzipSync(first).length,errors};
function check(ok, message) {
  if (!ok) errors.push(message);
}

// Read the exact pre-pinch artwork in the audit tab. No new listeners,
// script or global variables in the copy. pinchReferences creates the
// same local reference documents and sends the gate's normal pinch.
function copyArtwork() {
  const layer = document.querySelector('[data-map-layer]');
  const {x,y,width,height} = layer.getBoundingClientRect();
  const root = document.documentElement;
  return {bounds:{x,y,width,height},artwork:{
    html:layer.outerHTML,transform:layer.style.transform,theme:root.dataset.theme,lang:root.lang,
    className:root.className,style:root.style.cssText,base:document.baseURI,
    rules:Array.from(document.styleSheets,s=>Array.from(s.cssRules,r=>r.cssText).join('\n')).join('\n'),
  }};
}

async function capture({page,session}, name) {
  const trees = [], events = [];
  const changed = ({layers}) => { if (layers?.length) trees.push(layers); };
  const collect = ({value}) => { for (const e of value) events.push(e); };
  session.on('LayerTree.layerTreeDidChange',changed);
  await session.send('LayerTree.enable');
  const styles = await page.evaluate(surfaces);
  const snapshot = await session.send('DOMSnapshot.captureSnapshot',{computedStyles:[],includePaintOrder:true});
  session.on('Tracing.dataCollected',collect);
  await session.send('Tracing.start',{categories:[
    'benchmark','cc','viz','blink','blink.graphics','blink.user_timing','devtools.timeline',
    'disabled-by-default-devtools.timeline','disabled-by-default-devtools.timeline.frame',
    'disabled-by-default-blink.debug','disabled-by-default-blink.debug.paint',
    'disabled-by-default-blink.debug.display_items','disabled-by-default-cc.debug',
  ].join(','),transferMode:'ReportEvents'});
  return async () => {
    const done = new Promise(resolve=>session.once('Tracing.tracingComplete',resolve));
    await session.send('Tracing.end');
    const {dataLossOccurred} = await done;
    session.off('Tracing.dataCollected',collect);
    session.off('LayerTree.layerTreeDidChange',changed);
    await session.send('LayerTree.disable');
    check(!dataLossOccurred,name+' structural trace overflow');
    events.sort((a,b)=>a.ts-b.ts);
    const tree = describeLayers(snapshot,trees);
    const work = rendererWork(events);
    report[name] = {styles,tree,...work};
    console.log(name,tree.total,'layers',work.chunks.readings.length ? work.chunks.readings : 'paint chunk count unavailable');
    if (name !== 'app') return summarizeTrace(events);
  };
}

try {
  const scene = await openScene(browser,fileFor,check);
  const {page,session} = scene;
  let reference;
  await replay(scene,check,profiledMeasure(scene,check,async (name, send) => {
    const pinch = name === 'pinch', drag = name === 'map drag';
    if (pinch) {
      reference = await page.evaluate(copyArtwork);
      report.atRest = await page.evaluate(markerGeometry);
    }
    // The previous profiledMeasure has observed a settled pinch. Capture
    // its hit targets before the first zoomed drag moves them again.
    if (name === 'zoomed map drag') report.zoomed = await page.evaluate(markerGeometry);
    const observer = pinch || drag ? await page.evaluateHandle(watchWrites) : undefined;
    const finish = pinch ? await capture(scene,'app') : undefined;
    try {
      await send();
    } finally {
      await finish?.();
    }
    await page.waitForTimeout(releaseWindowMs);
    if (observer) {
      const writes = await observer.evaluate(stop=>stop());
      await observer.dispose();
      report[pinch?'pinch':'drag'] = writes;
      check(writes.input['camera.style']>0, name+' made no camera writes');
      check(writes.maxWritesPerStamp===1, name+' expected one camera write per active frame');
      check(Object.keys(writes.input).every(k=>k==='camera.style'),name+' had other writes during input');
    }
  }));
  const {bounds,artwork} = reference;
  report.bounds = bounds;
  check(report.atRest?.targets.length && report.zoomed?.targets.length,'Missing visible pinch targets');
  const refs = await pinchReferences(page,session,bounds,artwork,async () =>
    capture(scene,await page.locator('[data-map-layer]').count() ? 'map':'plain'),1);
  for (const [name,r] of Object.entries(refs)) check(!r.error,name+' | '+r.error);
  if (before) {
    check(before.browser===report.browser && before.cpuRate===cpuRate,'Browser or CPU brake changed');
    check(JSON.stringify(before.bounds)===JSON.stringify(bounds),'Map size or position changed');
    for (const stage of ['atRest','zoomed']) {
      const issue = compareGeometry(before[stage],report[stage]);
      if (issue) check(false,stage+' | '+issue);
    }
  }
} catch (error) {
  check(false,error.message);
} finally {
  await browser.close();
  mkdirSync(dir,{recursive:true});
  writeFileSync(resolve(dir,'layers.json'),JSON.stringify(report,null,2)+'\n');
  writeFileSync(resolve(dir,'layers.md'),layerTable(report,before));
  console.log(dir);
}
if (errors.length) throw Error(errors.join('\n'));
