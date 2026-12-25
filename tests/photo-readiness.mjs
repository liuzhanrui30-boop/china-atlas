// Playwright serializes this predicate. It must return a boolean on every
// frame: a Promise is truthy even when it will eventually resolve to false.
export function photosPainted({run, required}) {
  const key = Symbol.for('atlas.shot.photos');
  if (window[key]?.run !== run) window[key] = {run, decodes: new WeakMap(), pending: []};
  const state = window[key];
  const root = [...document.querySelectorAll('[data-dialog],[data-sheet]')].at(-1) ?? document;
  const slots = '[data-photo],[data-testid^="card-photo-"],[data-testid^="photo-slot-"],' +
    '[data-testid^="guide-photo-"],[data-testid="guide-credit"],[data-testid="journal-image"]';
  const pending = new Set(), seen = [];
  const styles = new Map(), bounds = new Map();
  function style(node) {
    if (!styles.has(node)) styles.set(node, getComputedStyle(node));
    return styles.get(node);
  }
  function box(node) {
    if (!bounds.has(node)) bounds.set(node, node.getBoundingClientRect());
    return bounds.get(node);
  }
  // Clip on both axes, including horizontal rails inside vertical scrollers.
  // A React Native Web Image paints its transparent img as a sibling background.
  function visible(node) {
    let {left, right, top, bottom} = box(node);
    if (right <= 0 || bottom <= 0 || top >= innerHeight || left >= innerWidth) return false;
    for (let el = node; el; el = el.parentElement) {
      const css = style(el);
      if (css.display === 'none' || css.visibility !== 'visible') return false;
      if (css.opacity === '0') {
        const paint = el === node && el.tagName === 'IMG' && el.parentElement?.firstElementChild;
        if (!paint || paint === el || !style(paint).backgroundImage.includes('url(')) return false;
      }
      if (el !== node) {
        if (css.overflowX !== 'visible') {
          left = Math.max(left, box(el).left);
          right = Math.min(right, box(el).right);
        }
        if (css.overflowY !== 'visible') {
          top = Math.max(top, box(el).top);
          bottom = Math.min(bottom, box(el).bottom);
        }
      }
    }
    return Math.min(right, innerWidth) > Math.max(left, 0) && Math.min(bottom, innerHeight) > Math.max(top, 0);
  }
  const name = node => node.dataset.testid || node.getAttribute('aria-label') ||
    node.closest('[aria-label]')?.getAttribute('aria-label') || 'header photo';
  const images = [...root.querySelectorAll('img')].filter(visible);
  for (const img of images) {
    const src = img.currentSrc || img.src;
    const slot = img.closest(slots);
    const label = slot ? name(slot) : img.alt || src?.split('/').at(-1) || 'unnamed image';
    seen.push(label);
    let entry = state.decodes.get(img);
    if (!src || !img.complete || !img.naturalWidth || !img.naturalHeight || src.endsWith('/offline-photo.svg')) {
      pending.add(label + (img.complete ? ' (unavailable)' : ' (loading)'));
      continue;
    }
    if (entry?.src !== src) {
      entry = {src, status: 'decoding'};
      state.decodes.set(img, entry);
      img.decode().then(() => { entry.status = 'ready'; }, () => { entry.status = 'decode failed'; });
    }
    if (entry.status !== 'ready') pending.add(label + ' (' + entry.status + ')');
  }
  const places = [...root.querySelectorAll(slots)].filter(visible);
  for (const slot of places) {
    if (places.some(child => child !== slot && slot.contains(child))) continue;
    if (images.some(img => slot.contains(img))) continue;
    const drawing = slot.querySelector('[data-testid^="illustration-"]');
    const svg = drawing?.querySelector('svg');
    const id = slot.dataset.testid ?? '';
    if (svg && visible(svg) && (!id.startsWith('card-photo-place-') ||
      drawing.dataset.testid === 'illustration-' + id.slice('card-photo-place-'.length))) {
      seen.push(drawing.dataset.testid);
    } else pending.add(name(slot) + ' (no photo or named drawing)');
  }
  if (required && !places.some(slot => slot.dataset.testid?.startsWith(required))) {
    pending.add(required + ' (missing visible slot)');
  }
  state.pending = [...pending];
  // Recheck after a paint so a changed src, late card or replaced sheet must
  // itself be ready. Never await decode here: a stalled resource has a deadline.
  const signature = JSON.stringify(seen);
  const ready = !pending.size && state.root === root && state.previous === signature;
  state.root = root;
  state.previous = pending.size ? undefined : signature;
  return ready;
}

let sequence = 0;
const expected = {
  '07-routes': 'card-photo-route-', '08-route': 'card-photo-route-',
  '14-cities-empty': 'card-photo-theme-', '17-saved-trips': 'card-photo-city-beijing',
  '04-panda-base': 'guide-photo-chengdu-90', '05-shanghai': 'guide-photo-shanghai-11',
};

export async function waitForPhotos(page, name, required = expected[name]) {
  const run = ++sequence;
  try {
    // Playwright's deadline runs outside the fixed page clock.
    await page.waitForFunction(photosPainted, {run, required}, {polling: 'raf', timeout: 10_000});
  } catch (error) {
    if (error.name !== 'TimeoutError') throw error;
    const missing = await page.evaluate(() => window[Symbol.for('atlas.shot.photos')]?.pending);
    const detail = missing?.length ? missing.join(', ') : required || 'visible images did not settle';
    throw Error(name + ' · ' + new URL(page.url()).pathname + ' · photos after 10 s · ' + detail);
  }
}
