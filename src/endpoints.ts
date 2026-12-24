import { Platform } from 'react-native';
import config from './publicConfig.json';

const local = Platform.OS === 'web' && typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const https = (explicit: string | undefined, fallback: string) => explicit?.startsWith('https://') ? explicit : fallback;
export const privacyURL = https(process.env.EXPO_PUBLIC_PRIVACY_URL, config.privacy);
export const supportURL = https(process.env.EXPO_PUBLIC_SUPPORT_URL, config.support);
export const mediaURL = https(process.env.EXPO_PUBLIC_MEDIA_URL, local ? '' : config.cloud).replace(/\/$/,'');
export const syncURL = https(process.env.EXPO_PUBLIC_SYNC_URL, (local ? '' : config.cloud) + '/api/sync');
export const reportURL = config.cloud + '/api/support';
export const planURL = https(process.env.EXPO_PUBLIC_PLANNER_URL, (local ? '' : config.cloud) + '/api/plan');
export const translateURL = https(process.env.EXPO_PUBLIC_TRANSLATE_URL, (local ? '' : config.cloud) + '/api/language');
export const signURL=https(process.env.EXPO_PUBLIC_SIGN_URL, (local ? '' : config.cloud)+'/api/sign');
export const weatherURL = https(process.env.EXPO_PUBLIC_WEATHER_URL, config.cloud + '/api/weather');
export const infoLink = (url:string, language:string) => language==='zh' && (url===config.support || url===config.privacy) ? url+'zh/' : url;
