import more from './moreCities.json';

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
export type Place = {
  id: string; city: CityId; name: string; address: string; zone: string; interest: Interest;
  minutes: number; price: string; free: boolean; closure?: number; reservation?: string; url: string;
  note: string; verified: string;
  ticketCny?: string; hours?: string; bestTime?: string; bookingTip?: string; insiderTip?: string;
};
export type ClassicCityId = 'beijing' | 'xian' | 'shanghai' | 'suzhou' | 'hangzhou';
export type ExtraCityId = Exclude<CityId, ClassicCityId | AddedCityId>;

const tripHotelDestinations: Record<CityId, string> = {
  beijing: 'beijing-hotels-list-1', xian: 'xi-an-hotels-list-10', shanghai: 'shanghai-hotels-list-2', suzhou: 'suzhou-hotels-list-14', hangzhou: 'hangzhou-hotels-list-17',
  chengdu: 'chengdu-hotels-list-28', chongqing: 'chongqing-hotels-list-4', guilin: 'guilin-hotels-list-33', zhangjiajie: 'zhangjiajie-hotels-list-27', lijiang: 'lijiang-hotels-list-37',
  guangzhou: 'guangzhou-hotels-list-32', shenzhen: 'shenzhen-hotels-list-30', hongkong: 'hong-kong-hotels-list-58', nanjing: 'nanjing-hotels-list-12', xiamen: 'xiamen-hotels-list-25',
  harbin: 'harbin-hotels-list-5', dunhuang: 'dunhuang-hotels-list-11', urumqi: 'urumqi-hotels-list-39',
  ...more.trip,
};

export function tripCityId(city:CityId){
  return tripHotelDestinations[city].split('-').pop()!;
}

export function bookingSearch(destination: string) {
  return 'https://www.booking.com/searchresults.html?ss=' + encodeURIComponent(destination);
}

export function hotelSearch(city: CityId, name: string) {
  return {
    trip: 'https://www.trip.com/hotels/' + tripHotelDestinations[city] + '/',
    booking: bookingSearch(name),
  };
}
