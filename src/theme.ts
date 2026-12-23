import {Appearance, Platform} from 'react-native';
import {read, write} from './storage';
import {themeColor, themeCss, tokens, variable as name} from './themeTokens';

type Token = keyof typeof tokens;
export type Appearances = 'system' | 'light' | 'dark';
export const appearanceKey = 'appearance';
const web = Platform.OS === 'web' && typeof document !== 'undefined';

export function savedAppearance(): Appearances {
  try {
    const value = read(appearanceKey);
    return value === 'light' || value === 'dark' ? value : 'system';
  } catch { return 'system'; }
}
export function isDark(choice = savedAppearance()): boolean {
  if (choice !== 'system') return choice === 'dark';
  if (web) return !!globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches;
  return Appearance.getColorScheme() === 'dark';
}

// The browser swaps CSS variables, so a change is instant and needs no render.
// Native style sheets are built once: a new choice applies the next time the app opens.
const column = !web && Platform.OS !== 'web' && isDark() ? 1 : 0;
const live = Object.fromEntries(Object.entries(tokens).map(([token, pair]) =>
  [token, Platform.OS === 'web' ? 'var(' + name(token) + ')' : pair[column]])) as Record<Token, string>;

export const palette = {
  ...live,
  // These sit on photographs or on filled controls and stay the same in both appearances.
  onPhoto: '#FFFFFF', onAccent: '#FFFFFF', night: '#0E2A52', photo: '#1B3557',
  photoGlass: 'rgba(8, 20, 42, .42)', photoLine: 'rgba(255, 255, 255, .34)', photoSoft: '#DCEBFF',
  mapHit: 'rgba(255, 255, 255, .002)', photoShadow: 'rgba(4, 14, 32, .38)', like: '#E23A55',
};

// Six text roles plus a display size for Chinese shown to another person.
export const size = { display: 44, title: 34, large: 28, heading: 22, lead: 20, card: 17, body: 16, note: 15, small: 13, tiny: 12 } as const;
export const spacing = { hair: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32, huge: 40 } as const;
export const radius = { small: 10, image: 16, card: 22, round: 999 } as const;

function paint(choice: Appearances) {
  if (choice === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = choice;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', themeColor[isDark(choice) ? 'dark' : 'light']);
}
export function setAppearance(choice: Appearances) {
  if (web) paint(choice);
  write(appearanceKey, choice);
}
if (web) {
  if (!document.getElementById('atlas-theme')) {
    const sheet = document.createElement('style');
    sheet.id = 'atlas-theme';
    sheet.textContent = themeCss;
    document.head.append(sheet);
  }
  paint(savedAppearance());
  globalThis.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => paint(savedAppearance()));
}
