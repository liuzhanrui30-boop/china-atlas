import {publicPlaces} from './publicPlaces';
import { Platform } from 'react-native';
import {config} from './hosting';
import {resolveCity} from './cityLookup';
import { encodeRoute, type AppRoute } from './router';

export const webPreview = Platform.OS === 'web' && process.env.EXPO_PUBLIC_PREVIEW === '1';
export const webShare = webPreview || (Platform.OS === 'web' && !!process.env.EXPO_PUBLIC_PAGES_BASE);

// Never copy the current search string, preview invitation or private URL fragment.
export function publicLink(route:AppRoute){
  if (route.name==='route'||route.name==='place'&&publicPlaces.has(route.id)) return config.web+'/guides'+encodeRoute(route)+'/';
  if (route.name==='city') {
    const city=resolveCity(route.key);
    if (city) return config.web+'/guides/city/'+(city.city?.id??city.name.toLowerCase())+'/';
  }
  return config.web+encodeRoute(route)+'/';
}
