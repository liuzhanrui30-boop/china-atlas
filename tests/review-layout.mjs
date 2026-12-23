// Playwright serializes this function. Keep DOM reads here and the geometry
// checks below so the same rules can run against small, deterministic fixtures.
export async function measureLayout() {
  await document.fonts.ready;
  await Promise.all([...document.images].filter(i => i.src && i.loading !== 'lazy').map(i => i.decode().catch(() => {})));
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  const root = [...document.querySelectorAll('[data-dialog],[data-sheet]')].at(-1) ?? document.querySelector('[data-page]');
  if (!root) throw Error('No active page');
  // Even reduced motion can fade a modal in. Measure its final opacity and
  // position, without waiting on any looping animations in the content.
  if (root.matches('[data-sheet],[data-dialog]')) {
    await Promise.all(root.getAnimations().filter(a => Number.isFinite(a.effect?.getComputedTiming().endTime))
      .map(a => a.finished.catch(() => {})));
  }
  const issues = [], frames = [], bars = [], fragments = [];
  const shown = el => !el.closest('[aria-hidden=true],[inert],svg,[data-toast]') && el.getClientRects().length;
  const rect = ({left, top, right, bottom}) => ({left, top, right, bottom});
  const scrolls = value => value === 'auto' || value === 'scroll';
  const frameIds = new Map(), barIds = new Map();
  const ancestors = el => {
    const ids = [];
    for (let node = el; node; node = node.parentElement) {
      const id = frameIds.get(node);
      if (id !== undefined) ids.push(id);
    }
    return ids;
  };
  if (document.documentElement.scrollWidth > innerWidth + 1) issues.push('Horizontal overflow');
  const tabHeading = root.querySelector('[data-tab-heading]'), pageBar = document.querySelector('[data-pagebar]');
  const tabGap = tabHeading && pageBar && shown(tabHeading)
    ? tabHeading.getBoundingClientRect().top - pageBar.getBoundingClientRect().bottom : undefined;
  let height = root.clientHeight;
  const surfaces = [root];
  if (root.hasAttribute('data-page')) {
    for (const el of document.querySelectorAll('[data-tabbar],[data-pagebar],[data-bottom-bar]')) {
      if (!root.contains(el)) surfaces.push(el);
    }
  }
  for (const surface of surfaces) for (const el of [surface, ...surface.querySelectorAll('*')]) {
    if (!shown(el)) continue;
    const {overflowX, overflowY} = getComputedStyle(el);
    if (scrolls(overflowY) && el.clientWidth >= innerWidth * .7)
      height = Math.max(height, el.scrollHeight + Math.max(0, root.clientHeight - el.clientHeight));
    if (overflowX === 'visible' && overflowY === 'visible') continue;
    const b = el.getBoundingClientRect(), left = b.left + el.clientLeft, top = b.top + el.clientTop;
    frameIds.set(el, frames.length);
    frames.push({left, top, right: left + el.clientWidth, bottom: top + el.clientHeight,
      clipX: overflowX !== 'visible', clipY: overflowY !== 'visible',
      dx: scrolls(overflowX) ? el.scrollWidth - el.clientWidth : 0, x: el.scrollLeft,
      dy: scrolls(overflowY) ? el.scrollHeight - el.clientHeight : 0, y: el.scrollTop, start: top + el.clientHeight, end: top});
  }
  const barSelector = '[data-tabbar],[data-bottom-bar],[data-sheet-header]';
  const contentTop = root.getBoundingClientRect().top + parseFloat(getComputedStyle(root).paddingTop);
  for (const bar of document.querySelectorAll(barSelector + ',[data-search],[data-topbar],[data-discover-panel]')) {
    const header = bar.hasAttribute('data-sheet-header');
    if (header && (!root.contains(bar) || !shown(bar))) continue;
    const canvas = document.createElement('canvas').getContext('2d');
    canvas.fillStyle = getComputedStyle(bar).backgroundColor;
    canvas.fillRect(0, 0, 1, 1);
    let opaque = canvas.getImageData(0, 0, 1, 1).data[3] === 255, pinned = false;
    for (let node = bar; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (Number(style.opacity) !== 1) opaque = false;
      if (['fixed', 'absolute'].includes(style.position) && style.bottom === '0px') pinned = true;
    }
    if (!opaque) issues.push('Translucent bar · ' + Object.keys(bar.dataset).join(', '));
    if (!bar.matches(barSelector) || !shown(bar)) continue;
    const b = rect(bar.getBoundingClientRect());
    barIds.set(bar, bars.length);
    const atEdge = header ? Math.abs(b.top - contentTop) <= 2 : Math.abs(b.bottom - innerHeight) <= 2;
    bars.push({...b, opaque, pinned, header, anchored: atEdge &&
      !ancestors(bar.parentElement).some(i => frames[i].dy > 0)});
  }

  // Track the outer edges of controls as well as text, including padding.
  function recordExtent(ids, rect) {
    const scroll = ids.map(i => frames[i]).find(f => f.dy > 0);
    if (scroll) {
      scroll.start = Math.min(scroll.start, rect.top);
      scroll.end = Math.max(scroll.end, rect.bottom);
    }
  }
  const controls = [...root.querySelectorAll('[data-map-controls] [role=button]')]
    .filter(shown).map(el => rect(el.getBoundingClientRect()));
  const elements = new Map();
  for (const surface of surfaces) {
    for (const el of surface.querySelectorAll('button,input,textarea,a[href],[role=button],[role=tab],[role=checkbox]')) {
      if (shown(el)) recordExtent(ancestors(el), el.getBoundingClientRect());
    }
    const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
    for (let text; (text = walker.nextNode());) {
      const el = text.parentElement, name = text.textContent.trim().slice(0, 48);
      if (!name || !shown(el) || getComputedStyle(el).visibility !== 'visible') continue;
      if (!elements.has(el)) elements.set(el, elements.size);
      const ids = ancestors(el), bar = barIds.get(el.closest(barSelector));
      const range = new Range();
      range.selectNodeContents(text);
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        recordExtent(ids, r);
        fragments.push({el: elements.get(el), name, ids, bar, marker: !!el.closest('[data-marker]'), ...rect(r)});
      }
    }
  }
  return {width: innerWidth, height, issues, frames, bars, fragments, controls, tabGap};
}

// Propagate the possible translations from the text outwards. Scrolling can
// bring a chip into view, but cannot repair clipping inside the chip itself.
function reachable(r, frames, horizontal, width) {
  const [start, end, clip, delta, offset, tolerance] = horizontal
    ? ['left', 'right', 'clipX', 'dx', 'x', 2] : ['top', 'bottom', 'clipY', 'dy', 'y', 3];
  let min = 0, max = 0;
  for (const i of r.ids) {
    const f = frames[i];
    if (!f[clip]) continue;
    if (f[delta] > 0) {
      min -= f[delta] - f[offset];
      max += f[offset];
    }
    min = Math.max(min, f[start] - r[start] - tolerance);
    max = Math.min(max, f[end] - r[end] + tolerance);
    if (min > max) return false;
  }
  return !horizontal || (r.left + max >= -2 && r.right + min <= width + 2 && r.right - r.left <= width + 4);
}

function clearsBar(bar, row, frames) {
  if (!bar?.opaque || !bar.anchored || row.bar !== undefined) return false;
  const scroll = row.ids.map(i => frames[i]).find(f => f.dy > 0);
  if (!scroll) return false;
  // A sheet header takes its own space above the viewport. At scroll zero
  // even the first control must clear it. An obscured first row is a defect.
  if (bar.header) return scroll.clipY && scroll.top >= bar.bottom - 1 &&
    scroll.start + scroll.y >= bar.bottom - 1;
  // A fixed footer may either take its own space below the scroll viewport
  // or overlay it. In both cases the last row must scroll entirely clear.
  if (scroll.bottom > bar.top + 1 && !bar.pinned) return false;
  return scroll.end - (scroll.dy - scroll.y) <= bar.top + 1;
}

export function auditLayout({width, height, issues, frames, bars, fragments, controls = [], tabGap}) {
  const findings = new Set(issues);
  if (tabGap !== undefined && tabGap < 11.5) findings.add('Less than 12px above the tab title');
  for (const [index, r] of fragments.entries()) {
    const fits = reachable(r, frames, true, width);
    if (!fits && (r.left < -2 || r.right > width + 2)) findings.add('Outside screen · ' + r.name);
    if (!fits || !reachable(r, frames, false, width)) findings.add('Clipped · ' + r.name);
    // Check the whole button, including the icon and padding outside its title.
    if (r.marker && controls.some(b => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top))
      findings.add('Map control covers · ' + r.name);
    for (let i = 0; i < index; i++) {
      const prev = fragments[i];
      if (prev.el === r.el) continue;
      const y = Math.min(prev.bottom, r.bottom) - Math.max(prev.top, r.top);
      if (y <= Math.min(prev.bottom - prev.top, r.bottom - r.top) * .35) continue;
      let left = Math.max(prev.left, r.left), right = Math.min(prev.right, r.right);
      if (right - left <= 3) continue;
      // Compare even offscreen siblings in the same rail. Between different
      // rails only the portions painted inside their viewports can collide.
      for (const [a, b] of [[prev, r], [r, prev]]) for (const id of a.ids) {
        const f = frames[id];
        if (f.dx > 0 && !b.ids.includes(id)) {
          left = Math.max(left, f.left);
          right = Math.min(right, f.right);
        }
      }
      if (right - left <= 3 || clearsBar(bars[r.bar], prev, frames) || clearsBar(bars[prev.bar], r, frames)) continue;
      findings.add('Overlap · ' + r.name + ' / ' + prev.name);
    }
  }
  return {height, issues: [...findings]};
}
