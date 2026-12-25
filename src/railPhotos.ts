type Waiting = {card: HTMLElement; load: () => void; left?: number; right?: number; distant?: boolean};
type Rail = {waiting: Set<Waiting>; schedule: () => void; scroll: (x: number) => void; dispose: () => void};
const rails = new WeakMap<HTMLElement, Rail>();

export function scrollCovers(rail: HTMLElement, x: number) {
  rails.get(rail)?.scroll(x);
}

// The panel moves vertically, but only this rail's horizontal scroll offset
// can reveal another cover. Do no visibility work on unrelated map frames.
export function waitForCover(host: HTMLElement, load: () => void) {
  const rail = host.closest<HTMLElement>('[data-rail]');
  const card = host.closest<HTMLElement>('[data-photo-card]');
  if (!rail || !card) { load(); return; }
  let group = rails.get(rail);
  if (!group) {
    const waiting = new Set<Waiting>();
    let frame: number | undefined;
    let previous = -Infinity, next = Infinity;
    const check = () => {
      frame = undefined;
      const offset = rail.scrollLeft, end = offset + rail.clientWidth;
      let origin: number | undefined;
      for (const entry of waiting) {
        if (entry.left === undefined) {
          origin ??= rail.getBoundingClientRect().left - offset;
          const bounds = entry.card.getBoundingClientRect();
          entry.left = bounds.left - origin;
          entry.right = bounds.right - origin;
        }
      }
      // Finish all geometry reads before changing paint or starting decodes.
      previous = -Infinity;
      next = Infinity;
      for (const entry of waiting) {
        if (entry.right! < offset - 300 || entry.left! > end + 300) {
          if (entry.right! < offset - 300) previous = Math.max(previous, entry.right! + 300);
          else next = Math.min(next, entry.left! - 300);
          if (!entry.distant) entry.card.setAttribute('data-offrail', '');
          entry.distant = true;
          continue;
        }
        if (entry.distant) entry.card.removeAttribute('data-offrail');
        waiting.delete(entry);
        entry.load();
      }
      if (!waiting.size) dispose();
    };
    const schedule = () => { frame ??= requestAnimationFrame(check); };
    // Most scroll events cannot bring another cover into the preload band.
    // Only wake the shared frame when a boundary is crossed in either direction.
    const scroll = (x: number) => {
      if (x <= previous || x + rail.clientWidth >= next) schedule();
    };
    const onScroll = () => scroll(rail.scrollLeft);
    const resize = () => {
      for (const entry of waiting) entry.left = undefined;
      schedule();
    };
    const dispose = () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      rail.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', resize);
      rails.delete(rail);
    };
    group = {waiting, schedule, scroll, dispose};
    rails.set(rail, group);
    rail.addEventListener('scroll', onScroll, {passive: true});
    window.addEventListener('resize', resize);
  }
  const entry: Waiting = {card, load};
  group.waiting.add(entry);
  group.schedule();
  return () => {
    if (!group.waiting.delete(entry)) return;
    if (entry.distant) card.removeAttribute('data-offrail');
    if (!group.waiting.size) group.dispose();
  };
}
