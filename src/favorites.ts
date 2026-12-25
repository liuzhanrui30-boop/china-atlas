import { read, write } from './storage';
import {storedObject} from './localFields';

export type Favorites = { cities: string[]; places: string[] };
const storageKey = 'favorites-v1';

export function loadFavorites(): Favorites {
  try {
    const stored: Partial<Favorites> | null = JSON.parse(read(storageKey) ?? 'null');
    const strings = (items: unknown) => Array.isArray(items)
      ? [...new Set(items.filter((item): item is string => typeof item === 'string' && item.length > 0))]
      : [];
    return { cities: strings(stored?.cities), places: strings(stored?.places) };
  } catch {
    return { cities: [], places: [] };
  }
}

function toggle(group: keyof Favorites, id: string, current: Favorites): Favorites {
  const favorites = { ...current, [group]: current[group].includes(id)
    ? current[group].filter(value => value !== id)
    : [...current[group], id] };
  write(storageKey, JSON.stringify({...storedObject(read(storageKey)),...favorites}));
  return favorites;
}

export function toggleFavoriteCity(id: string, current = loadFavorites()): Favorites {
  return toggle('cities', id, current);
}

export function toggleFavoritePlace(id: string, current = loadFavorites()): Favorites {
  return toggle('places', id, current);
}
