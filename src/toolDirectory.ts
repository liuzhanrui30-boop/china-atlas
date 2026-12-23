import type {IconName} from './ui';

export const tools = {
  visa: ['Entry requirements', 'globe'], apps: ['Essential apps', 'phone'], arrival: ['Arrival', 'plane'],
  payments: ['Payments & SIM', 'wallet'], leave: ['Going home', 'trip'],
  stations: ['Stations & airports', 'pin'], transport: ['Trains and local transport', 'train'],
  translation: ['Translation', 'translate'], phrases: ['Quick phrases', 'message'],
  currency: ['Currency converter', 'wallet'], dietary: ['Food and allergy cards', 'food'],
  help: ['Travel help', 'rescue'], emergency: ['Emergency and safety', 'alert'], offline: ['Offline access', 'offline'],
  journals: ['Travel journals', 'photo'], guides: ['Practical guides', 'book'],
} as const satisfies Record<string, readonly [string, IconName]>;
export type ToolId = keyof typeof tools;

export const stageTools = {
  before: ['visa', 'payments', 'apps', 'translation', 'currency', 'guides'],
  now: ['translation', 'phrases', 'stations', 'help', 'emergency', 'guides'],
} as const satisfies Record<string, readonly ToolId[]>;

export const toolGroups = [
  ['Before you go', ['visa', 'apps', 'arrival', 'leave']],
  ['Get around', ['stations', 'transport']],
  ['Language', ['translation', 'phrases']],
  ['Pay and eat', ['currency', 'payments', 'dietary']],
  ['Safety and offline', ['emergency', 'help', 'offline']],
  ['Guides and photos', ['guides', 'journals']],
] as const satisfies readonly [string, readonly ToolId[]][];
