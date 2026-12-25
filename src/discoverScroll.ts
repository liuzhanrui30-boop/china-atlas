import {scrollCovers} from './railPhotos';

// After Chrome takes a swipe it cancels the original pointer. Let the
// first scroll through as well so Pressable can terminate the press.
// Subsequent events from that one native scroller only maintain position
// and cover visibility. No cancellation of the browser's default action.
export function bindDiscoverScroll(cities: HTMLElement, city: (x: number) => void, panel: (y: number) => void) {
  const sheet = cities.closest<HTMLElement>('[data-detents]');
  const scope = sheet ?? cities;
  const host = cities.ownerDocument.defaultView!;
  const capture = {capture: true, passive: true};
  const ends = ['touchstart', 'touchend', 'touchcancel', 'blur'] as const;
  let origin: Node | undefined, owner: HTMLElement | undefined;

  function finish() {
    if (!origin) return;
    host.removeEventListener('scroll', scroll, capture);
    host.removeEventListener('touchmove', move, capture);
    for (const name of ends) host.removeEventListener(name, finish, capture);
    origin = owner = undefined;
  }
  function move(event: TouchEvent) {
    if (event.touches.length !== 1) return finish();
    if (owner?.contains(event.target as Node)) event.stopPropagation();
  }
  function scroll(event: Event) {
    const target = event.target === cities ? cities : event.target === sheet ? sheet : null;
    if (!target) return;
    if (!owner) {
      if (!origin || !target.contains(origin)) return;
      owner = target;
      host.addEventListener('touchmove', move, capture);
      return;
    }
    if (target !== owner) return;
    event.stopPropagation();
    if (owner === cities) {
      const x = cities.scrollLeft;
      city(x);
      scrollCovers(cities, x);
    } else panel(owner.scrollTop);
  }
  function cancelled(event: PointerEvent) {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    finish();
    origin = event.target as Node;
    host.addEventListener('scroll', scroll, capture);
    for (const name of ends) host.addEventListener(name, finish, capture);
  }
  scope.addEventListener('pointercancel', cancelled, capture);
  return () => {
    finish();
    scope.removeEventListener('pointercancel', cancelled, capture);
  };
}
