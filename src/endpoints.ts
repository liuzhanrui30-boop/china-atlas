import { Platform } from 'react-native';
import {config} from './hosting';

const local = Platform.OS === 'web' && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const https = (explicit: string | undefined, fallback: string) => config.target==='sites'&&explicit?.startsWith('https://') ? explicit : fallback;
export const termsURL = config.web + '/terms/';
export const privacyURL = https(process.env.EXPO_PUBLIC_PRIVACY_URL, config.privacy);
export const supportURL = https(process.env.EXPO_PUBLIC_SUPPORT_URL, config.support);
export const mediaURL = https(process.env.EXPO_PUBLIC_MEDIA_URL, local ? '' : config.cloud).replace(/\/$/,'');
export const syncURL = https(process.env.EXPO_PUBLIC_SYNC_URL, (local ? '' : config.cloud) + '/api/sync');
// Native SecureStore survives an app update. Never repoint a web session,
// a staging build or an arbitrary endpoint override.
export const previousNativeSyncURL = Platform.OS!=='web' && config.target==='production' &&
  !config.cloud.endsWith('.invalid') ? config.oldCloud+'/api/sync' : undefined;
export const diagnosticsURL=(local?'':config.cloud)+'/api/diagnostics';
export const reportURL = config.cloud + '/api/support';
export const agencyURL = (local ? '' : config.cloud) + '/api/support';
export const planURL = https(process.env.EXPO_PUBLIC_PLANNER_URL, (local ? '' : config.cloud) + '/api/plan');
export const translateURL = https(process.env.EXPO_PUBLIC_TRANSLATE_URL, (local ? '' : config.cloud) + '/api/language');
export const signURL=https(process.env.EXPO_PUBLIC_SIGN_URL, (local ? '' : config.cloud)+'/api/sign');
export const weatherURL = https(process.env.EXPO_PUBLIC_WEATHER_URL, config.cloud + '/api/weather');
export const infoLink = (url:string, language:string) => language==='zh' && (url===config.support || url===config.privacy || url===termsURL) ? url+'zh/' : url;
