import {existsSync, readFileSync} from 'node:fs';
import {SourceMap} from 'node:module';
import {basename} from 'node:path';

// V8/CDP positions are zero based. Blink's timeline locations are one based.
// Resolve only adjacent maps from this export. Never retrieve script URLs.
export function sourceIndex(fileFor) {
  const scripts = new Map();
  function script(url) {
    if (scripts.has(url)) return scripts.get(url);
    const path = url && URL.canParse(url) && fileFor(new URL(url));
    if (!path || !path.endsWith('.js')) return;
    const mapPath = [path + '.map', path.slice(0, -3) + '.map'].find(p => existsSync(p));
    const map = mapPath ? new SourceMap(JSON.parse(readFileSync(mapPath, 'utf8'))) : undefined;
    const source = {path, map};
    scripts.set(url, source);
    return source;
  }
  function locate({url, lineNumber = 0, columnNumber = 0, functionName} = {}, blink = false) {
    const line = Math.max(0, lineNumber - Number(blink)), col = Math.max(0, columnNumber - Number(blink));
    const file = script(url);
    const hit = file?.map?.findEntry(line, col);
    if (hit?.originalSource) {
      const path = hit.originalSource.replaceAll('\\', '/').replace(/^.*\/(?:node_modules|(?=src\/))/, '');
      const name = hit.name || functionName;
      return (name ? name + ' ' : '') + path.split('/').slice(-4).join('/') + ':' + (hit.originalLine + 1) + ':' + (hit.originalColumn + 1);
    }
    return (functionName ? functionName + ' ' : '') + (file ? basename(file.path) : '(runtime)') + ':' + (line + 1) + ':' + (col + 1);
  }
  function byOffset(url, offset, functionName) {
    const file = script(url);
    if (!file) return;
    if (!file.lines) {
      const code = readFileSync(file.path, 'utf8');
      file.lines = [0];
      for (const match of code.matchAll(/\n/g)) file.lines.push(match.index + 1);
    }
    const lineNumber = file.lines.findLastIndex(pos => pos <= offset);
    return locate({url, functionName, lineNumber, columnNumber: offset - file.lines[lineNumber]});
  }
  return {script, locate, byOffset};
}

// V8's precise call counters disable optimization. Use them on a separate
// untimed replay only. A CPU sample or a Blink callback is not a JS call count.
export function topCalls(coverage, sources, limit = 12) {
  const rows = [];
  for (const {url, functions} of coverage) {
    if (!sources.script(url)) continue;
    for (const {functionName, ranges: [range]} of functions) {
      if (range?.count) rows.push({functionName, url, ...range});
    }
  }
  return rows.sort((a, b) => b.count - a.count).slice(0, limit)
    .map(({url, startOffset, functionName, count}) => [count, sources.byOffset(url, startOffset, functionName)]);
}

export function topSelf(profile, start, end, sources, limit = 10) {
  if (!profile.samples?.length || profile.timeDeltas?.length !== profile.samples.length) throw Error('Missing V8 CPU samples');
  const nodes = new Map(profile.nodes.map(n => [n.id, n.callFrame]));
  const totals = new Map();
  let clock = profile.startTime;
  // Charge only the leaf interval in the gesture. V8 reports the first
  // delta from profiler start and subsequent deltas from the previous sample.
  for (let i = 0; i < profile.samples.length; i++) {
    clock += profile.timeDeltas[i];
    const next = i + 1 < profile.samples.length ? clock + profile.timeDeltas[i + 1] : profile.endTime;
    const us = Math.min(next, end) - Math.max(start, clock);
    if (us <= 0) continue;
    const frame = nodes.get(profile.samples[i]);
    if (!frame || ['(idle)', '(root)'].includes(frame.functionName)) continue;
    const site = sources.locate(frame);
    totals.set(site, (totals.get(site) || 0) + us);
  }
  if (profile.endTime < start || profile.startTime > end) throw Error('CPU profile clock does not overlap the input');
  return [...totals].sort((a, b) => b[1] - a[1]).slice(0, limit)
    .map(([site, us]) => [Math.round(us / 10) / 100, site]);
}

export const inputType = /^(?:(?:pointer|touch|mouse)(?:move|down|up|start|end|cancel)|wheel|scroll|scrollend|lostpointercapture)$/;

// In a separate, disposable page, stop at actual registration sites in
// the minified entry. Read only literal/identifier event types. Never wrap
// EventTarget or any handler. Unknown registrations retain their CDP owner.
export function registrationSites(code) {
  const sites = [];
  code.split('\n').forEach((line, lineNumber) => {
    for (const match of line.matchAll(/\.addEventListener\s*\(\s*(?:["']([\w-]+)["']|([$\w]+))\s*,/g)) {
      const [, type, variable] = match;
      if (type && !inputType.test(type)) continue;
      sites.push({lineNumber, columnNumber: match.index + 1, type, variable});
    }
  });
  return sites;
}

export async function registrationProbe(session, entry, first, sources) {
  const scripts = new Map(), breaks = new Map(), sites = new Map();
  session.on('Debugger.scriptParsed', e => scripts.set(e.scriptId, e.url));
  await session.send('DOM.enable');
  await session.send('Debugger.enable');
  for (const point of registrationSites(first.toString())) {
    const {lineNumber, columnNumber, variable} = point;
    const condition = variable ? 'typeof ' + variable + '==="string" && ' + inputType + '.test(' + variable + ')' : '';
    const {breakpointId} = await session.send('Debugger.setBreakpointByUrl', {url: entry.href, lineNumber, columnNumber, condition});
    breaks.set(breakpointId, point);
  }
  let problem;
  session.on('Debugger.paused', async ({hitBreakpoints, callFrames}) => {
    try {
      for (const id of hitBreakpoints ?? []) {
        const point = breaks.get(id);
        if (!point) continue;
        const type = point.type ?? (await session.send('Debugger.evaluateOnCallFrame', {
          callFrameId: callFrames[0].callFrameId, expression: point.variable, throwOnSideEffect: true,
        })).result.value;
        if (!inputType.test(type)) continue;
        if (!sites.has(type)) sites.set(type, new Set());
        sites.get(type).add(sources.locate({...point, url: entry.href}));
      }
    } catch (error) {
      problem = error;
    } finally {
      await session.send('Debugger.resume').catch(() => {});
    }
  });
  return async function inventory(nodes) {
    if (problem) throw problem;
    const owners = new Map();
    for (const expression of ['window', 'document']) {
      const {result} = await session.send('Runtime.evaluate', {expression, objectGroup: 'listeners'});
      const {listeners} = await session.send('DOMDebugger.getEventListeners', {objectId: result.objectId, depth: -1});
      for (const listener of listeners) {
        if (!inputType.test(listener.type)) continue;
        const site = sources.locate({...listener, url: scripts.get(listener.scriptId)});
        const target = nodes.get(listener.backendNodeId) || expression;
        const label = target + (listener.useCapture ? ' capture' : ' bubble') + (listener.passive ? ' passive' : '') + ' ' + site;
        if (!owners.has(listener.type)) owners.set(listener.type, new Set());
        owners.get(listener.type).add(label);
      }
    }
    await session.send('Runtime.releaseObjectGroup', {objectGroup: 'listeners'});
    return type => ({registeredAt: [...(sites.get(type) ?? [])], owners: [...(owners.get(type) ?? [])]});
  };
}
