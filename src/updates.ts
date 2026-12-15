import { z } from 'zod';
import { places, type Place } from './catalog';

export const contentUrl = typeof document !== 'undefined' && process.env.EXPO_PUBLIC_PREVIEW === '1'
  ? '/api/guide' : process.env.EXPO_PUBLIC_CONTENT_URL;
const version = z.string().regex(/^\d{4}-\d{2}-\d{2}\.\d{3}$/);
const text = z.string().trim().min(1).max(1600);
const https = z.url({ protocol: /^https$/ });
const changes = z.strictObject({
  hours:text.optional(),bestTime:text.optional(),address: text.optional(), note: text.optional(), price: text.optional(),
  closure: z.number().int().min(0).max(6).nullable().optional(),
  reservation: text.nullable().optional(), url: https.optional(),
  verified: z.iso.date(),
});
const packageSchema = z.strictObject({
  schema: z.literal(1), version,
  places: z.record(z.string(), changes),
});
export const bundledVersion = '2026-12-10.001';
export type ContentPackage = z.infer<typeof packageSchema>;

export function decodePackage(input: unknown): ContentPackage {
  const result = packageSchema.parse(input);
  const known = new Set(places.map(place => place.id));
  if (Object.keys(result.places).some(id => !known.has(id))) throw new Error('Unknown place in the update.');
  return result;
}

export function applyContent(content: ContentPackage | undefined): Place[] {
  if (!content || content.version <= bundledVersion) return places;
  return places.map(place => {
    const patch = content.places[place.id];
    if (!patch) return place;
    const { closure, reservation, ...rest } = patch;
    return {
      ...place, ...rest,
      ticketCny: patch.price ?? place.ticketCny,
      bookingTip: reservation === undefined ? place.bookingTip : reservation ?? undefined,
      closure: closure === null ? undefined : closure ?? place.closure,
      reservation: reservation === null ? undefined : reservation ?? place.reservation,
    };
  });
}

export async function fetchContent(currentVersion: string): Promise<ContentPackage | undefined> {
  if (!contentUrl || (contentUrl !== '/api/guide' && !https.safeParse(contentUrl).success)) throw new Error('An HTTPS update address is required.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(contentUrl, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Update service is unavailable.');
    const data = await response.text();
    if (data.length > 160_000) throw new Error('Update is too large.');
    const latest = decodePackage(JSON.parse(data));
    return latest.version > currentVersion ? latest : undefined;
  } finally {
    clearTimeout(timeout);
  }
}

