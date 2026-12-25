// Structural diagnostics only. Paint order, Paint events, raster tiles and
// compositor layers are all different from Blink's paint chunks.
const range = values => values.length ? [Math.min(...values), Math.max(...values)] : null;
const compact = s => s.toLowerCase().replace(/[^a-z0-9]/g,'');

export function paintChunks(events) {
  const fields = new Map(), inventory = new Set();
  function visit(value, path, depth) {
    if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 5) return;
    for (const [key, item] of Object.entries(value)) {
      const name = compact(key), source = path + '.' + key;
      if (/paintchunk|^chunks?$/.test(name)) inventory.add(source);
      const explicit = /^(?:(?:num|numberof|total|totalnum)?paintchunks?(?:size|count)?|numchunks|chunkcount|chunks)$/.test(name);
      if (explicit) {
        const n = Array.isArray(item) ? item.length : typeof item === 'object' ? item?.count : item;
        if (Number.isSafeInteger(n) && n >= 0) {
          if (!fields.has(source)) fields.set(source, []);
          fields.get(source).push(n);
        }
      } else visit(item, source, depth+1);
    }
  }
  for (const event of events) {
    // Only explicit whole-artifact fields, never a single layer's subset
    // or an incremental count of cached/new display items.
    if (!/PaintArtifact|PaintController|^Layerize$|^PaintChunks?$/.test(event.name) ||
        /PendingLayer|UpdateLayer\b|LayerTo|PaintChunker/.test(event.name)) continue;
    inventory.add(event.name);
    visit(event.args, event.name, 0);
  }
  const readings = [...fields].map(([source,values]) => ({source,range:range(values),samples:values.length}));
  return {readings,available:[...inventory].slice(0,24)};
}

export function rendererWork(events) {
  const first = events.find(e => e.name === 'EventDispatch' && e.args?.data?.type === 'pointerdown');
  if (!first) throw Error('Missing pinch press in layer trace');
  const main = events.filter(e => e.pid === first.pid && e.tid === first.tid && e.ts >= first.ts);
  const last = main.findLast(e => e.name === 'EventDispatch' && /^(pointerup|touchend)$/.test(e.args?.data?.type));
  if (!last) throw Error('Missing pinch lift in layer trace');
  const during = main.filter(e => e.ts <= last.ts + (last.dur ?? 0));
  const counts = {};
  for (const name of ['FireAnimationFrame','UpdateLayoutTree','PrePaint','Paint','Layerize','Commit']) {
    counts[name] = during.filter(e => e.name === name && (e.ph === 'X' || e.ph === 'B')).length;
  }
  const chunks = paintChunks(during);
  return {counts, chunks};
}

// Assign each real compositor surface to the nearest marked region. Some
// viewport/scroll layers have no backend node. They still count in total.
export function describeLayers(snapshot, trees) {
  const {documents, strings} = snapshot;
  const owners = new Map(), order = new Set();
  let layoutNodes = 0;
  for (const {nodes,layout} of documents) {
    const scopes = [];
    nodes.backendNodeId.forEach((id,i) => {
      const attributes = nodes.attributes[i] ?? [];
      const part = attributes.find((v,k) => !(k%2) && /^data-(map-layer|map-frame|detents|rail|search|tabbar|topbar|map-controls|marker)$/.test(strings[v]));
      const scope = part == null ? scopes[nodes.parentIndex[i]] ?? 'page' : strings[part].slice(5);
      scopes.push(scope);
      owners.set(id,scope);
    });
    layoutNodes += layout.nodeIndex.length;
    for (const value of layout.paintOrders ?? []) order.add(value);
  }
  const peak = trees.reduce((a,b)=>b.length>a.length?b:a,[]);
  if (!peak.length) throw Error('No compositor layers recorded');
  const byOwner = {};
  for (const layer of peak) {
    const owner = owners.get(layer.backendNodeId) ?? 'unattributed';
    byOwner[owner] = (byOwner[owner] ?? 0) + 1;
  }
  return {total:range(trees.map(t=>t.length)), drawing:range(trees.map(t=>t.filter(l=>l.drawsContent).length)),
    byOwner, layoutNodes, paintOrders:order.size || null};
}

// Browser-side checks for the untimed audit. The route rail snaps before
// its camera finishes focusing. On both exports the detailed regional SVG
// has a sea rectangle, absent from the temporary water-only picture.
export function routeReady(before) {
  const layer = document.querySelector('[data-map-layer]');
  const svg = layer?.querySelector('svg:has(path[role=button])');
  const box = svg?.getAttribute('viewBox');
  return !!box && box !== before && !layer.style.transform && !!svg.querySelector('rect') &&
    !svg.getAnimations({subtree:true}).some(a => a.pending || a.playState === 'running');
}

export function copyArtwork() {
  const layer = document.querySelector('[data-map-layer]');
  // The parent is the fixed plane. A transformed layer's bounding box
  // already includes the zoom and cannot be used as its CSS width again.
  const {x,y,width,height} = layer.parentElement.getBoundingClientRect();
  const rect = layer.getBoundingClientRect();
  if (layer.style.transform || rect.x !== x || rect.y !== y || rect.width !== width || rect.height !== height)
    throw Error('Map camera moved before the reference capture');
  const root = document.documentElement;
  return {bounds:{x,y,width,height},artwork:{
    html:layer.outerHTML,transform:layer.style.transform,theme:root.dataset.theme,lang:root.lang,
    className:root.className,style:root.style.cssText,base:document.baseURI,
    rules:Array.from(document.styleSheets,s=>Array.from(s.cssRules,r=>r.cssText).join('\n')).join('\n'),
  }};
}

// Read computed styles once before input. No style reads in a move handler.
export function surfaces() {
  const all = selector => Array.from(document.querySelectorAll(selector));
  const count = (selector, test) => all(selector).filter(el=>test(getComputedStyle(el))).length;
  const transform = s => s.transform !== 'none';
  const rounded = s => parseFloat(s.borderTopLeftRadius) > 0;
  const styles = all('*').map(el => getComputedStyle(el));
  const cards = '[data-rail] [data-photo-card]';
  const off = '[data-rail] [data-offrail]:not(:focus-within)';
  const controls = document.querySelector('[data-map-controls]')?.parentElement;
  const surface = document.querySelector('[data-map-layer]')?.parentElement?.parentElement?.parentElement;
  return {
    transitionNames:styles.filter(s=>s.viewTransitionName && s.viewTransitionName!=='none').length,
    transformHints:styles.filter(s=>s.willChange.includes('transform')).length,
    transforms:styles.filter(transform).length,
    filters:styles.filter(s=>s.filter!=='none').length,
    explicitIsolation:count('[data-map-frame],[data-detents]',s=>s.isolation==='isolate'),
    containment:count('[data-map-frame],[data-detents]',s=>s.contain==='strict'),
    restingPopEffects:count('[data-map-controls] [data-pop],[data-tabbar] [data-pop]',s=>
      s.animationName!=='none' && /both|forwards/.test(s.animationFillMode)),
    sheetTransforms:count('[data-detents]',transform),
    controlTransforms:controls ? Number(transform(getComputedStyle(controls))) : 0,
    inputClips:surface ? Number(/clip|hidden/.test(getComputedStyle(surface).overflow)) : 0,
    railCards:all(cards).length,
    cardScrollContainers:count(cards,s=>s.overflow==='hidden'),
    offRailCards:all(off).length,
    offRailRoundedClips:count(off,rounded),
    offRailShades:count(off+' > [aria-hidden=true]',s=>s.display!=='none'),
    buttons:count('[data-marker]',s=>s.display!=='none'),
  };
}

// Check only the prescribed, empty-profile replay. Read geometry at rest
// so the comparison cannot force layout during input.
export function markerGeometry() {
  const layer = document.querySelector('[data-map-layer]');
  const visible = [...layer.querySelectorAll('[data-marker]')].filter(b=>b.getClientRects().length);
  const targets = visible.map(b=>{
    const {x,y,width,height} = b.getBoundingClientRect();
    return [b.getAttribute('aria-label'),x,y,width,height];
  });
  return {viewBox:layer.querySelector('svg:has(path[role=button])').getAttribute('viewBox'),
    paths:layer.querySelectorAll('path').length,targets};
}

export function compareGeometry(previous, next) {
  if (!previous || !next || previous.viewBox !== next.viewBox) return 'Viewport differs or is missing';
  if (previous.paths !== next.paths) return 'Path count changed';
  if (previous.targets.length !== next.targets.length) return 'Visible marker count changed';
  for (const [i,[name,...rect]] of next.targets.entries()) {
    const [oldName,...before] = previous.targets[i];
    if (!name || name!==oldName) return 'Marker name or hit order changed';
    if (rect[2]<44 || rect[3]<44) return 'Small marker target';
    if (rect.some((value,j)=>Math.abs(value-before[j])>1/64)) return 'Marker moved or resized';
  }
}

// Separate untimed replay. Keep only counts, never content, addresses or
// serialized DOM. The document clock is constant within one animation frame.
export function watchWrites() {
  const layer = document.querySelector('[data-map-layer]');
  const buttons = [...layer.querySelectorAll('[data-marker]')];
  const frames = new Map(), input = {}, release = {};
  let active = false, lifted = false;
  const press = () => { active = true; };
  const lift = () => { lifted = true; };
  const observer = new MutationObserver(records => {
    if (!active) return;
    const phase = lifted ? release : input;
    for (const record of records) {
      const el = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const part = el === layer ? 'camera' : el?.closest('[data-marker]') ? 'marker' :
        layer.contains(el) ? 'artwork' : el?.closest('[data-detents]') ? 'sheet' :
        el?.closest('[data-search],[data-tabbar],[data-topbar]') ? 'bars' : 'other';
      const key = part+'.'+(record.attributeName ?? record.type);
      phase[key] = (phase[key] ?? 0) + 1;
      if (!lifted && part === 'camera' && record.attributeName === 'style') {
        const stamp = document.timeline.currentTime;
        if (stamp != null) frames.set(stamp,(frames.get(stamp) ?? 0) + 1);
      }
    }
  });
  observer.observe(document.documentElement,{attributes:true, childList:true, characterData:true, subtree:true});
  window.addEventListener('pointerdown',press,{capture:true,passive:true});
  window.addEventListener('pointerup',lift,{capture:true,passive:true});
  return () => {
    observer.disconnect();
    window.removeEventListener('pointerdown',press,true);
    window.removeEventListener('pointerup',lift,true);
    const visible = el=>getComputedStyle(el).display!=='none';
    return {input, release, frameStamps:frames.size, maxWritesPerStamp:frames.size ? Math.max(...frames.values()) : null,
      removedButtons:buttons.filter(el=>!el.isConnected).length,
      remainingButtons:[...layer.querySelectorAll('[data-marker]')].filter(visible).length};
  };
}

const show = value => Array.isArray(value) ? [...new Set(value)].join('–') : value ?? '—';
export function layerTable(now, before) {
  const rows = ['# Pinch layers · 双指缩放图层', '',
    now.browser+' · '+now.cpuRate+'× CPU · '+now.firstScriptGzipBytes+' bytes gzip','',
    'Separate structural trace. Use the gate for speed. A dash means unavailable. Distinct DOM paint orders are not paint chunks.',
    '此表只统计图层和绘制工作。帧率以流畅度测试为准。横线表示没有数据。绘制顺序与绘制块是不同的指标。',''];
  if (now.errors.length) rows.push(...now.errors.map(e=>'- '+e),'');
  rows.push('| Measurement / 指标 | '+(before?.label ?? 'Before')+' | '+now.label+' |','|---|---:|---:|');
  const row = (label,get) => rows.push('| '+label+' | '+show(before && get(before))+' | '+show(get(now))+' |');
  const union = get => new Set([...(before ? get(before) : []),...get(now)]);
  row('Reused route stroke after rail swipe',r=>r.reusedStroke);
  for (const name of ['app','map','plain']) {
    const cols = r=>r[name];
    for (const key of ['total','drawing','layoutNodes','paintOrders']) row(name+' · '+key,r=>cols(r)?.tree[key]);
    const sources = union(r=>cols(r)?.chunks.readings.map(v=>v.source) ?? []);
    if (!sources.size) row(name+' · native paint chunks',()=>null);
    for (const source of sources) row(name+' · chunks · '+source,r=>cols(r)?.chunks.readings.find(v=>v.source===source)?.range);
    for (const key of union(r=>Object.keys(cols(r)?.tree.byOwner ?? {}))) {
      row(name+' · peak layers · '+key,r=>cols(r) && (cols(r).tree.byOwner[key] ?? 0));
    }
    for (const key of union(r=>Object.keys(cols(r)?.counts ?? {}))) row(name+' · '+key,r=>cols(r)?.counts[key]);
  }
  for (const k of union(r=>Object.keys(r.app?.styles ?? {}))) row('Computed · '+k,r=>r.app?.styles[k]);
  for (const name of ['drag','pinch']) {
    for (const k of ['frameStamps','maxWritesPerStamp','removedButtons','remainingButtons']) row(name+' · '+k,r=>r[name]?.[k]);
    for (const phase of ['input','release']) {
      for (const k of union(r=>Object.keys(r[name]?.[phase] ?? {}))) {
        row(name+' · '+phase+' · '+k,r=>r[name] && (r[name][phase][k] ?? 0));
      }
    }
  }
  rows.push('', 'Layers are counted from the live CDP trees. Peak owners refer to the largest tree. Computed styles and layout nodes are sampled before contact. Writes are DOM mutations grouped by document animation timestamp. Release includes any glide.','');
  return rows.join('\n');
}
