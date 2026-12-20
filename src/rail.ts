import type { CityId } from './catalog';
import { cityPoint } from './mapCities';

export type Rail = { from: CityId; to: CityId; leaving: string; arriving: string; estimate: string; long: boolean; compareFlights?: boolean };
const stations: Record<CityId, string> = {
  beijing: 'Beijing West · 北京西站', xian: 'Xi’an North · 西安北站', shanghai: 'Shanghai Hongqiao · 上海虹桥站',
  suzhou: 'Suzhou · 苏州站', hangzhou: 'Hangzhou East · 杭州东站', chengdu: 'Chengdu East · 成都东站',
  chongqing: 'Chongqing West · 重庆西站', guilin: 'Guilin West · 桂林西站', zhangjiajie: 'Zhangjiajie West · 张家界西站',
  lijiang: 'Lijiang · 丽江站', guangzhou: 'Guangzhou South · 广州南站', shenzhen: 'Shenzhen North · 深圳北站',
  hongkong: 'Hong Kong West Kowloon · 香港西九龙站', nanjing: 'Nanjing South · 南京南站', xiamen: 'Xiamen North · 厦门北站',
  harbin: 'Harbin West · 哈尔滨西站', dunhuang: 'Dunhuang · 敦煌站', urumqi: 'Ürümqi · 乌鲁木齐站',
};
const beijingSouth = 'Beijing South · 北京南站';
const guilinNorth = 'Guilin North · 桂林北站';
const suzhouNorth = 'Suzhou North · 苏州北站';
const futian = 'Futian · 福田站';
type Corridor = [CityId, CityId, string, number, [string?, string?]?];
const corridors: Corridor[] = [
  ['beijing', 'xian', 'about 4–6 hours', 6],
  ['beijing', 'shanghai', 'about 4–6 hours', 6, [beijingSouth]],
  ['beijing', 'nanjing', 'about 3½–5 hours', 5, [beijingSouth]],
  ['beijing', 'hangzhou', 'about 4½–6 hours', 6, [beijingSouth]],
  ['beijing', 'suzhou', 'about 4–5½ hours', 5.5, [beijingSouth, suzhouNorth]],
  ['beijing', 'harbin', 'about 4½–6 hours', 6, ['Beijing Chaoyang · 北京朝阳站']],
  ['xian', 'shanghai', 'about 6–8 hours', 8],
  ['xian', 'chengdu', 'about 3–4½ hours', 4.5],
  ['xian', 'chongqing', 'about 4½–6 hours', 6],
  ['xian', 'nanjing', 'about 5–6½ hours', 6.5],
  ['xian', 'dunhuang', 'allow 10–13 hours with connections', 13],
  ['shanghai', 'suzhou', 'about 25–60 minutes', 1],
  ['shanghai', 'hangzhou', 'about 45–90 minutes', 1.5],
  ['shanghai', 'nanjing', 'about 1–2 hours', 2],
  ['shanghai', 'xiamen', 'about 5–7 hours', 7],
  ['shanghai', 'guilin', 'about 8½–10 hours', 10, [undefined, guilinNorth]],
  ['suzhou', 'hangzhou', 'about 1½–2½ hours', 2.5],
  ['suzhou', 'nanjing', 'about 45–100 minutes', 1.7, [suzhouNorth]],
  ['hangzhou', 'nanjing', 'about 1–2 hours', 2],
  ['hangzhou', 'xiamen', 'about 4–6 hours', 6],
  ['nanjing', 'xiamen', 'about 6–8 hours', 8],
  ['chengdu', 'chongqing', 'about 1–2 hours', 2, [undefined, 'Chongqing North · 重庆北站']],
  ['chengdu', 'guilin', 'about 5½–7 hours', 7],
  ['chengdu', 'zhangjiajie', 'about 4–6 hours, check connections', 6],
  ['chongqing', 'guilin', 'about 4–5½ hours', 5.5],
  ['chongqing', 'zhangjiajie', 'about 3–5 hours, check connections', 5, ['Chongqing East · 重庆东站']],
  ['guilin', 'zhangjiajie', 'about 7–9 hours, check connections', 9, [guilinNorth]],
  ['guilin', 'guangzhou', 'about 2–3½ hours', 3.5],
  ['guilin', 'shenzhen', 'about 3–4 hours', 4],
  ['guilin', 'hongkong', 'about 3–4½ hours', 4.5],
  ['zhangjiajie', 'guangzhou', 'about 5½–7 hours', 7],
  ['zhangjiajie', 'shenzhen', 'about 6–7½ hours', 7.5],
  ['zhangjiajie', 'hongkong', 'about 6½–8 hours', 8],
  ['guangzhou', 'shenzhen', 'about 30–60 minutes', 1],
  ['guangzhou', 'hongkong', 'about 45–90 minutes', 1.5],
  ['shenzhen', 'hongkong', 'about 15–30 minutes', .5, [futian]],
  ['guangzhou', 'xiamen', 'about 3½–5½ hours', 5.5],
  ['shenzhen', 'xiamen', 'about 2½–4 hours', 4],
  ['hongkong', 'xiamen', 'about 3½–5 hours', 5],
  ['dunhuang', 'urumqi', 'allow 8–11 hours with connections', 11],
];
const routes = new Map(corridors.map(route => [route[0] + ':' + route[1], route]));
const distant = new Set<CityId>(['urumqi', 'dunhuang', 'harbin', 'lijiang']);

export function train(from: CityId, to: CityId): Rail {
  const onward = routes.get(from + ':' + to);
  const corridor = onward ?? routes.get(to + ':' + from);
  const [x1, y1] = cityPoint(from);
  const [x2, y2] = cityPoint(to);
  // A map-distance check only selects a planning hint for unlisted connections.
  const far = Math.hypot(x1 - x2, y1 - y2) > 115 || distant.has(from) || distant.has(to);
  const compareFlights = corridor ? corridor[3] >= 9 && !(from === 'guilin' && to === 'zhangjiajie' || from === 'zhangjiajie' && to === 'guilin') : far;
  const overrides = corridor?.[4];
  const beijingStation = (city: CityId, other: CityId) =>
    city === 'beijing' && ['nanjing', 'suzhou', 'shanghai', 'hangzhou', 'xiamen'].includes(other) ? beijingSouth : stations[city];
  return {
    from, to,
    leaving: overrides?.[onward ? 0 : 1] ?? beijingStation(from, to),
    arriving: overrides?.[onward ? 1 : 0] ?? beijingStation(to, from),
    estimate: corridor?.[2] ?? (far ? 'allow a full travel day and check connections' : 'allow roughly 3–8 hours, including possible changes'),
    long: corridor ? corridor[3] >= 6 : true,
    ...(compareFlights ? { compareFlights } : {}),
  };
}

// Rank alternatives without presenting these weights as journey times.
export function connectionWeight(from: CityId, to: CityId) {
  const corridor = routes.get(from + ':' + to) ?? routes.get(to + ':' + from);
  if (corridor) return corridor[3];
  const [x,y] = cityPoint(from);
  const [u,v] = cityPoint(to);
  return 9 + Math.min(10, Math.hypot(x-u,y-v)/25);
}

export function corridorHours(from: CityId, to: CityId) {
  return (routes.get(from + ':' + to) ?? routes.get(to + ':' + from))?.[3];
}

export function isShortRail(from: CityId, to: CityId) {
  const corridor = routes.get(from + ':' + to) ?? routes.get(to + ':' + from);
  return !!corridor && corridor[3] <= 2;
}
