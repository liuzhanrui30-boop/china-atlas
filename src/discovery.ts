import { cities, cityIds, type CityId, type Place } from './catalog';
import { normalize, sightAliases } from './sightNames';
export { normalize } from './sightNames';
import { toChinese } from './language';
import { phrases, type Phrase } from './phrases';

const nicknames: Partial<Record<CityId, string[]>> = {
  beijing: ['peking'], guangzhou: ['canton'], hongkong: ['hk', 'hksar'],
  chongqing: ['chungking'], xiamen: ['amoy'], nanjing: ['nanking'], urumqi: ['wulumuqi', 'urumchi'],
};
const cityKeys = cityIds.map(id => ({ city: cities[id],
  keys: [cities[id].name, cities[id].chinese, id, ...nicknames[id] ?? []].map(normalize) }));
const cards: { group: string; card: Phrase }[] = Object.entries(phrases).flatMap(([group, items]) =>
  items.map(card => ({ group, card })));
const dishes = cityIds.flatMap(city => (cities[city].dishes ?? []).map(dish => ({ city, dish })));

export function searchAtlas(query: string, catalog: Place[]) {
  const key = normalize(query);
  const city = key ? cityKeys.find(item => item.keys.includes(key))?.city : undefined;
  const matches = (...values: string[]) => values.some(value => normalize(value).includes(key));
  return {
    city,
    places: key ? catalog.filter(place => city ? place.city === city.id :
      matches(place.name, toChinese(place.name), place.address, place.zone, ...sightAliases(place.id))) : [],
    food: key && !city ? dishes.filter(({ dish }) => matches(dish.name, dish.chinese, dish.pinyin)) : [],
    phrases: key && !city ? cards.filter(({ group, card }) => matches(group, toChinese(group), ...card)) : [],
  };
}
