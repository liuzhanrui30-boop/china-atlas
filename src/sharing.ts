import { Platform } from 'react-native';
import {config} from './hosting';
import { encodeRoute, type AppRoute } from './router';

export const webPreview = Platform.OS === 'web' && process.env.EXPO_PUBLIC_PREVIEW === '1';
export const webShare = webPreview || (Platform.OS === 'web' && !!process.env.EXPO_PUBLIC_PAGES_BASE);

// Never copy the current search string, preview invitation or private URL fragment.
export function publicLink(route:AppRoute){
  return config.web+encodeRoute(route)+'/';
}
