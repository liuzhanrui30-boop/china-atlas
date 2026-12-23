import {useSyncExternalStore} from 'react';
import {isCountry, type CountryCode} from './entryCheck';
import {passportKey} from './passportKey';
import {read, removeKeys, write} from './storage';

// The passport choice stays on this device. It is never synced or sent with a question.
export {passportKey};
const listeners = new Set<() => void>();
let current: CountryCode | null | undefined;
export function passportCountry(): CountryCode | undefined {
  if (current === undefined) {
    let saved: string | null = null;
    try { saved = read(passportKey); } catch { /* Private browsing can refuse storage. */ }
    current = isCountry(saved) ? saved : null;
  }
  return current ?? undefined;
}
export function savePassportCountry(country?: CountryCode) {
  current = country ?? null;
  try { if (country) write(passportKey, country); else removeKeys([passportKey]); } catch { /* Keep the choice for this visit. */ }
  listeners.forEach(listener => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
export const usePassportCountry = () => useSyncExternalStore(subscribe, passportCountry, () => undefined);
