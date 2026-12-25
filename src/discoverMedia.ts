import type {CityId, Place} from './catalog';
import {chunk} from './chunks';
import {cityPhotos} from './cityPhotos';
import {cardPreview} from './cardMedia';
import {localOnly, originalFirst, type PhotoTheme} from './guideCovers';
import type {PhotoSource} from './imageSource';
import type {RouteTemplate} from './planner';
import {images} from './regionMedia';
import {routeCover, routeSubject} from './routeCover';
import {sightPhoto} from './sightPhotos';
export {whenVisible} from './cardMedia';

export type Cover = {theme: PhotoTheme} | {city: CityId} | {place: Place} | {route: RouteTemplate; scheduled?: string | null} | {region: string; photo?: number};
export type CardPhoto = {source: PhotoSource; captionEn?: string; captionZh?: string; focus?: number[]};

export function coverSource(cover: Cover): PhotoSource | undefined {
  if ('theme' in cover) return undefined;
  if ('city' in cover) return cityPhotos[cover.city];
  if ('place' in cover) return sightPhoto(cover.place);
  if ('route' in cover) return routeCover(cover.route, cover.scheduled);
  if (cover.photo !== undefined) return images[cover.region + cover.photo]?.source;
  return [0, 1, 2, 3].map(i => images[cover.region + i]).find(Boolean)?.source;
}

export async function cardPhoto(cover: Cover, base?: string): Promise<CardPhoto | undefined> {
  if (!('region' in cover)) {
    const place = 'route' in cover ? routeSubject(cover.route, cover.scheduled) : 'place' in cover ? cover.place : undefined;
    const city = place?.city ?? ('city' in cover ? cover.city : 'route' in cover ? cover.route.cities[0] : undefined);
    const key = 'theme' in cover ? 'theme/' + cover.theme : place ? 'place/' + place.id : 'city/' + city;
    if (!place || !(localOnly.has(place.id) || originalFirst.has(place.id))) {
      if (base) {
        const card = await cardPreview(base, key);
        if (card) return card;
      } else {
        // Native and development builds read the same bundled files as the guide.
        const {loadGallery} = await chunk(() => import('./GuideHeader'));
        const gallery = await loadGallery();
        const photo = 'theme' in cover ? gallery.themePhoto(cover.theme) : city && gallery.galleryFor(city, place?.id)[0];
        if (photo) return {...photo, source: photo.image()};
      }
    }
  }
  const source = coverSource(cover);
  return source == null ? undefined : {source};
}
