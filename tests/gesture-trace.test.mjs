import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdtempSync, readdirSync, readFileSync, rmdirSync, unlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {analyze} from './gesture-analysis.mjs';
import {registrationProbe, registrationSites, sourceIndex, topCalls, topSelf} from './gesture-sources.mjs';
import {pinchBudget, renderReports, unpack, writeReports} from './gesture-report.mjs';

test('Metro external source maps resolve both Blink and V8 positions and exact JS calls', t => {
  const dir = mkdtempSync(join(process.cwd(), 'trace-test-'));
  const path = join(dir, 'index-test.js'), url = 'https://example.invalid/index-test.js';
  writeFileSync(path, 'first\nfunction a(){}');
  writeFileSync(path + '.map', JSON.stringify({version: 3, names: ['draw'], sources: ['src/mapMotion.ts'], mappings: ';AAAAA'}));
  t.after(() => { unlinkSync(path + '.map'); unlinkSync(path); rmdirSync(dir); });
  const index = sourceIndex(u => u.href === url ? path : undefined);
  const site = 'draw src/mapMotion.ts:1:1';
  assert.equal(index.locate({url, lineNumber: 2, columnNumber: 1}, true), site);
  assert.equal(index.locate({url, lineNumber: 1, columnNumber: 0}), site);
  assert.deepEqual(topCalls([{url, functions: [
    {functionName: 'b', ranges: [{startOffset: 0, count: 3}]},
    {functionName: 'a', ranges: [{startOffset: 6, count: 177}, {startOffset: 7, count: 250}]},
  ]}], index, 1), [[177, site]]);
});

test('registration audit uses literal and delegated registrations, excluding unrelated listeners', () => {
  const sites = registrationSites('node.addEventListener("wheel",f);n.addEventListener("online",g);\nroot.addEventListener(t,h,true)');
  assert.deepEqual(sites, [
    {lineNumber: 0, columnNumber: 5, type: 'wheel', variable: undefined},
    {lineNumber: 1, columnNumber: 5, type: undefined, variable: 't'},
  ]);
});

test('registration audit associates a delegated site with handler targets and releases every breakpoint', async () => {
  const handlers = {}, calls = [];
  const session = {
    on(name, fn) { handlers[name] = fn; },
    async send(method, opts) {
      calls.push(method);
      if (method === 'Debugger.setBreakpointByUrl') return {breakpointId:'id'};
      if (method === 'Debugger.evaluateOnCallFrame') {
        assert.equal(opts.expression, 'kind');
        assert.equal(opts.throwOnSideEffect, true);
        return {result:{value:'scroll'}};
      }
      if (method === 'Runtime.evaluate') return {result:{objectId:opts.expression}};
      if (method === 'DOMDebugger.getEventListeners') return {listeners: opts.objectId === 'window' ? [] : [
        {type:'scroll', backendNodeId:9, scriptId:'42', useCapture:true, passive:true, lineNumber:8},
      ]};
    },
  };
  const entry = new URL('https://example.invalid/index.js');
  const locate = e => e.url.split('/').at(-1) + ':' + (e.lineNumber+1);
  const inventory = await registrationProbe(session, entry, 'root.addEventListener(kind, fn)', {locate});
  handlers['Debugger.scriptParsed']({scriptId:'42', url:entry.href});
  await handlers['Debugger.paused']({hitBreakpoints:['id'], callFrames:[{callFrameId:'top'}]});
  const listeners = await inventory(new Map([[9, 'div#root']]));
  assert.deepEqual(listeners('scroll'), {registeredAt:['index.js:1'], owners:['div#root capture passive index.js:9']});
  assert.deepEqual(listeners('wheel'), {registeredAt:[], owners:[]});
  assert.ok(calls.includes('Debugger.resume'));
});

const sources = {locate: d => d.functionName + ':' + d.lineNumber};
const profile = {
  nodes: ['(idle)', 'zoom', 'paint'].map((functionName, i) => ({id: i, callFrame: {functionName, lineNumber: i+10}})),
  samples: [0, 1, 2, 1], timeDeltas: [0, 500, 2000, 1000], startTime: 0, endTime: 20200,
};
test('sampled self time counts only leaf intervals inside input, separately from invocation counts', () => {
  assert.deepEqual(topSelf(profile, 1000, 4000, sources), [[2, 'zoom:11'], [1, 'paint:12']]);
  assert.throws(() => topSelf(profile, 25000, 26000, sources), /clock/);
});

const event = (name, ts, dur = 0, data = {}, tid = 1) => ({pid: 5, tid, name, ts, dur, args: {data}, ph: 'X'});
const input = (type, ts, dur) => event('EventDispatch', ts, dur, {type});
function fixture() {
  return {
    name: 'pinch', sources, profile,
    nodes: new Map([[12, 'svg'], [23, 'div[data-map-layer]']]),
    layerOwners: new Map([['17', 23]]), layerChanges: [{ts: 14000, ids: ['17']}],
    events: [
      input('pointerdown', 1000, 6000), event('BeginFrame', 1000), event('DrawFrame', 2000),
      event('FunctionCall', 1300, 5500, {functionName:'outer', lineNumber:1}),
      event('FunctionCall', 1400, 300, {functionName:'nested', lineNumber:2}),
      event('UpdateLayoutTree', 2000, 1000),
      {...event('Layout', 3000, 1000), args:{beginData:{stackTrace:[{functionName:'readBounds', lineNumber:7}]}}},
      event('FunctionCall', 6900, 100, {functionName:'second', lineNumber:3}),
      event('FireAnimationFrame', 7000, 6000), event('Paint', 10000, 2000, {nodeId:12}),
      event('BeginFrame', 11000), event('DrawFrame', 12000),
      event('Layerize', 13000, 1000), {...event('Commit', 14000), ph:'B'}, {...event('Commit', 15000), ph:'E'},
      {...event('thread_name', 0, 0, {}, 2), ph:'M', args:{name:'Compositor'}},
      event('RunTask', 8000, 5000, {}, 2), event('LayerTreeHostImpl::DrawLayers', 8500, 800, {}, 2),
      event('RasterTask', 10000, 2000, {layerId:4}, 3), event('RasterTask', 10500, 2000, {}, 4),
      { ...event('Paint', 3000, 5000, {nodeId:555}), pid: 11 },
      input('pointermove', 16000, 1000), input('pointermove', 18000, 1000), input('touchend', 20000, 1000),
      event('Layout', 22000, 1000), event('Paint', 22000, 1000, {nodeId:555}),
    ],
  };
}

test('frame accounting splits straddling spans, avoids nested double counting and separates worker time', () => {
  const run = analyze(fixture());
  assert.equal(run.clock, 'BeginFrame');
  assert.equal(run.presented, 2);
  assert.equal(run.frames.length, 2);
  // length, event including listeners, other JS, style, layout, layerize, paint, raster, commit, compositor, JS entries
  assert.deepEqual(run.frames[0].slice(0, 11), [10, 4, 3, 1, 1, 0, 1, 1.5, 0, 3, 3]);
  assert.deepEqual(run.frames[1].slice(0, 11), [10, 3, 1, 0, 0, 1, 1, 2.5, 1, 2, 0]);
  assert.deepEqual(run.nodeSets[run.frames[0].at(-2)], [12]);
  assert.deepEqual(run.layerSets[run.frames[0].at(-1)], ['4']);
  assert.deepEqual(run.layerSets[run.frames[1].at(-1)], ['17']);
  assert.deepEqual(run.layerNames, {'17':'div[data-map-layer]'});
  assert.deepEqual(run.nodeNames, {'12':'svg'});
  assert.equal(run.totals.Commit, 1);
  assert.equal(run.totals.Layout, 1);
});

test('listener counts preserve dispatch order, skip nested JS and show forced layout origins', () => {
  const run = analyze(fixture());
  assert.deepEqual(run.dispatchFrames.pointermove, [1, 1]);
  assert.deepEqual(run.callbacks, ['outer:1','second:3']);
  assert.deepEqual(run.dispatches.pointerdown, [[1,[0,1]]]);
  assert.deepEqual(run.dispatches.pointermove, [[2,[]]]);
  assert.deepEqual(run.forced, [[0, 'UpdateLayoutTree', 1, 'in outer:1'], [0, 'Layout', 1, 'readBounds:7']]);
});

test('pinch timing preserves uneven individual dispatches and callback times without inventing pairs', () => {
  const data = fixture();
  data.events.push(event('EventDispatch', 19600, 100, {type:'pointermove', pointerId:9}));
  const run = analyze(data);
  assert.deepEqual(run.pinch, {moveMs: [15,17,18.6], pointerIds: [null,null,9], callbackMs: [6]});
  assert.equal(analyze({...fixture(), name:'map drag'}).pinch, undefined);
});

test('first contact retains pre-press invalidations and tile owners without charging preparation to input',()=>{
  for (const name of ['pinch','map drag']) {
    const data = {...fixture(),name};
    data.layerChanges.push({ids:['17'],ts:700,clip:{x:5,y:7,width:390,height:304}},
      {ids:['99'],ts:900,clip:{x:1,y:2,width:10,height:20}});
    const tracking = (ts,nodeId,reason)=>({...event('PaintInvalidationTracking',ts,0,
      {nodeId,reason,stackTrace:[{functionName:'install',lineNumber:4}]}),ph:'I'});
    data.events.push(event('RunTask',100,6900),tracking(200,12,'geometry'),event('Paint',600,100,{nodeId:12}),
      tracking(3000,12,'style'), tracking(16000,23,'transform'), tracking(23000,23,'after'),
      {...tracking(3000,12,'wrong renderer'),pid:6}, event('MajorGC',14500,5500));
    for (let i=0;i<24;i++) data.events.push({...event('RasterTask',12000+i,10,{},3),
      args:{tileData:{tileId:i,layerId:17}}});
    const {tasks,totals} = analyze(data);
    assert.equal(totals.Paint,1);
    assert.equal(tasks.contact.atMs,-.9);
    assert.equal(tasks.contact.durationMs,6.9);
    const {before,press,moving,firstMoveMs} = tasks.onset;
    assert.deepEqual(tasks.onset.mapPaints,[{receivedMs:-.3,layer:'17',rect:[5,7,390,304]}]);
    assert.equal(firstMoveMs,15);
    assert.deepEqual(before.rows.map(r=>[r.kind,r.first]),[['PaintInvalidation',-.8],['Paint',-.4]]);
    assert.deepEqual(press.rows.filter(r=>r.kind==='PaintInvalidation').map(r=>[r.target,r.reason,r.site]),
      [['svg','style','install:4']]);
    assert.deepEqual(press.rows.find(r=>r.tiles),{kind:'RasterTask',target:'17 div[data-map-layer]',site:'',
      first:11,last:11.02,count:24,tiles:24,reason:''});
    assert.equal(press.rows.find(r=>r.kind==='MajorGC').reason,'5.5 ms');
    assert.deepEqual(moving.rows.map(r=>r.reason),['transform']);
    const clean = fixture();
    clean.events = clean.events.filter(e=>!['Paint','RasterTask'].includes(e.name));
    const onset = analyze({...clean,name}).tasks.onset;
    assert.equal(onset.press.rows.some(r=>/Raster|Paint/.test(r.kind)),false);
  }
});

test('pinch gaps use the gate counter, distinguish GPU and compositor work, and retain the lift and post-lift layouts', () => {
  const data = fixture();
  const gpu = (e) => ({...e,pid:31,tid:7});
  data.events.push(
    event('DrawFrame', 2000), event('DroppedFrame', 5600), {...event('DrawFrame', 6000),pid:99},
    event('RunTask', 500, 4500), event('Nested::RunTask', 3000, 1000),
    event('RunTask', 11000, 2000), input('pointerup', 19100, 100),
    gpu({...event('thread_name', 0), ph:'M', args:{name:'CrGpuMain'}}),
    gpu(event('RunTask', 5000, 2500)), gpu(event('DirectRenderer::DrawFrame', 5500, 500)),
    {...event('RasterTask', 7000, 2000, {}, 4),args:{tileData:{tileId:1,layerId:17}}},
    {...event('RasterTask', 8000, 2000, {}, 4),args:{tileData:{tileId:1,layerId:17}}});
  const map = {backendNodeId:23, width:390, height:304, paintCount:2};
  data.nodes.set(30, 'button[data-marker]');
  data.profile = {...profile, endTime:24000};
  data.trees = [{ts:0,layers:[map]}, {ts:9000,layers:[
    {...map,transform:[0,1.75,0,0]}, {backendNodeId:30,transform:[.7,0,0,0]}]},
    {ts:22000,layers:[]}];
  const {diagnosis:d, presented, dropped} = analyze(data);
  assert.equal(presented, 2);
  assert.equal(dropped, 1);
  assert.deepEqual(d.gaps, [[1,11,1,4,4,6.5,4,1,2.5,.5,1.75]]);
  assert.deepEqual(d.layerCount, [1,2]);
  assert.deepEqual(d.mapScale, [1,1.75]);
  assert.deepEqual(d.markerLayerCount, [0,1]);
  assert.deepEqual(d.markerScale, [.7,.7]);
  assert.deepEqual(d.mapSizes, ['390x304']);
  assert.deepEqual(d.mapPaintCounts, [2,2]);
  assert.equal(d.firstLiftMs, 18.1);
  assert.deepEqual(d.layouts, [[2,1],[21,1]]);
  assert.equal(d.afterRelease.Layout.count, 1);
  assert.equal(d.afterRelease.Paint.count, 1);
  assert.deepEqual(d.afterReleaseSelfMs, [[3, 'zoom:11']]);
  assert.equal(d.tileIds, 1);
});

test('a busy pinch gap identifies individual main tasks, dispatch nesting and the separate release task', () => {
  const data = fixture();
  data.events.push(event('RunTask', 1000, 6000), event('Nested::RunTask',1300,5500),
    {...event('ThreadControllerImpl::RunTask', 7000,6000), args:{src_func:'BeginMainFrame'}},
    event('RunTask', 20500, 4000), event('FunctionCall', 21200,300, {functionName:'install',lineNumber:7}));
  data.profile = {...profile,endTime:24000};
  const {tasks} = analyze(data);
  const gap = tasks.gaps[0];
  assert.equal(gap.count, 2);
  assert.equal(gap.totalMs, 10);
  assert.equal(gap.largest[0].durationMs, 6);
  assert.equal(gap.largest[0].overlapMs, 5);
  assert.deepEqual(gap.largest[0].dispatch, [['pointerdown',5,['outer:1','second:3']]]);
  assert.deepEqual(gap.largest[0].phases,{EventDispatch:5});
  assert.deepEqual(gap.largest[0].selfMs, [[4,'zoom:11'],[1,'paint:12']]);
  assert.equal(gap.largest[1].name, 'ThreadControllerImpl::RunTask BeginMainFrame');
  assert.deepEqual(gap.largest[1].phases,{FireAnimationFrame:5});
  assert.equal(tasks.release[0].overlapMs, 3.5);
  assert.deepEqual(tasks.release[0].selfMs, [[3,'zoom:11']]);
  assert.deepEqual(analyze({...data,name:'map drag'}).tasks.release, tasks.release);
});

test('missing thread, scale and tile metadata are unknown, never evidence of idle hardware', () => {
  const {diagnosis:d} = analyze(fixture());
  assert.deepEqual(d.gaps, [[1,11,0,null,4,3.5,2,null,null,null,null]]);
  assert.equal(d.gpuMainMs, null);
  assert.equal(d.tileIds, null);
  assert.equal(d.layerCount, null);
  assert.equal(d.firstLiftMs, null);
});

test('Chrome frame clocks fall back to renderer draws or unique pipeline reports', () => {
  const data = fixture();
  const events = data.events.filter(e => e.name !== 'BeginFrame');
  assert.equal(analyze({...data, events}).clock, 'DrawFrame/DroppedFrame');
  const pipeline = events.filter(e => e.name !== 'DrawFrame');
  for (const [ts, frame_sequence, state] of [[1000,1,'PRESENTED'], [11000,2,'DROPPED'], [11100,2,'PRESENTED']]) {
    pipeline.push({...event('PipelineReporter', ts), args: {chrome_frame_reporter: {frame_sequence, state}}});
  }
  const run = analyze({...data, events:pipeline});
  assert.equal(run.clock, 'PipelineReporter');
  assert.equal(run.diagnosis.source, 'PipelineReporter');
  assert.deepEqual(run.diagnosis.gaps[0].slice(0,3), [0,10.1,0]);
  assert.equal(run.presented, 2);
  assert.equal(run.frames.length, 2);
});

test('missing frames, missing releases and abbreviated wheel traces cannot look successful', () => {
  const data = fixture();
  assert.throws(() => analyze({...data, events:data.events.filter(e => !e.name.endsWith('Frame'))}), /frame boundaries/);
  assert.throws(() => analyze({...data, events:data.events.filter(e => e.args.data?.type !== 'touchend')}), /input stream/);
  assert.throws(() => analyze({...data, name:'wheel', events:[input('wheel', 0, 12),input('wheel', 220000, 10)]}), /one second/);
});

test('pinch budget reconciles elapsed time without double counting parallel tasks or inventing gaps', () => {
  const run = {ms:20, frames:[[20,2,1,1,0,4,1,6,2,3,0,0,0]],diagnosis:{mainTaskMs:17,gpuMainMs:19}};
  const b = pinchBudget(run);
  assert.equal(b.other,6);
  assert.equal(b.outside,3);
  assert.equal(b.gpu,19);
  assert.equal(b.raster,6);
  assert.equal(b.event+b.script+b.style+b.layout+b.layerize+b.paint+b.commit+b.other+b.outside,b.total);
  const unknown = pinchBudget({...run,diagnosis:{mainTaskMs:null}});
  assert.equal(unknown.other,null);
  assert.equal(unknown.outside,null);
  assert.equal(unknown.remainder,9);
});

test('six reports retain all three runs and all frames below 200 KB including the tables', () => {
  const names = ['Discover scroll','map drag','city scroll','city rail','pinch','wheel'];
  const run = analyze(fixture());
  const reports = names.map(name => ({name, cpuRate:4, browser:'fixture', calls:[[5,'mapMotion.ts:26']],
    runs:[run,run,run], listeners:{pointerdown:{registeredAt:['mapInput.ts:71'], owners:['div']}}}));
  assert.throws(() => renderReports([{...reports[0], runs:[run]}]), /Incomplete/);
  for (const copies of [1, 500]) {
    run.frames = Array.from({length: copies}, () => run.frames.slice(0, 2)).flat();
    const {files, bytes} = renderReports(reports);
    assert.equal(files.size, 12);
    assert.ok(bytes < 200000);
    assert.equal(bytes, [...files.values()].reduce((n, item) => n + Buffer.byteLength(item), 0));
    assert.match(files.get('city-scroll.md'), /mapInput\.ts:71/);
    assert.match(files.get('pinch.md'), /Work per presented frame/);
    assert.match(files.get('pinch.md'), /Presentation gaps/);
    assert.match(files.get('pinch.md'), /Invalidation at contact/);
    assert.match(files.get('pinch.md'), /\| 1 \| 2 \| 2 \| 0 \| 0 \| 0 \| 1 \| 1 \|/);
    const report = unpack(JSON.parse(files.get('map-drag.json')));
    assert.equal(report.runs.length, 3);
    assert.deepEqual(report.runs[2].frames, run.frames);
    assert.equal(report.columns.length, run.frames[0].length);
  }
});

test('profile and coverage failures are saved with all twelve files before returning failure', t => {
  const dir = mkdtempSync(join(process.cwd(), 'trace-test-'));
  t.after(() => {
    for (const file of readdirSync(dir)) unlinkSync(join(dir, file));
    rmdirSync(dir);
  });
  const run = {...analyze(fixture()), pairTimesMs:[10,20,45], startAckMs:40};
  const reports = ['Discover scroll','map drag','city scroll','city rail','pinch','wheel']
    .map(name => ({name, cpuRate:4, browser:'fixture', runs:[run,run,run]}));
  const issues = ['Profile 3 | zoomed map drag lost the pointer or stopped short',
    'Coverage | Wheel did not apply the full zoom distance'];
  assert.throws(() => writeReports(dir, reports, issues), /Diagnostic files saved/);
  assert.equal(readdirSync(dir).length, 12);
  for (const file of readdirSync(dir)) {
    const body = readFileSync(join(dir, file), 'utf8');
    if (file.endsWith('.json')) {
      const report = unpack(JSON.parse(body));
      assert.deepEqual(report.failures, issues);
      assert.deepEqual(report.runs[2].frames, run.frames);
    } else {
      for (const failure of issues) assert.ok(body.includes(failure));
      if (file === 'pinch.md') assert.match(body, /\| 1 \| 40 \| 3 \| 25.00 \| 15 \| 2.00 \| 6 \|/);
    }
  }
  reports[0].runs = [];
  reports[1].runs = [{...run, repeat:3}];
  assert.throws(() => writeReports(dir, reports, ['Profile 2 | Trace buffer overflow']), /Trace buffer overflow/);
  assert.match(readFileSync(join(dir, 'discover-scroll.md'), 'utf8'), /Incomplete/);
  assert.match(readFileSync(join(dir, 'map-drag.md'), 'utf8'), /Run 3 · BeginFrame/);
  assert.throws(() => writeReports(dir, reports, []), /Incomplete trace/);
});
