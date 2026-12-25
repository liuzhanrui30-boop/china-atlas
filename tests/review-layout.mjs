// Playwright serializes this function. Keep DOM reads here and the geometry
// checks below so the same rules can run against small, deterministic fixtures.
export async function measureLayout() {
  await document.fonts.ready;
  // The screenshot gate checks visible slots and bounds each image decode.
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
  // A page, sheet or sibling toolbar can itself be inside a clipping wrapper.
  const content = new Set(surfaces.flatMap(surface => [surface, ...surface.querySelectorAll('*')]));
  const boxes = new Set(content);
  for (const surface of surfaces) {
    for (let node = surface.parentElement; node; node = node.parentElement) boxes.add(node);
  }
  for (const el of boxes) {
    if (!shown(el)) continue;
    const {overflowX, overflowY, display} = getComputedStyle(el);
    if (display === 'inline' || display === 'contents') continue;
    if (content.has(el) && scrolls(overflowY) && el.clientWidth >= innerWidth * .7)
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
    for (const el of surface.querySelectorAll('button,input,textarea,select,a[href],[role=button],[role=tab],[role=checkbox]')) {
      if (!shown(el)) continue;
      recordExtent(ancestors(el), el.getBoundingClientRect());
      if (el.matches('input,textarea,select') && parseFloat(getComputedStyle(el).fontSize) < 16)
        issues.push('Input text below 16 px · ' + (el.getAttribute('aria-label') || el.id || el.tagName));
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
  return {width: innerWidth, viewportHeight: innerHeight, height, issues, frames, bars, fragments, controls, tabGap};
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

// Check sheet structure independently of text collisions. Even if the body
// clips a row today, its first control must clear an opaque, anchored header
// at scroll zero. This also works for headers with no text.
function unsafeHeader(header, row, frames) {
  if (!header || row.bar !== undefined || row.bottom <= header.top || row.top >= header.bottom) return false;
  const ancestors = row.ids.map(i => frames[i]);
  const body = ancestors.find(f => f.dy > 0) ?? ancestors.find(f => f.clipY && row.bottom <= f.top);
  return body?.clipY && body.top >= header.bottom - 1 &&
    (!header.opaque || !header.anchored || !body.dy || body.start + body.y < header.bottom - 1);
}

function clearsFooter(bar, row, frames) {
  if (!bar?.opaque || bar.header || !bar.anchored || row.bar !== undefined) return false;
  const scroll = row.ids.map(i => frames[i]).find(f => f.dy > 0);
  if (!scroll) return false;
  // A fixed footer may either take its own space below the scroll viewport
  // or overlay it. In both cases the last row must scroll entirely clear.
  if (scroll.bottom > bar.top + 1 && !bar.pinned) return false;
  return scroll.end - (scroll.dy - scroll.y) <= bar.top + 1;
}

// Work from the window inwards. A Range reports entire lines, including
// text above or below a ScrollView and behind overflow-hidden wrappers.
function painted(r, frames, width, height, sibling) {
  let left = 0, right = width, top = 0, bottom = height;
  for (let i = r.ids.length - 1; i >= 0; --i) {
    const id = r.ids[i], f = frames[id];
    if (f.clipX) { left = Math.max(left, f.left); right = Math.min(right, f.right); }
    if (f.clipY) { top = Math.max(top, f.top); bottom = Math.min(bottom, f.bottom); }
    if (left >= right || top >= bottom) return null;
    // Additional rail check: two siblings scroll together. Project the
    // visible slice into their shared content so we also catch collisions
    // on the next scroll. Never extend a clip belonging to only one text.
    if (sibling?.ids.includes(id)) {
      if (f.dx > 0) { left -= f.x; right += f.dx - f.x; }
      if (f.dy > 0) { top -= f.y; bottom += f.dy - f.y; }
    }
  }
  left = Math.max(left, r.left); right = Math.min(right, r.right);
  top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom);
  return left < right && top < bottom ? {left, right, top, bottom} : null;
}

function collide(a, b) {
  return a && b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.bottom - a.top, b.bottom - b.top) * .35;
}

export function auditLayout({width, height, viewportHeight = height, issues, frames, bars, fragments, controls = [], tabGap}) {
  const findings = new Set(issues);
  const header = bars.find(b => b.header);
  const visible = fragments.map(r => painted(r, frames, width, viewportHeight));
  if (tabGap !== undefined && tabGap < 11.5) findings.add('Less than 12px above the tab title');
  for (const [index, r] of fragments.entries()) {
    const fits = reachable(r, frames, true, width);
    if (!fits && (r.left < -2 || r.right > width + 2)) findings.add('Outside screen · ' + r.name);
    if (!fits || !reachable(r, frames, false, width)) findings.add('Clipped · ' + r.name);
    if (unsafeHeader(header, r, frames)) findings.add('Unsafe header · ' + r.name);
    // Check the whole button, including the icon and padding outside its title.
    if (r.marker && controls.some(b => r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top))
      findings.add('Map control covers · ' + r.name);
    for (let i = 0; i < index; i++) {
      const prev = fragments[i];
      if (prev.el === r.el || prev.top >= r.bottom || r.top >= prev.bottom ||
          prev.left >= r.right || r.left >= prev.right) continue;
      if (clearsFooter(bars[r.bar], prev, frames) || clearsFooter(bars[prev.bar], r, frames)) continue;
      const together = r.ids.some(id => (frames[id].dx > 0 || frames[id].dy > 0) && prev.ids.includes(id));
      if (collide(visible[i], visible[index]) || (together && collide(
        painted(prev, frames, width, viewportHeight, r), painted(r, frames, width, viewportHeight, prev)))) {
        findings.add('Overlap · ' + r.name + ' / ' + prev.name);
      }
    }
  }
  return {height, issues: [...findings]};
}
