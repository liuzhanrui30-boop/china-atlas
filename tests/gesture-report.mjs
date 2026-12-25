import {mkdirSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync, gzipSync} from 'node:zlib';
import {costs} from './gesture-analysis.mjs';
import {repeatCount} from './smooth-trace.mjs';

const columns = ['intervalMs', ...costs, 'FunctionCall', 'nodeSet', 'layerSet'];
const limit = 200000;
function table(head, rows) {
  return [head, head.map(() => '---'), ...rows].map(row => '| ' + row.join(' | ') + ' |').join('\n');
}
function rank(items, count) {
  return [...items].sort((a, b) => b[1] - a[1]).slice(0, count);
}
function add(map, id, n = 1) {
  map.set(id, (map.get(id) || 0) + n);
}
function summary(run, i) {
  const {frames, totals} = run;
  const means = costs.map((_, j) => (frames.reduce((n, row) => n + row[j+1], 0) / frames.length).toFixed(2));
  return [run.repeat ?? i + 1, run.ms, run.fps, frames.length, ...means, totals.FunctionCall || 0, totals.Layerize || 0, totals.Commit || 0];
}

function maxGap(times) {
  if (!times || times.length < 2) return '—';
  return Math.max(...times.slice(1).map((v,i) => v - times[i])).toFixed(2);
}

// The time between presentations includes unclassified renderer work
// and waiting. Other threads can overlap the main thread.
export function pinchBudget(run) {
  const ms = Object.fromEntries(costs.map((key,i) =>
    [key,run.frames.reduce((sum,row)=>sum+row[i+1],0)]));
  const known = ['event','script','style','layout','layerize','paint','commit'].reduce((n,key)=>n+ms[key],0);
  const busy = run.diagnosis.mainTaskMs;
  const split = Number.isFinite(busy) && busy >= known && busy <= run.ms;
  return {...ms,total:run.ms, other:split ? busy-known : null, outside:split ? run.ms-busy : null,
    remainder:split ? null : run.ms-known, gpu:run.diagnosis.gpuMainMs};
}

function expenseTable(runs) {
  const budgets = runs.map(pinchBudget);
  const rows = [
    ['total','Elapsed per presentation','50 fps allows 20 ms','Compare with an idle gate run'],
    ['event','Input including JS','Process fewer input samples','Less precise finger tracking'],
    ['script','Other script','Sleep between sparse inputs','First move can wait another frame'],
    ['style','Style','Reduce changing visual states','Less feedback on press'],
    ['layout','Layout','Pre-size text containers','Less room for large type'],
    ['layerize','Layerize','Flatten more of the sheet','Rebuilding it can delay the next swipe'],
    ['paint','Pre-paint and paint','Cache a larger area','More memory on phones'],
    ['commit','Renderer commit','Separate the map from the document','Extra focus and gesture handoffs'],
    ['other','Other main tasks','Inspect task nesting first','No change proposed without attribution'],
    ['outside','Outside main tasks','Check delivery and presentation gaps','No change to the picture'],
    ['remainder','Unclassified time','Missing or incomplete task spans','Do not infer a cause'],
    ['compositor','Parallel · compositor','Reduce overlap above the map','Some fixed controls might scroll'],
    ['raster','Parallel · raster','Pre-rasterize more tiles','More memory and battery use'],
    ['gpu','Parallel · GPU process main','Repeat without competing work','No change to the picture'],
  ];
  return table(['ms per shown frame',...runs.map((r,i)=>'Run '+(r.repeat ?? i+1)),'Option for review','Cost or limitation'],
    rows.filter(([key])=>key!=='remainder' || budgets.some(b=>b.remainder!=null))
      .map(([key,name,option,cost])=>[name,...budgets.map((b,i)=>b[key]==null?'—':(b[key]/runs[i].presented).toFixed(2)),option,cost]));
}

function markdown({name, browser, cpuRate, runs, calls = [], listeners = {}, failures = []}, detail) {
  const output = [
    '# ' + name + ' · ' + browser + ' · ' + cpuRate + '× CPU',
    ...(failures.length ? ['## Failed checks across the replay · 回放中未通过的检查', failures.map(s => '- ' + s).join('\n')] : []),
    ...(runs.length !== repeatCount ? ['**Incomplete / 数据不完整** · ' + runs.length + ' / ' + repeatCount] : []),
    ...(runs[0]?.input === 'trackpad' ? ['Trackpad / 触控板 · ' + runs[0].sent + ' samples spaced ' + runs[0].intervalMs.toFixed(2) +
      ' ms apart · ' + runs[0].pixels + ' CSS px total · ' + runs[0].wheelScale + ' input units per CSS px'] : []),
    'Mean ms per frame interval / 每帧平均毫秒数. E includes handler JS. Script excludes it. Raster workers run in parallel. FPS here includes profiling overhead.',
    table(['Run', 'ms', 'FPS', 'N', ...costs, 'JS entries', 'Layerizes', 'Commits'], runs.map(summary)),
    'N counts frame intervals, including those with no presentation. Work per presented frame / 每个已显示帧的耗时 (ms).',
    table(['Run', 'Presented', 'Pointer moves', 'Touch moves', 'Wheel', 'Scroll', 'rAF', 'Style updates', ...costs],
      runs.map((r, i) => [r.repeat ?? i + 1, r.presented,
        ...['pointermove', 'touchmove', 'wheel', 'scroll'].map(type => r.dispatchFrames[type]?.length ?? 0),
        r.totals.FireAnimationFrame ?? 0, r.totals.UpdateLayoutTree ?? 0,
        ...costs.map((_, j) => (r.frames.reduce((n, row) => n + row[j+1], 0) / r.presented).toFixed(2))])),
  ];
  if (!runs.length) return output.join('\n\n') + '\n';
  if (name === 'pinch' && runs.some(r => r.pinch)) {
    output.push('## Two-finger input · 双指输入',
      'Times in ms. Sends are pairs. Deliveries are individual pointer moves. The JSON keeps their timestamps and any pointer IDs Chrome reported.',
      table(['Run', 'Press ACK', 'Pairs sent', 'Max send gap', 'First move', 'Max move gap', 'First rAF'],
        runs.map((r,i) => [r.repeat ?? i + 1, r.startAckMs ?? '—', r.pairTimesMs?.length ?? '—',
          maxGap(r.pairTimesMs), r.pinch?.moveMs[0] ?? '—', maxGap(r.pinch?.moveMs), r.pinch?.callbackMs[0] ?? '—'])));
  }
  if (name === 'pinch' && runs.some(r => r.diagnosis)) {
    const measured = runs.filter(r => r.diagnosis);
    const show = x => Array.isArray(x) ? x.join('–') : x ?? '—';
    output.push('## Pinch frame budget · 每个显示帧的开销',
      'Profiled work and options for review if the idle gate stays under 50 fps. Parallel rows overlap. Rounding can affect totals. / 若空闲时低于每秒 50 帧，可参考下表。并行行不能重复相加。',
      expenseTable(measured),
      '## Presentation gaps · 显示帧间隔',
      'Times in ms from first input. Layer counts and scales use CDP receipt times. Layouts include the 700 ms release window. A dash means unavailable.',
      table(['Run','Shown','Dropped','First lift','Layouts (start + ms)','Layers','Map scale','Marker layers','Marker scale','Raster tasks','Tile IDs','GPU main ms'],
        measured.map(({repeat, presented, dropped, diagnosis:d}, i) => [repeat ?? i+1,presented,dropped,d.firstLiftMs,
          d.layouts.map(pair => pair.join(' + ')).join(', ') || 'none',d.layerCount,d.mapScale,d.markerLayerCount,d.markerScale,
          d.rasterTasks,d.tileIds,d.gpuMainMs].map(show))),
      'Longest gaps and the gap with most time outside main tasks / 最长间隔及主线程任务外时间最长的间隔. JSON includes every gap. GPU main is process thread time. Frame markers cannot measure hardware completion.',
      table(['Run', ...measured[0].diagnosis.gapColumns], measured.flatMap(({repeat, diagnosis:d}, i) => {
        const duration = row => row[1]-row[0];
        const outside = row => duration(row) - row[3];
        const longest = d.gaps.toSorted((a,b) => duration(b)-duration(a)).slice(0,3);
        const quiet = d.gaps.filter(row => row[3] != null).sort((a,b) => outside(b)-outside(a))[0];
        if (quiet && !longest.includes(quiet)) longest.push(quiet);
        return longest.map(row => [repeat ?? i+1, ...row.map(show)]);
      })),
      'After final release / 双指离开后 · renderer counts and sampled self time (ms)',
      table(['Run','Layouts','Paints','Commits','Top functions'], measured.map(({repeat,diagnosis:d}, i) =>
        [repeat ?? i+1, d.afterRelease.Layout.count, d.afterRelease.Paint.count, d.afterRelease.Commit.count,
          d.afterReleaseSelfMs.map(([ms,site]) => ms + ' ' + site).join(', ') || '—'])));
  }
  if ((name === 'pinch' || name === 'map drag') && runs.some(r => r.tasks)) {
    const taskRows = [];
    const onsetRows = [];
    for (const [i,r] of runs.entries()) {
      if (!r.tasks) continue;
      const onset = r.tasks.onset;
      if (onset) for (const phase of ['before','press','moving']) {
        const {rows,omitted} = onset[phase];
        const byKind = (test) => rows.filter(test).map(v=>[
          v.kind, v.target, v.reason, v.site, '×'+v.count, v.tiles ? v.tiles+' tiles' : '',
          '@'+v.first+(v.first===v.last?'':'…'+v.last),
        ].filter(Boolean).join(' '));
        const direct = v=>/^(Paint|Layout|RasterTask|line-draw|.*GC.*)$/.test(v.kind);
        const changes = byKind(v=>!direct(v));
        const facts = byKind(direct);
        onsetRows.push([r.repeat ?? i+1,phase,onset.firstMoveMs ?? '—',
          changes.slice(-3).join(', ') || '—',facts.slice(-5).join(', ') || '—',omitted]);
      }
      const addTask = (scope, task) => {
        const phases = Object.entries(task.phases).map(([k,v]) => k + ' ' + v).join(', ');
        const events = [...new Set(task.dispatch.map(([type,,sites]) => [type,...sites].join(' → ')))];
        const sampled = task.selfMs?.slice(0,3).map(([n,s]) => n + ' ' + s) ?? [];
        taskRows.push([r.repeat ?? i+1,scope,task.name,task.atMs,task.durationMs,task.overlapMs,phases || '—',
          [...events,...sampled].join(', ') || '—']);
      };
      if (r.tasks.contact) addTask('first contact',r.tasks.contact);
      for (const gap of r.tasks.gaps) {
        if (gap.largest.length) addTask(gap.fromMs + '–' + gap.toMs + ' (' + gap.count + ' tasks)', gap.largest[0]);
      }
      for (const task of r.tasks.release) addTask('release',task);
    }
    if (onsetRows.length) output.push('## Invalidation at contact · 按下前后的重绘',
      'Times relative to first dispatch in ms. Before includes setup. Press ends at first pointer move. Last three invalidation groups and five rendering groups per phase. JSON keeps more and reports omitted groups. Tile IDs are distinct within a group. A dash means no record.',
      table(['Run','Phase','First move','Invalidations','Rendering and GC','Omitted in JSON'],onsetRows));
    if (runs.some(r=>r.artwork)) output.push(
      'Artwork snapshot before contact. Map paint rectangles use approximate CDP receipt times, up to three on either side of contact.',
      table(['Run','Paths','Regional detail','SVG viewBox','Map layer · x y w h @ ms'],runs.map((r,i)=>[
        r.repeat ?? i+1,r.artwork?.paths,r.artwork?.detail,r.artwork?.viewBox,
        r.tasks?.onset?.mapPaints.map(p=>p.layer+' · '+p.rect.join(' ')+' @'+p.receivedMs).join(', ') || '—',
      ])));
    output.push('## Main thread tasks · 主线程任务',
      'Largest task in each busy gap and two largest through 700 ms after release. All times in ms. JSON includes nested input dispatches. The gap total can cover several tasks.',
      taskRows.length ? table(['Run','Window','Task','Start','Full','In window','Phases','Input listener or sampled self time'],taskRows)
        : 'No matching task spans / 未记录到对应任务');
  }
  const self = new Map(), forced = new Map();
  for (const run of runs) {
    for (const [time, site] of run.selfMs) add(self, site, time);
    for (const [, phase, time, site] of run.forced) add(forced, phase + ' ' + site, time);
  }
  const top = rank(self, 10);
  output.push('## JavaScript · 脚本',
    'Sampled leaf time summed over each run’s top ten. Exact calls from a separate untimed replay.',
    table(['Self ms', 'Function / source', 'Calls', 'Function / source'],
      Array.from({length: Math.max(10, calls.length)}, (_, i) => {
        const [site, total] = top[i] ?? [];
        return [total?.toFixed(2) ?? '', site ?? '', ...(calls[i] ?? ['', ''])];
      }).filter(row => row[0] || row[2])),
    '## Listeners · 事件监听',
    'Entries per dispatch × events across captured runs. Registration sites come from a separate audit. JSON lists actual callback sites in order and the inventory of targets.',
    table(['Type', 'Entries × events', 'Observed addEventListener sites'], Object.entries(listeners).map(([type, info]) => {
      const counts = new Map();
      for (const run of runs) for (const [n, ids] of run.dispatches[type] ?? []) add(counts, ids.length, n);
      return [type, [...counts].map(([k,n]) => k + '×' + n).join(', '), info.registeredAt.join(', ') || 'See handler owners in JSON'];
    })),
    '## Synchronous layout and style · 同步布局与样式',
    forced.size ? table(['Source or enclosing callback', 'ms'], rank(forced, 8).map(([site, ms]) => [site, ms.toFixed(2)])) : 'None observed / 未发现',
    '## Frames · 帧',
    'Times in ms. Columns are interval, event, script, style, layout, layerize, paint, raster, commit, compositor, JS entries, node and layer set indices. Tree diffs use approximate receipt time. See JSON for sets and labels.');
  for (let i = 0; i < runs.length; i++) {
    const {clock, frames, nodeSets, layerSets, nodeNames, layerNames} = runs[i];
    const nodes = new Map(), layers = new Map();
    for (const row of frames) {
      for (const id of nodeSets[row.at(-2)]) add(nodes, id);
      for (const id of layerSets[row.at(-1)]) add(layers, id);
    }
    const list = (items, labels) => rank(items, 4).map(([id, n]) => (labels[id] ?? '#'+id) + ' ×' + n).join(', ') || '—';
    output.push('Run ' + (runs[i].repeat ?? i+1) + ' · ' + clock + ' · Nodes ' + list(nodes, nodeNames) + ' · Layers ' + list(layers, layerNames));
    const selected = frames.map((row, index) => [index, ...row]);
    if (!detail) selected.sort((a,b) => b[1] - a[1]).splice(5);
    const header = ['#', 'ms', 'E', 'JS', 'Sty', 'Lay', 'Lyr', 'Pnt', 'Ras', 'Cmt', 'Cmp', 'Fn', 'N', 'L'];
    const rows = [header, ...selected].map(row => row.map(n => String(n).replace(/^0\./, '.')));
    const widths = header.map((_, j) => Math.max(...rows.map(row => row[j].length)));
    output.push((detail ? '' : 'Five longest intervals. All frames are in JSON.\n\n') +
      rows.map(row => '    ' + row.map((cell, j) => cell.padStart(widths[j])).join(' ')).join('\n'));
  }
  return output.join('\n\n') + '\n';
}

// Keep the entire set under the budget, including tables. Prefer plain JSON.
// High-refresh displays can produce far more frames. Preserve their complete
// rows losslessly even if we must shorten the human-readable frame appendix.
export function unpack(report) {
  if (!report.runsGzip) return report;
  const {runsGzip, ...rest} = report;
  return {...rest, runs: JSON.parse(gunzipSync(Buffer.from(runsGzip, 'base64')).toString())};
}

export function renderReports(reports) {
  for (const report of reports) {
    if ((report.runs.length !== repeatCount && !report.failures?.length) || report.runs.some(run => !run.frames.length)) {
      throw Error('Incomplete trace for ' + report.name);
    }
  }
  for (const [detail, pack] of [[true, false], [false, false], [false, true]]) {
    const files = new Map();
    for (const report of reports) {
      const stem = report.name.replaceAll(' ', '-').toLowerCase();
      const {runs, ...meta} = report;
      const data = pack ? {...meta, runsGzip: gzipSync(JSON.stringify(runs)).toString('base64')} : report;
      files.set(stem + '.json', JSON.stringify({columns, ...data}) + '\n');
      files.set(stem + '.md', markdown(report, detail));
    }
    const bytes = [...files.values()].reduce((n, body) => n + Buffer.byteLength(body), 0);
    if (bytes < limit) return {files, bytes};
  }
  throw Error('Review exceeds 200 KB even with compressed frame rows');
}

// Retain the evidence on failure. All six reports describe the same replay,
// including setup gestures such as zoomed drag without their own profile.
export function writeReports(dir, reports, errors) {
  const failures = [...new Set(errors)];
  const {files, bytes} = renderReports(reports.map(report => ({...report, failures})));
  mkdirSync(dir, {recursive: true});
  for (const [file, body] of files) writeFileSync(join(dir, file), body);
  if (failures.length) throw Error('Diagnostic files saved in ' + dir + '\n' + failures.join('\n'));
  return {count: files.size, bytes};
}
