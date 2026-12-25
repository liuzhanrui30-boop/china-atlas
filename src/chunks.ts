// The Pages build holds back the file that later screens share (see deploy/github-pages.mjs).
// Wait for it before running a screen that needs it. Other builds have nothing to wait for.
type Host = typeof globalThis & {atlasShared?: () => Promise<void>; atlasPhotos?: Promise<void>};

// The exported home starts both covers during HTML parsing. Other pages and
// native builds have no barrier. A failed image must never block navigation.
export function afterHomePhotos() { return (globalThis as Host).atlasPhotos; }
export async function chunk<T>(load: () => Promise<T>): Promise<T> {
  await afterHomePhotos();
  await (globalThis as Host).atlasShared?.();
  return load();
}
