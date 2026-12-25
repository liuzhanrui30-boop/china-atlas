import {cities, type CityId} from './catalog';
import {ranked, searchWords} from './searchWords';
import {cityNicknames, normalize} from './sightNames';
import {regions} from './regions';

/** Every city a trip can include, in the order people usually look for them. */
export const cityGroups: readonly {name: readonly [en: string, zh: string]; ids: readonly CityId[]}[] = [
  {name: ['First-trip favourites', '初次来华常选'], ids: ['beijing', 'shanghai', 'xian', 'chengdu', 'guilin', 'zhangjiajie', 'hongkong']},
  {name: ['North and northeast', '华北与东北'], ids: ['tianjin', 'chengde', 'datong', 'pingyao', 'hohhot', 'harbin', 'shenyang', 'yanji']},
  {name: ['East', '华东'], ids: ['suzhou', 'hangzhou', 'nanjing', 'huangshan', 'jingdezhen', 'xiamen', 'qingdao']},
  {name: ['Central', '华中'], ids: ['luoyang', 'wuhan', 'changsha']},
  {name: ['Southwest', '西南'], ids: ['chongqing', 'guiyang', 'kunming', 'dali', 'lijiang', 'lhasa']},
  {name: ['South coast and islands', '华南与海岛'], ids: ['guangzhou', 'shenzhen', 'sanya', 'macao', 'taipei']},
  {name: ['Northwest', '西北'], ids: ['dunhuang', 'xining', 'yinchuan', 'urumqi', 'kashgar']},
];

export function matchCities(query: string, ids: readonly CityId[]) {
  const {key,score} = searchWords(query);
  if (!key) return [...ids];
  // “Yunnan” finds Kunming, Dali and Lijiang.
  const nearby = new Set(regions.filter(region => key.length > 1 && [region.name, region.chinese].some(value => normalize(value).startsWith(key))).flatMap(region => region.cities));
  return ranked(ids,id => Math.max(nearby.has(cities[id].name)?2:0,
    score([cities[id].name,cities[id].chinese,id,...cityNicknames[id] ?? []]))).map(hit=>hit.item);
}
