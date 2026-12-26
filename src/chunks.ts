// Only processed web exports split shared Metro definitions into groups.
// The default covers every screen. A smaller group must match the static
// dependency closure verified by deploy/web-chunks.mjs at export.
export type ChunkGroup = 'start' | 'plan' | 'city' | 'all';
type Host = typeof globalThis & {
  atlasShared?: (group:ChunkGroup) => Promise<void>;
  atlasPhotos?: Promise<void>;
  atlasLoading?: (active:boolean) => void;
};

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
