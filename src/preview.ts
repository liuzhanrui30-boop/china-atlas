import { Platform } from 'react-native';
import type { Trip } from './planner';
import { tripCode } from './transfer';

export { readSharedTrip } from './transfer';

export const webPreview = Platform.OS === 'web' && process.env.EXPO_PUBLIC_PREVIEW === '1';
export const webShare = webPreview || (Platform.OS === 'web' && !!process.env.EXPO_PUBLIC_PAGES_BASE);

export function tripLink(trip: Trip): string {
  const url = new URL(location.href);
  url.search = '';
  url.hash = tripCode(trip);
  return url.toString();
}
