import {guidePhotos, type GuidePhoto} from './guidePhotoAssets';
import {imageSource} from './imageSource';
import type {Asset} from './offlinePack';

export function galleryFor(city: string, sightId?: string) {
  return guidePhotos.filter(p => p.city === city && (!sightId || p.sightId === sightId));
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

// Percentages in the original image. Keep a rectangle around the focus in
// view, even if a tall subject or a panorama needs room beside it.
export function photoFrame(photo: Pick<GuidePhoto, 'width' | 'height' | 'focus' | 'keep'>, w: number, h: number) {
  const scale = Math.min(1, Math.max(w / photo.width, h / photo.height),
    w / (photo.width * photo.keep[0]! / 100), h / (photo.height * photo.keep[1]! / 100));
  const width = photo.width * scale, height = photo.height * scale;
  function offset(frame: number, size: number, focus: number) {
    return size <= frame ? (frame - size) / 2 : Math.min(0, Math.max(frame - size, frame / 2 - size * focus / 100));
  }
  return {width, height, left: offset(w, width, photo.focus[0]!), top: offset(h, height, photo.focus[1]!)};
}
