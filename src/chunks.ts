// Only processed web exports split shared Metro definitions into groups.
// The default covers every screen. A smaller group must match the static
// dependency closure verified by deploy/web-chunks.mjs at export.
export type ChunkGroup = 'start' | 'plan' | 'city' | 'all';
type Host = typeof globalThis & {
  atlasShared?: (group:ChunkGroup) => Promise<void>;
  atlasPhotos?: Promise<void>;
  atlasHomePaint?: Promise<void>;
  atlasLoading?: (active:boolean) => void;
};

// A document with an HTML overview releases background work after the live
// map has painted. Never hold explicit navigation, retries or native apps here.
export function afterHomePaint() { return (globalThis as Host).atlasHomePaint; }
export function afterHomePhotos() { return (globalThis as Host).atlasPhotos; }
export async function chunk<T>(load: () => Promise<T>, group:ChunkGroup = 'all'): Promise<T> {
  await afterHomePhotos();
  const host = globalThis as Host;
  const activity = host.atlasLoading;
  activity?.(true);
  try {
    await host.atlasShared?.(group);
    return await load();
  } finally {
    activity?.(false);
  }
}
