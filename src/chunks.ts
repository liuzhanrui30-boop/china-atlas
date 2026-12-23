// The Pages build holds back the file that later screens share (see deploy/github-pages.mjs).
// Wait for it before running a screen that needs it. Other builds have nothing to wait for.
type Host = typeof globalThis & {atlasShared?: () => Promise<void>};
export async function chunk<T>(load: () => Promise<T>): Promise<T> {
  await (globalThis as Host).atlasShared?.();
  return load();
}
