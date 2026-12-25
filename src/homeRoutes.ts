import type {CityId, Interest} from './catalogTypes';
import type {Preferences} from './planner';
import type {IconName} from './ui';

export const classicCities = ['beijing', 'xian', 'shanghai'] as const;

export function tripRoute(pref: Preferences): CityId[] {
  if (pref.cities.length === 1) return [...pref.cities];
  return [pref.arrival, ...pref.cities.filter(city => city !== pref.arrival && city !== pref.departure), pref.departure];
}

export const routeCategories = ['All', 'Classic', 'Nature', 'Food & City', 'Culture'] as const;
export type RouteTemplate = {
  cover: string; split?: readonly number[];
  name: string; description: string; days: number; cities: readonly CityId[]; icon: IconName;
  category: Exclude<typeof routeCategories[number], 'All'>; roundTrip?: true;
  pace?: Preferences['pace']; interests?: Interest[];
};

export const templates: readonly RouteTemplate[] = [
  { days: 8, cover: 'palace', split: [3,2,3], name: 'Classic China', description: 'The Forbidden City, Great Wall, Terracotta Army and Bund.', icon: 'landmark', cities: classicCities, category: 'Classic' },
  { days: 6, cover: 'shantang', split: [1,2,2,1], name: 'Gardens of Jiangnan', description: 'Canal lanes, classical gardens and West Lake.', icon: 'walk', cities: ['shanghai', 'suzhou', 'hangzhou'], roundTrip: true, category: 'Culture' },
  { days: 6, cover: 'panda-base', split: [3,3], name: 'Pandas & 8D Chongqing', description: 'Panda mornings, riverside night views and Sichuan spice.', icon: 'pin', cities: ['chengdu', 'chongqing'], category: 'Food & City', interests: ['Nature', 'Food'] },
  { days: 7, cover: 'wulingyuan', split: [3,4], name: 'Avatar Peaks & Karst Rivers', description: 'Sandstone pillars, river bends and Yangshuo villages.', icon: 'walk', cities: ['zhangjiajie', 'guilin'], category: 'Nature', interests: ['Nature'] },
  { days: 6, cover: 'bell', split: [3,3], name: 'Two ancient capitals', description: 'The Forbidden City, Great Wall and Terracotta Army.', icon: 'landmark', cities: ['beijing', 'xian'], category: 'Culture' },
  { days: 6, cover: 'victoria-harbour', split: [2,2,2], name: 'Greater Bay Food & Skyline', description: 'Dim sum, coastal walks and the Victoria Harbour ferry.', icon: 'train', cities: ['guangzhou', 'shenzhen', 'hongkong'], category: 'Food & City', interests: ['Food', 'Modern city'] },
  { days: 7, cover: 'crescent-lake', split: [2,2,3], name: 'Ancient Silk Road', description: 'Imperial history, cave art and Xinjiang bazaars.', icon: 'landmark', cities: ['xian', 'dunhuang', 'urumqi'], category: 'Culture' },
  { days: 5, cover: 'jade-dragon', split: [5], name: 'Yunnan Slow Mountains', description: 'Lijiang old towns, snowy peaks and time for a slower walk.', icon: 'walk', cities: ['lijiang'], category: 'Nature', pace: 'Relaxed', interests: ['Nature', 'History'] },
  { days: 7, cover: 'gulangyu', split: [2,2,3], name: 'History, Canals & Coast', description: 'Shanghai lanes, Nanjing walls and Xiamen island walks.', icon: 'train', cities: ['shanghai', 'nanjing', 'xiamen'], category: 'Culture' },
  { days: 7, cover: 'saint-sophia', split: [3,4], name: 'Winter Ice & Imperial North', description: 'Beijing’s palaces and Harbin’s seasonal ice sculptures.', icon: 'pin', cities: ['beijing', 'harbin'], category: 'Nature', interests: ['History', 'Nature'] },
  { days: 14, cover: 'li-river', split: [3,2,2,2,3,2], name: 'Grand China Two-Week Loop', description: 'Five cities from Beijing’s hutongs to Shanghai’s Bund.', icon: 'globe', cities: ['beijing', 'xian', 'chengdu', 'guilin', 'shanghai'], roundTrip: true, category: 'Classic' },
  { days: 10, cover: 'yuyuan', split: [4,3,3], name: 'China at an easy pace', description: 'Slower mornings and more time for local food and neighbourhoods.', icon: 'timer', cities: classicCities, category: 'Classic', pace: 'Relaxed' },
  { days: 8, cover: 'ls-potala', split: [3,5], name: 'Railway to the Roof of the World', description: 'Qinghai Lake, then the train across the plateau to Lhasa.', icon: 'globe', cities: ['xining', 'lhasa'], category: 'Nature', pace: 'Relaxed', interests: ['Nature', 'History'] },
  { days: 8, cover: 'km-stone-forest', split: [2,3,3], name: 'Yunnan from Lakes to Snow Peaks', description: 'Kunming’s stone forest, Dali’s lake villages and Lijiang old town.', icon: 'walk', cities: ['kunming', 'dali', 'lijiang'], category: 'Nature', interests: ['Nature', 'History'] },
  { days: 9, cover: 'dt-yungang', split: [3,3,3], name: 'Beijing and Old Shanxi', description: 'Cliffside Buddhas, a hanging temple and a walled town of bankers.', icon: 'landmark', cities: ['beijing', 'datong', 'pingyao'], category: 'Culture', interests: ['History'] },
  { days: 8, cover: 'hs-mountain', split: [2,3,3], name: 'Yellow Mountain and Porcelain', description: 'West Lake, granite peaks above the clouds and a working kiln town.', icon: 'walk', cities: ['hangzhou', 'huangshan', 'jingdezhen'], category: 'Nature', interests: ['Nature', 'History'] },
  { days: 7, cover: 'ly-longmen', split: [3,4], name: 'Xi’an, Luoyang and Shaolin', description: 'The Terracotta Army, Longmen’s stone Buddhas and Shaolin kung fu.', icon: 'landmark', cities: ['xian', 'luoyang'], category: 'Culture', interests: ['History'] },
  { days: 5, cover: 'gy-huangguoshu', split: [5], name: 'Waterfalls and Villages of Guizhou', description: 'Huangguoshu’s curtain of water and Miao hillside villages.', icon: 'walk', cities: ['guiyang'], category: 'Nature', interests: ['Nature', 'History'] },
  { days: 5, cover: 'sy-bay', split: [5], name: 'Beach Days in Sanya', description: 'Warm sea, rainforest walks and seafood in the south of Hainan.', icon: 'pin', cities: ['sanya'], category: 'Nature', pace: 'Relaxed', interests: ['Nature', 'Food'] },
  { days: 6, cover: 'mo-senado', split: [3,3], name: 'Two Harbours: Hong Kong and Macao', description: 'Peak views and ferries, then Portuguese tiles and egg tarts.', icon: 'train', cities: ['hongkong', 'macao'], category: 'Food & City', interests: ['Food', 'Modern city'] },
  { days: 8, cover: 'kg-old-city', split: [2,6], name: 'Xinjiang and Old Kashgar', description: 'Ürümqi’s museum, then tea houses, bazaars and the Pamir road.', icon: 'globe', cities: ['urumqi', 'kashgar'], category: 'Culture', interests: ['History', 'Nature'] },
];

export function previewCities(route: RouteTemplate) {
  return route.roundTrip ? [...route.cities, route.cities[0]!] : route.cities;
}

// Bilingual captions visible in Discover, without the city guide catalogue.
export const homeCities = {
  beijing: '北京', shanghai: '上海', zhangjiajie: '张家界', chengdu: '成都', guilin: '桂林', xian: '西安',
  lijiang: '丽江', chongqing: '重庆', suzhou: '苏州', hangzhou: '杭州', guangzhou: '广州', shenzhen: '深圳',
} satisfies Partial<Record<CityId, string>>;
