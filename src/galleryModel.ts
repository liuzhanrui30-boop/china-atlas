import {guidePhotos, type GuidePhoto} from './guidePhotoAssets';
import {themePhotos, type PhotoTheme} from './guideCovers';
import {imageSource} from './imageSource';
import type {Asset} from './offlinePack';

export function galleryFor(city: string, sightId?: string) {
  return guidePhotos.filter(p => p.city === city && (!sightId || p.sightId === sightId));
}

export function themePhoto(theme: PhotoTheme) {
  return guidePhotos.find(photo => photo.id === themePhotos[theme]);
}

// Expo Web exports local URI descriptors. Reading them for an explicit
// download doesn't instantiate Image views or fetch the other photographs.
export function galleryAssets(): Asset[] {
  return guidePhotos.map(photo => {
    const source = imageSource(photo.image());
    if (typeof source === 'number') throw Error('Expected a web photo URI');
    const guides = ['city/' + photo.city];
    if (photo.sightId) guides.push('place/' + photo.sightId);
    return {path: source.uri, bytes: photo.bytes, guides};
  });
}

// The header always covers its box. The credit sheet shows the whole photo.
export function photoFrame(photo: Pick<GuidePhoto, 'width' | 'height' | 'focus' | 'keep'>, w: number, h: number) {
  const scale = Math.max(w / photo.width, h / photo.height);
  const width = Math.max(w, photo.width * scale), height = Math.max(h, photo.height * scale);
  function offset(frame: number, size: number, axis: number) {
    const point = size * photo.focus[axis]! / 100;
    // Start with a centred crop. Slide just far enough to include the marked
    // area. If it is too large, centre the focus, stopping at the image edges.
    const radius = Math.min(frame / 2, size * photo.keep[axis]! / 200);
    const start = Math.min(point - radius, Math.max(point + radius - frame, (size - frame) / 2));
    return Math.min(0, Math.max(frame - size, -start));
  }
  return {width, height, left: offset(w, width, 0), top: offset(h, height, 1)};
}
