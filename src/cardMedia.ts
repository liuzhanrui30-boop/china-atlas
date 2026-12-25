import type {CardPhoto} from './discoverMedia';

type CardIndex = Record<string, CardPhoto>;
let index: Promise<CardIndex> | undefined;

// A visible city card can start this request without importing the fallback
// registries. The entry script contains neither the index nor any guide JPEG.
export async function cardPreview(base: string, key: string) {
  index ??= fetch(base + '/guide-cards.json', {credentials: 'omit', referrerPolicy: 'no-referrer'})
    .then(response => {
      if (!response.ok) throw Error('Card index unavailable');
      return response.json();
    }).catch(error => { index = undefined; throw error; });
  const card = (await index.catch(() => undefined))?.[key];
  if (typeof card?.source === 'string' && card.source.startsWith(base + '/assets/guide-cards/')) return card;
}

const quiet = 120;
const visible = new Set<() => void>();
let watching = 0, lastScroll = -Infinity;
function scrolled() {
  lastScroll = performance.now();
  for (const defer of visible) defer();
}

// One passive listener tracks actual movement, even for cards whose first
// intersection happens part way through scrolling a rail. No layout reads.
export function whenVisible<T>(host: HTMLElement | undefined, read: () => Promise<T>, show: (value: T | undefined) => void) {
  if (!host || typeof IntersectionObserver === 'undefined') {
    let active = true;
    void read().catch(() => undefined).then(value => { if (active) show(value); });
    return () => { active = false; };
  }
  if (watching === 0) {
    lastScroll = -Infinity;
    window.addEventListener('scroll', scrolled, {passive: true, capture: true});
  }
  watching++;
  let timer: number | undefined, revision = 0, pending: Promise<T | undefined> | undefined;
  let stopped = false;
  const cancel = () => {
    revision++;
    window.clearTimeout(timer);
    visible.delete(defer);
  };
  const stop = () => {
    if (stopped) return;
    stopped = true;
    cancel();
    observer.disconnect();
    watching--;
    if (!watching) window.removeEventListener('scroll', scrolled, {capture: true});
  };
  const begin = () => {
    const current = ++revision;
    pending ??= read().catch(() => undefined);
    void pending.then(value => {
      // A slow lookup may finish after the card has moved out of view.
      if (current !== revision) return;
      stop();
      show(value);
    });
  };
  const defer = () => {
    revision++;
    window.clearTimeout(timer);
    timer = window.setTimeout(begin, quiet);
  };
  const observer = new IntersectionObserver(entries => {
    cancel();
    if (stopped || !entries.at(-1)?.isIntersecting) return;
    visible.add(defer);
    if (performance.now() - lastScroll < quiet) defer();
    else begin();
  });
  observer.observe(host);
  return stop;
}
