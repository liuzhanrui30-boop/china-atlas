import { cities } from './catalog';
import { toChinese } from './language';
import { browseCities, regions } from './regions';

const normalize = (value: string) => value.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f’'\s_-]/g, '');
export function resolveCity(key: string) {
  const normalized = normalize(key);
  const city = Object.values(cities).find(item => [item.id, item.name, item.chinese].some(value => normalize(value) === normalized));
  const matches = (value: string) => [value, toChinese(value)].some(label => normalize(label) === normalized);
  const name = city?.name ?? Object.keys(browseCities).find(matches)
    ?? regions.flatMap(region => region.cities).find(matches);
  return name ? { name, city, region: regions.find(region => region.cities.includes(name)) } : undefined;
}
