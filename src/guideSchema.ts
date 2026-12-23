import {z} from 'zod';
import {places} from './catalog';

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
export { bundledVersion } from './guideVersion';
export type ContentPackage = z.infer<typeof packageSchema>;

export function decodePackage(input: unknown): ContentPackage {
  const result = packageSchema.parse(input);
  const known = new Set(places.map(place => place.id));
  if (Object.keys(result.places).some(id => !known.has(id))) throw new Error('Unknown place in the update.');
  return result;
}
