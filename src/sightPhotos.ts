import { licensedPhotos } from './fieldPhotos';
import { cityPhotos, photoCredits } from './cityPhotos';
import type { Place } from './catalogTypes';
import { addedStops } from './moreCities';
import { regionPhotos } from './regionPhotos';

export const sightCredits: readonly { id: string; author: string; image: number; original: string }[] = [
  {
    id: 'great-wall', author: 'Carol Jeng', image: require('../assets/sights/great-wall.jpg'),
    original: 'https://unsplash.com/photos/the-great-wall-of-china-jv3wUwk94tQ',
  },
  {
    id: 'panda-base', author: 'Yu Wang', image: require('../assets/sights/panda-base.jpg'),
    original: 'https://unsplash.com/photos/walking-panda-front-of-concrete-building-fFO5DsFV5gk',
  },
  {
    id: 'army', author: 'HsinKai Tai', image: require('../assets/sights/army.jpg'),
    original: 'https://unsplash.com/photos/ancient-terracotta-warrior-statues-in-a-museum-27d13DX2D1M',
  },
  {
    id: 'temple-heaven', author: 'Filiz Elaerts', image: require('../assets/sights/temple-heaven.jpg'),
    original: 'https://unsplash.com/photos/temple-of-heaven-in-beijing-HvX80Se8d5s',
  },
  {
    id: 'bell', author: 'Filiz Elaerts', image: require('../assets/sights/bell.jpg'),
    original: 'https://unsplash.com/photos/bell-tower-of-xian-in-china-hEoOEeEO6RQ',
  },
  {
    id: 'summer-palace', author: 'zhang kaiyv', image: require('../assets/sights/summer-palace.jpg'),
    original: 'https://unsplash.com/photos/a-building-on-a-hill-by-the-water-z0_4Xf4mHX4',
  },
  {
    id: 'yuyuan', author: 'Roméo A.', image: require('../assets/sights/yuyuan.jpg'),
    original: 'https://unsplash.com/photos/people-are-in-a-gazebo-surrounded-by-nature--pZW3yCjzO8',
  },
  {
    id: 'tianmen', author: 'Jun Hong', image: require('../assets/sights/tianmen.jpg'),
    original: 'https://unsplash.com/photos/towering-mountain-with-a-natural-arch-and-a-long-staircase-bXo6TTlgPbs',
  },
  {
    id: 'victoria-peak', author: 'Roméo A.', image: require('../assets/sights/victoria-peak.jpg'),
    original: 'https://unsplash.com/photos/a-view-of-a-large-city-with-mountains-in-the-background-YF6qPL1vYsQ',
  },
  {
    id: 'shantang', author: '一只猫的橘', image: require('../assets/sights/shantang.jpg'),
    original: 'https://unsplash.com/photos/a-river-that-has-some-lights-on-the-side-of-it-g93zbT4Smlg',
  },
  {
    id: 'tower', author: 'Declan Sun', image: require('../assets/sights/tower.jpg'),
    original: 'https://unsplash.com/photos/shanghai-tower-twisting-glass-skyscraper-BZCTl8gOkiU',
  },
  {
    id: 'nanjing-road', author: 'Nick Guenov', image: require('../assets/sights/nanjing-road.jpg'),
    original: 'https://unsplash.com/photos/people-walk-down-a-street-lined-with-buildings-at-night-y4SnkuWkf8g',
  },
  {
    id: 'liziba', author: 'ダモ リ', image: require('../assets/sights/liziba.jpg'),
    original: 'https://unsplash.com/photos/a-group-of-people-walking-down-a-street-next-to-tall-buildings-ED8lFt5F0NI',
  },
  {
    id: 'shenzhen-bay', author: 'T Y', image: require('../assets/sights/shenzhen-bay.jpg'),
    original: 'https://unsplash.com/photos/city-skyline-silhouetted-against-a-colorful-sunset-sky-vqt7G-CldEs',
  },
  {
    id: 'jade-dragon', author: 'Piiko', image: require('../assets/sights/jade-dragon.jpg'),
    original: 'https://unsplash.com/photos/a-horse-stands-before-snowy-mountains-_4K9-M6ZHgo',
  },
  {
    id: 'grand-bazaar', author: 'Archcookie', image: require('../assets/sights/grand-bazaar.jpg'),
    original: 'https://unsplash.com/photos/a-tall-building-with-a-green-dome-on-top-of-it-jIZNP7opDqs',
  },
  {
    id: 'fuzimiao', author: 'Akira', image: require('../assets/sights/fuzimiao.jpg'),
    original: 'https://unsplash.com/photos/a-river-running-through-a-city-under-a-cloudy-sky-28PPWphsRrU',
  },
];

export const landmarkPhotos = new Set([
  'palace', 'wall', 'bund', 'humble-garden', 'west-lake', 'hongyadong', 'li-river', 'wulingyuan',
  'lijiang-old-town', 'canton-tower', 'victoria-harbour', 'gulangyu', 'saint-sophia', 'crescent-lake', 'tianchi',
]);

// Dali has its own guide now. The two sights kept under Lijiang for saved trips share their photos.
const sameSight: Record<string, string> = { 'dl-erhai': 'erhai', 'dl-town': 'dali-old-town' };
const licensed = (place: Place) => licensedPhotos[sameSight[place.id] ?? place.id];

export function sightPhoto(place: Place) {
  return licensed(place)?.image ?? (landmarkPhotos.has(place.id)
    ? cityPhotos[place.city] : sightCredits.find(credit => credit.id === place.id)?.image)
    ?? regionPhotos[addedStops[place.id] ?? '']?.source;
}

export function sightAttribution(place: Place) {
  const photo = licensed(place);
  if (photo) return photo;
  if (landmarkPhotos.has(place.id)) return photoCredits.find(item=>item.city===place.city);
  const shared = regionPhotos[addedStops[place.id] ?? ''];
  if (shared) return {author:shared.artist,original:shared.url,license:shared.license,terms:shared.terms};
  const credit = sightCredits.find(item=>item.id===place.id);
  return credit ? {...credit,license:'Unsplash',terms:'https://unsplash.com/license'} : undefined;
}
