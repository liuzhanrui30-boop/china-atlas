import type {CityId, Place} from './catalog';
import {chunk} from './chunks';
import {cityPhotos} from './cityPhotos';
import {originalFirst} from './guideCovers';
import type {PhotoSource} from './imageSource';
import type {RouteTemplate} from './planner';
import {images} from './regionMedia';
import {routeCover, routeSubject} from './routeCover';
import {sightPhoto} from './sightPhotos';

export type Cover = {city: CityId} | {place: Place} | {route: RouteTemplate; scheduled?: string | null} | {region: string; photo?: number};
export type CardPhoto = {source: PhotoSource; captionEn?: string; captionZh?: string; focus?: number[]};
type CardIndex = Record<string, CardPhoto>;

export function coverSource(cover: Cover): PhotoSource | undefined {
  if ('city' in cover) return cityPhotos[cover.city];
  if ('place' in cover) return sightPhoto(cover.place);
  if ('route' in cover) return routeCover(cover.route, cover.scheduled);
  if (cover.photo !== undefined) return images[cover.region + cover.photo]?.source;
  return [0, 1, 2, 3].map(i => images[cover.region + i]).find(Boolean)?.source;
}

let index: Promise<CardIndex> | undefined;
export async function cardPhoto(cover: Cover, base?: string): Promise<CardPhoto | undefined> {
  if (!('region' in cover)) {
    const place = 'route' in cover ? routeSubject(cover.route, cover.scheduled) : 'place' in cover ? cover.place : undefined;
    const city = 'city' in cover ? cover.city : 'place' in cover ? cover.place.city : cover.route.cities[0]!;
    const key = place ? 'place/' + place.id : 'city/' + city;
    if (!place || !originalFirst.has(place.id)) {
      if (base) {
        // Pages serves a small, separate preview index. No original JPEGs or
        // gallery JavaScript are needed while browsing the map.
        index ??= fetch(base + '/guide-cards.json', {credentials: 'omit', referrerPolicy: 'no-referrer'})
          .then(response => {
            if (!response.ok) throw Error('Card index unavailable');
            return response.json();
          }).catch(error => { index = undefined; throw error; });
        const card = (await index.catch(() => undefined))?.[key];
        if (typeof card?.source === 'string' && card.source.startsWith(base + '/assets/guide-cards/')) return card;
      } else {
        // Native and development builds read the same bundled files as the guide.
        const {loadGallery} = await chunk(() => import('./GuideHeader'));
        const gallery = await loadGallery();
        const photo = gallery.galleryFor(place?.city ?? city, place?.id)[0];
        if (photo) return {...photo, source: photo.image()};
      }
    }
  }
  const source = coverSource(cover);
  return source == null ? undefined : {source};
}

// The rail's preload band may include a card below the fold. Wait for both
// axes to be visible and scrolling to settle before assigning an image URL.
export function whenVisible<T>(host: HTMLElement | undefined, read: () => Promise<T>, show: (value: T | undefined) => void) {
  if (!host || typeof IntersectionObserver === 'undefined') {
    let active = true;
    void read().catch(() => undefined).then(value => { if (active) show(value); });
    return () => { active = false; };
  }
  let timer: number | undefined, revision = 0, pending: Promise<T | undefined> | undefined;
  const cancel = () => {
    revision++;
    window.clearTimeout(timer);
    window.removeEventListener('scroll', settle, {capture: true});
  };
  const settle = () => {
    const current = ++revision;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      // The card can leave the viewport while the index is still in flight.
      pending ??= read().catch(() => undefined);
      void pending.then(value => {
        if (current !== revision) return;
        cancel();
        observer.disconnect();
        show(value);
      });
    }, 120);
  };
  const observer = new IntersectionObserver(entries => {
    cancel();
    if (!entries.at(-1)?.isIntersecting) return;
    window.addEventListener('scroll', settle, {passive: true, capture: true});
    settle();
  });
  observer.observe(host);
  return () => { cancel(); observer.disconnect(); };
}
