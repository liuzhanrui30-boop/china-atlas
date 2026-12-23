export type Pair = readonly [en: string, zh: string];
export type Holiday = {id: string; name: Pair; from: string; to: string; peak: boolean; official: boolean; advice: Pair};
type Kind = {name: Pair; peak: boolean; advice: Pair};

// 2027 dates: State Council General Office notice of 5 November 2026.
export const holidaySource = 'https://www.gov.cn/zhengce/content/202611/content_7085101.htm';
const kinds = {
  newyear: {name: ['New Year’s Day holiday', '元旦假期'], peak: false,
    advice: ['Trains and city sights are busier than usual. Book both a little earlier.', '火车和市区景点比平时拥挤，请稍早预订。']},
  spring: {name: ['Spring Festival', '春节假期'], peak: true,
    advice: ['Trains and flights sell out for about a week before and after. Many small restaurants and shops close, while parks and temple fairs are packed. Book transport the moment it opens and keep these days in one city.',
      '前后约一周的火车票和机票都很紧张，许多小餐馆和商店歇业，公园和庙会人很多。车票一开售就订，这几天尽量留在同一座城市。']},
  qingming: {name: ['Qingming holiday', '清明假期'], peak: false,
    advice: ['Expect crowds at gardens and lakes, and busy roads near cemeteries.', '赏花地和湖区人多，墓园周边道路拥堵。']},
  labour: {name: ['Labour Day holiday', '劳动节假期'], peak: true,
    advice: ['One of the busiest travel weeks of the year. Reserve sights, trains and hotels 15 to 30 days ahead, and start each day early.', '全年最拥挤的出行周之一。景点、火车和酒店请提前 15 至 30 天预订，每天尽早出发。']},
  dragon: {name: ['Dragon Boat holiday', '端午假期'], peak: false,
    advice: ['Look out for dragon boat races. Popular sights fill up, so reserve ahead.', '可以留意龙舟赛。热门景点容易约满，请提前预约。']},
  autumn: {name: ['Mid-Autumn holiday', '中秋假期'], peak: false,
    advice: ['Evenings by lakes and rivers are crowded. Mooncakes are everywhere.', '湖边和江边夜晚人多，到处都有月饼。']},
  national: {name: ['National Day Golden Week', '国庆黄金周'], peak: true,
    advice: ['The most crowded week of the year at famous sights, with higher hotel prices. Reserve everything as early as you can, or choose smaller places.', '全年热门景点最拥挤的一周，酒店价格也更高。请尽早预订，或选择小众目的地。']},
} as const satisfies Record<string, Kind>;
export type HolidayKind = keyof typeof kinds;

const published: Record<number, [HolidayKind, string, string][]> = {
  2027: [['newyear', '01-01', '01-03'], ['spring', '02-05', '02-13'], ['qingming', '04-03', '04-05'], ['labour', '05-01', '05-05'],
    ['dragon', '06-09', '06-09'], ['autumn', '09-15', '09-15'], ['national', '10-01', '10-07']],
};
// Later years are announced each November. Until then use the fixed dates and the
// lunar new year, and say that they are expected.
const lunarNewYear: Record<number, string> = {2028: '2028-01-26', 2029: '2029-02-13', 2030: '2030-02-03'};
const shift = (date: string, days: number) => new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);

export function holidaysIn(year: number): Holiday[] {
  const known = published[year];
  const rows: [HolidayKind, string, string][] = known ? known.map(([id, a, b]) => [id, year + '-' + a, year + '-' + b])
    : [['newyear', year + '-01-01', year + '-01-01'],
      ...lunarNewYear[year] ? [['spring', shift(lunarNewYear[year], -1), shift(lunarNewYear[year], 6)] as [HolidayKind, string, string]] : [],
      ['labour', year + '-05-01', year + '-05-05'], ['national', year + '-10-01', year + '-10-07']];
  return rows.map(([id, from, to]) => ({id: id + '-' + year, from, to, official: !!known, ...kinds[id]}));
}

// The rush reaches beyond the days off, most of all at Spring Festival.
const margin = (holiday: Holiday) => holiday.id.startsWith('spring') ? 7 : holiday.peak ? 1 : 0;
export function holidaysDuring(start: string, end: string) {
  if (!/^\d{4}-\d\d-\d\d$/.test(start) || end < start) return [];
  const years = [];
  for (let year = Number(start.slice(0, 4)); year <= Number(shift(end, 7).slice(0, 4)); year++) years.push(year);
  return years.flatMap(holidaysIn).filter(h => shift(h.from, -margin(h)) <= end && shift(h.to, margin(h)) >= start)
    .map(h => ({...h, overlaps: h.from <= end && h.to >= start}));
}
export const holidayOn = (date: string) => holidaysDuring(date, date).find(h => h.overlaps);

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function holidayDates({from, to, official}: Pick<Holiday, 'from' | 'to' | 'official'>, zh: boolean) {
  const [, m1, d1] = from.split('-').map(Number), [, m2, d2] = to.split('-').map(Number);
  const text = zh ? `${m1} 月 ${d1} 日` + (to === from ? '' : ` 至 ${m1 === m2 ? '' : m2 + ' 月 '}${d2} 日`)
    : `${d1} ${m1 === m2 ? '' : months[m1! - 1] + ' '}`.replace(/ $/, '') + (to === from ? '' : ` to ${d2}`) + ' ' + months[m2! - 1];
  return official ? text : text + (zh ? '（预计）' : ' (expected)');
}

/** Short warnings for a set of trip dates, most disruptive first. */
export function holidayWarnings(start: string, end: string, zh: boolean) {
  return holidaysDuring(start, end).sort((a, b) => Number(b.peak) - Number(a.peak)).map(h => ({
    id: h.id, peak: h.peak, from: h.from, overlaps: h.overlaps,
    title: h.name[zh ? 1 : 0] + ' · ' + holidayDates(h, zh),
    detail: (h.overlaps ? '' : zh ? '您的日期紧邻假期。' : 'Your dates fall right next to it. ') + h.advice[zh ? 1 : 0],
  }));
}
