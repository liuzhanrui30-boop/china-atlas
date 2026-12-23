import type {CityId, Place} from './catalog';
import {addedHubs} from './moreCityGuides';
import type {IconName} from './ui';

export const hubs: Record<CityId, string> = {
  beijing: 'Beijing Capital (PEK)', xian: 'Xi’an North', shanghai: 'Shanghai Hongqiao', suzhou: 'Suzhou Railway Station',
  hangzhou: 'Hangzhou East', chengdu: 'Chengdu East', chongqing: 'Chongqing North', guilin: 'Guilin Railway Station',
  zhangjiajie: 'Zhangjiajie West', lijiang: 'Lijiang Railway Station', guangzhou: 'Guangzhou South', shenzhen: 'Shenzhen North',
  hongkong: 'Hong Kong West Kowloon', nanjing: 'Nanjing South', xiamen: 'Xiamen Railway Station', harbin: 'Harbin Railway Station',
  dunhuang: 'Dunhuang Railway Station', urumqi: 'Ürümqi Railway Station', ...addedHubs,
};

// Keep the original city section keys for existing history entries.
export const citySections = {
  Places: ['Top sights', 'landmark'], Food: ['Food', 'food'], Stay: ['Where to stay', 'bed'],
  Transit: ['Getting around', 'train'], Areas: ['Neighbourhoods', 'map'], Tips: ['Local tips', 'help'], Photos: ['Photos', 'photo'],
} as const;
export const placeSections = {
  Visit: ['What to see', 'explore'], Tickets: ['Tickets and booking', 'ticket'], Directions: ['How to get there', 'navigate'],
  Driver: ['Show address to driver', 'translate'], Notes: ['Good to know', 'book'],
} as const;
export const regionSections = {
  Picks: ['How to split your time', 'route'], Cities: ['Cities', 'map'], Tips: ['Local tips', 'help'],
} as const;
export type CitySection = 'Overview' | keyof typeof citySections | import('./cityReading').Topic;
export type PlaceSection = keyof typeof placeSections;
export type RegionSection = keyof typeof regionSections;

export function sectionRows<K extends string>(sections: Record<K, readonly [string, IconName]>) {
  return (Object.keys(sections) as K[]).map(key => {
    const [title, icon] = sections[key];
    return {key, title, icon};
  });
}

export function neighbourhoods(places: Place[]) {
  return [...new Set(places.map(place => place.zone).filter(Boolean))];
}
