import {storageChanged} from './storageEvents';

export function read(key: string): string | null {
  return globalThis.localStorage?.getItem('china-atlas:' + key) ?? null;
}

export function write(key: string, value: string): void {
  globalThis.localStorage.setItem('china-atlas:' + key, value);
  storageChanged(key);
}

export function removeKeys(keys: string[]): void {
  for (const key of keys) {
    globalThis.localStorage.removeItem('china-atlas:' + key);
    storageChanged(key);
  }
}

