// Cities whose records live in moreCities.json.
export const addedCityIds = [
  'tianjin', 'qingdao', 'chengde', 'datong', 'pingyao', 'hohhot', 'luoyang', 'wuhan', 'huangshan', 'jingdezhen',
  'changsha', 'guiyang', 'kunming', 'dali', 'sanya', 'shenyang', 'yanji', 'yinchuan', 'xining', 'lhasa', 'kashgar',
  'macao', 'taipei',
] as const;
export type AddedCityId = typeof addedCityIds[number];
export const cityIds = [
  'beijing', 'xian', 'shanghai', 'suzhou', 'hangzhou', 'chengdu', 'chongqing', 'guilin',
  'zhangjiajie', 'lijiang', 'guangzhou', 'shenzhen', 'hongkong', 'nanjing', 'xiamen',
  'harbin', 'dunhuang', 'urumqi', ...addedCityIds,
] as const;
export type CityId = typeof cityIds[number];
// These run their own border checks, so a mainland stay ends there.
const separateBorders = new Set(['hongkong', 'macao', 'taipei']);
export const cityCurrency = (city: string) => city === 'hongkong' ? 'HKD' : city === 'macao' ? 'MOP' : city === 'taipei' ? 'TWD' : 'CNY';
export const ownBorder = (city: string) => separateBorders.has(city);
export type Interest = 'History' | 'Food' | 'Nature' | 'Modern city';
export type Dish = {
  name: string; chinese: string; pinyin: string; description: string;
  spice: 'None' | 'Mild' | 'Spicy'; tags?: string[];
};
export type Hotel = {
  tier?: 'Value' | 'Comfort' | 'Premium';
  area: string; detail: string; example: string; url: string;
};
export type City = {
  id: CityId; name: string; chinese: string; subtitle: string; summary: string; stay: string;
  airport: string; transport: string; food: string; source: string; hotels: Hotel[];
  bestSeason?: string; vibe?: string[]; insiderTips?: string[]; dishes?: Dish[];
};
// Optional visits take their own day unless local connections are usable.
// A map point alone says nothing about how to get there.
export type Outing = {
  cityVisit?: boolean;
  pointName?: [string,string]; // When only one part of a site has a verified point.
  stay?: 'aba' | 'emei' | 'zhangye' | 'zhuhai';
  band?: [number,number]; park?: boolean;
  links?: {name:[string,string];url:string}[];
};
export type Place = {
  outing?: Outing;
  id: string; city: CityId; name: string; address: string; zone: string; interest: Interest;
  minutes: number; price: string; free: boolean; closure?: number; reservation?: string; url: string;
  note: string; verified: string;
  ticketCny?: string; hours?: string; bestTime?: string; bookingTip?: string; insiderTip?: string;
};
export type ClassicCityId = 'beijing' | 'xian' | 'shanghai' | 'suzhou' | 'hangzhou';
export type ExtraCityId = Exclude<CityId, ClassicCityId | AddedCityId>;
