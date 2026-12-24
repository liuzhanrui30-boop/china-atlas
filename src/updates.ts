import { z } from 'zod';
import { applyContent, contentUrl } from './content';
import {bundledVersion,decodePackage,type ContentPackage} from './guideSchema';
export {applyContent,bundledVersion,contentUrl,decodePackage,type ContentPackage};
const https=z.url({protocol:/^https$/});

export async function fetchContent(currentVersion: string): Promise<ContentPackage | undefined> {
  if (!contentUrl || (contentUrl !== '/api/guide' && !https.safeParse(contentUrl).success)) throw new Error('An HTTPS update address is required.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(contentUrl, { referrerPolicy: 'no-referrer', signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Update service is unavailable.');
    const data = await response.text();
    if (data.length > 160_000) throw new Error('Update is too large.');
    const latest = decodePackage(JSON.parse(data));
    return latest.version > currentVersion ? latest : undefined;
  } finally {
    clearTimeout(timeout);
  }
}

