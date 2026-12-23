import names from './countries.json';
import {ownBorder,type CityId} from './catalogTypes';

// Rules for ordinary passports entering mainland China as a visitor. Each list
// follows the notice named beside it. Border control always decides on arrival.
export type Pair = readonly [en: string, zh: string];
export type CountryCode = keyof typeof names;
export const entryVerified = '2026-12-23';
const list = (codes: string) => new Set(codes.split(' '));

// Foreign Ministry notice of 1 December 2026: 49 countries, through 31 December 2028.
export const unilateral = list('FR DE ES IT NL CH IE HU AT BE LU AU NZ PL PT GR CY SI SK NO FI DK IS MC LI AD KR BG RO HR ME MK MT EE LV JP BR AR CL PE UY SA OM KW BH RU SE CA GB');
export const unilateralUntil = '2028-12-31';
// Brunei has the same 30-day exemption without an end date.
const openEnded = list('BN');
// Consular department table of mutual exemption agreements, updated 29 May 2026.
export const mutual = list('AL AG AM AZ BS BB BY BA DM EC FJ GE GD KZ MY MV MU QA WS SM RS SC SG SB SR TH TO AE UZ');
// Immigration Administration notice no. 4 of 2026: 57 countries.
export const transit = list('AT BE CZ DK EE FI FR DE GR HU IS IT LV LT LU MT NL PL PT SK SI ES SE CH MC RU GB IE CY BG RO UA RS HR BA ME MK AL BY NO US CA BR MX AR CL AU NZ KR JP SG BN AE ID QA KG VN');
// Immigration Administration notice no. 9 of 2026: 81 countries, Hainan only.
export const hainan = list('AT BE CZ DK EE FI FR DE GR HU IS IT LV LT LU MT NL PL PT SK SI ES SE CH MC RU GB IE CY BG RO UA RS HR BA ME MK AL BY NO MD KR JP SG MY TH KZ PH ID BN AE QA VN KG LA TL NP JO US CA MX BR AR CL TT NI BO GY JM AU NZ PG CK FM VU NU NR KI TN TZ ZM');

export const entrySources = {
  exemption: 'https://www.mfa.gov.cn/wjbzwfwpt/kzx/tzgg/202612/t20261201_12070696.html',
  mutual: 'https://cs.mfa.gov.cn/zggmcgx/cgqzapecswlxk/ylb/202607/t20260716_11984014.html',
  transit: 'https://en.nia.gov.cn/n147418/n147463/c183412/content.html',
  hainan: 'https://www.nia.gov.cn/n741440/n741542/c1832135/content.html',
  visa: 'https://www.visaforchina.cn/',
  card: 'https://s.nia.gov.cn/ArrivalCardFillingPC/',
} as const;

export const countries = (Object.entries(names) as [CountryCode, [string, string]][]).map(([code, [en, zh]]) => ({code, en, zh}));
export const isCountry = (code: unknown): code is CountryCode => typeof code === 'string' && Object.hasOwn(names, code);
// The spellings people type first.
const alias: Partial<Record<CountryCode, string>> = {
  US: 'usa america american states', GB: 'uk britain british england scotland wales', KR: 'korea korean', AE: 'uae emirates dubai', CZ: 'czechia',
  NL: 'holland dutch', RU: 'russian federation', TR: 'turkey', VN: 'viet nam', DE: 'german', FR: 'french', JP: 'japanese', CH: 'swiss', PH: 'filipino', MM: 'burma',
};
const plain = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
export function findCountries(query: string, limit = 8) {
  const key = plain(query);
  if (!key) return [];
  const rank = (c: typeof countries[number]) => {
    const words = [plain(c.en), c.zh, ...(alias[c.code] ?? '').split(' ').filter(Boolean)];
    return c.code.toLowerCase() === key || words.includes(key) ? 0 : words.some(w => w.startsWith(key)) ? 1
      : words.some(w => w.split(/[\s(]/).some(part => part.startsWith(key)) || /[\u3400-\u9fff]/.test(key) && w.includes(key)) ? 2 : 3;
  };
  return countries.map(c => ({c, order: rank(c)})).filter(item => item.order < 3)
    .sort((a, b) => a.order - b.order || a.c.en.localeCompare(b.c.en)).slice(0, limit).map(item => item.c);
}

// “I'm German” or “with an Indian passport”. Countries whose adjective is simply
// the name plus a common ending are matched by rule.
const adjectives: Partial<Record<CountryCode, string>> = {
  AF: 'afghan', AR: 'argentine argentinian', AT: 'austrian', BE: 'belgian', BR: 'brazilian', CA: 'canadian', CL: 'chilean', CO: 'colombian', HR: 'croatian', CZ: 'czech',
  DK: 'danish', EG: 'egyptian', FI: 'finnish', GR: 'greek', HU: 'hungarian', IS: 'icelandic', IN: 'indian', ID: 'indonesian', IR: 'iranian', IQ: 'iraqi', IE: 'irish',
  IL: 'israeli', IT: 'italian', JO: 'jordanian', KZ: 'kazakh', KE: 'kenyan', LT: 'lithuanian', LV: 'latvian', MY: 'malaysian', MX: 'mexican', MN: 'mongolian', MA: 'moroccan',
  NP: 'nepali nepalese', NZ: 'kiwi', NG: 'nigerian', NO: 'norwegian', PK: 'pakistani', PE: 'peruvian', PL: 'polish', PT: 'portuguese', RO: 'romanian', SA: 'saudi',
  RS: 'serbian', SG: 'singaporean', SK: 'slovak', SI: 'slovenian', ZA: 'south african', ES: 'spanish', LK: 'sri lankan', SE: 'swedish', TH: 'thai', TR: 'turkish', UA: 'ukrainian',
  UY: 'uruguayan', UZ: 'uzbek', VN: 'vietnamese', BD: 'bangladeshi', AU: 'australian aussie', RU: 'russian', NL: 'dutch', US: 'american', GB: 'british', FR: 'french', BG: 'bulgarian', EE: 'estonian',
};
const mentions = countries.map(c => {
  // Skip aliases that are ordinary words in a travel question.
  const terms = [c.en.replace(/\s*\(.*$/, ''), ...(alias[c.code] ?? '').split(' ').filter(w => w.length > 2 && w !== 'states'), adjectives[c.code] === 'south african' || adjectives[c.code] === 'sri lankan'
    ? adjectives[c.code]! : '', ...(adjectives[c.code]?.includes('south') || adjectives[c.code]?.includes('sri') ? [] : (adjectives[c.code] ?? '').split(' '))].filter(Boolean);
  return {country: c, test: new RegExp('\\b(?:' + terms.map(term => plain(term).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|') + ')s?\\b')};
});
export function countryInText(text: string) {
  if (/\bU\.?S\.?(?:A\.?)?(?=\W|$)/.test(text)) return countries.find(c => c.code === 'US');
  if (/\bU\.?K\.?(?=\W|$)/.test(text)) return countries.find(c => c.code === 'GB');
  const q = plain(text);
  const hits = mentions.filter(({country, test}) => test.test(q) || text.includes(country.zh));
  // “South Korea” also contains “Korea”; “Guinea” sits inside “Papua New Guinea”.
  return hits.sort((a, b) => b.country.en.length - a.country.en.length)[0]?.country;
}

// Where a 240-hour transit visitor may stay. Cities with their own border are 'separate'.
export type TransitArea = 'yes' | 'no' | 'separate';
const outsideTransit = new Set(['dunhuang', 'urumqi', 'pingyao', 'lhasa', 'kashgar', 'hohhot', 'yinchuan', 'xining', 'yanji']);
export { ownBorder };
export const transitArea = (city: string): TransitArea => ownBorder(city) ? 'separate' : outsideTransit.has(city) ? 'no' : 'yes';
export const regionTransit: Record<string, Pair | 'yes' | 'no' | 'separate'> = {
  ...Object.fromEntries('ah bj cq fj gd gz hi he ha hb hn js ln sn sd sh tj zj'.split(' ').map(id => [id, 'yes' as const])),
  ...Object.fromEntries('gs xz xj qh nx nm jl'.split(' ').map(id => [id, 'no' as const])),
  ...Object.fromEntries('hk mo tw'.split(' ').map(id => [id, 'separate' as const])),
  gx: ['Guangxi is covered except Baise and Chongzuo, so Detian Falls is outside.', '广西除百色、崇左外均可停留，德天瀑布不在范围内。'],
  hl: ['Only Harbin is covered in Heilongjiang.', '黑龙江仅哈尔滨在范围内。'],
  jx: ['Only Nanchang and Jingdezhen are covered in Jiangxi. Wuyuan is outside.', '江西仅南昌、景德镇在范围内，婺源不在。'],
  sx: ['Only Taiyuan and Datong are covered in Shanxi. Pingyao is outside.', '山西仅太原、大同在范围内，平遥不在。'],
  sc: ['Chengdu, Leshan and nine other cities are covered in Sichuan. Jiuzhaigou is outside.', '四川的成都、乐山等 11 市在范围内，九寨沟不在。'],
  yn: ['Kunming, Dali, Lijiang, Xishuangbanna and five other prefectures are covered in Yunnan. Shangri-La is outside.', '云南的昆明、大理、丽江、西双版纳等 9 个州市在范围内，香格里拉不在。'],
};

// Consecutive days inside the mainland. Hong Kong, Macao and Taiwan each end a stay.
export function mainlandStays(days: readonly {date: string; city: CityId | string}[]) {
  const stays: {start: string; end: string; days: number; cities: string[]}[] = [];
  let open = false;
  for (const day of days) {
    if (ownBorder(day.city)) { open = false; continue; }
    if (!open) stays.push({start: day.date, end: day.date, days: 0, cities: []});
    open = true;
    const stay = stays.at(-1)!;
    stay.end = day.date; stay.days++;
    if (!stay.cities.includes(day.city)) stay.cities.push(day.city);
  }
  return stays;
}

export type EntryKind = 'exempt' | 'mutual' | 'transit' | 'hainan' | 'visa' | 'permit';
export type EntryRoute = {kind: EntryKind; title: Pair; ok: boolean; detail: Pair; problems: Pair[]; url: string};
export type EntryInput = {country: CountryCode; days: number; onward: boolean; start?: string; cities?: readonly string[]; entries?: number};

const routeTitles: Record<EntryKind, Pair> = {
  exempt: ['Visa-free for up to 30 days', '免签停留最多 30 天'],
  mutual: ['Visa-free under a mutual agreement', '互免签证协定免签'],
  transit: ['240-hour visa-free transit', '240 小时过境免签'],
  hainan: ['Hainan visa-free for up to 30 days', '海南免签停留最多 30 天'],
  visa: ['Apply for a visa before you travel', '出发前需要办理签证'],
  permit: ['Use your travel permit', '使用通行证入境'],
};

export function entryRoutes({country, days, onward, start, cities = [], entries = 1}: EntryInput): EntryRoute[] {
  const routes: EntryRoute[] = [];
  const add = (kind: EntryKind, detail: Pair, problems: Pair[], url: string) =>
    routes.push({kind, title: routeTitles[kind], detail, problems, ok: !problems.length, url});
  const tooLong = (limit: number): Pair[] => days > limit ? [[`Your ${days} days in the mainland are over the ${limit}-day limit.`, `您在内地停留 ${days} 天，超过 ${limit} 天上限。`]] : [];
  const mainland = cities.filter(city => !ownBorder(city));

  if (unilateral.has(country) || openEnded.has(country)) {
    const expired = unilateral.has(country) && !!start && start > unilateralUntil;
    add('exempt', openEnded.has(country)
      ? ['For tourism, business, family visits, exchanges and transit with an ordinary passport.', '持普通护照可用于旅游、商务、探亲、交流和过境。']
      : ['For tourism, business, family visits, exchanges and transit with an ordinary passport, through 31 December 2028. No onward ticket to a third country is required.',
        '持普通护照可用于旅游、商务、探亲、交流和过境，有效至 2028 年 12 月 31 日，不要求前往第三国。'],
    [...tooLong(30), ...expired ? [['This policy currently ends on 31 December 2028, before your trip.', '该政策目前到 2028 年 12 月 31 日为止，早于您的行程。'] as Pair] : []], entrySources.exemption);
  }
  if (mutual.has(country)) add('mutual', ['Most agreements allow up to 30 days per entry, and some also cap the total days in a period. Check the row for your country.',
    '多数协定允许每次停留不超过 30 天，部分还限制一段时间内的累计天数，请核对您所在国家的条款。'], tooLong(30), entrySources.mutual);
  if (transit.has(country)) {
    const outside = mainland.filter(city => transitArea(city) === 'no');
    add('transit', ['You need a passport valid for at least 3 months and a confirmed ticket to a different country or region from the one you arrived from. Hong Kong, Macao and Taiwan count. Enter and leave through a listed port. The 240 hours start at midnight after you arrive.',
      '护照有效期至少 3 个月，并持有前往另一国家或地区的确定座位联程票，目的地不能与出发地相同，港澳台可以算作第三地。须从指定口岸出入境，240 小时从入境次日零点起算。'],
    [...tooLong(10),
      ...onward ? [] : [['This option needs an onward ticket to a third country or region. Flying home to where you came from does not qualify.', '必须前往第三国或地区，原路返回出发地不符合条件。'] as Pair],
      ...outside.length ? [['Part of your route is outside the permitted area: ' + outside.map(id => id[0]!.toUpperCase() + id.slice(1)).join(', ') + '.', '行程中有城市不在允许停留的区域内。'] as Pair] : []],
    entrySources.transit);
  }
  const hainanOnly = mainland.length > 0 && mainland.every(city => city === 'sanya');
  if (hainan.has(country) && (hainanOnly || !routes.some(route => route.ok))) add('hainan',
    ['For a trip that stays within Hainan Province. Going on to another mainland city needs a different entry option.', '仅限在海南省内停留，前往内地其他城市需另行符合入境条件。'],
    [...tooLong(30), ...mainland.length && !hainanOnly ? [['Your route includes cities outside Hainan.', '行程包含海南以外的城市。'] as Pair] : []], entrySources.hainan);
  if (!routes.some(route => route.ok)) add('visa',
    [`Apply for a tourist (L) visa through the Chinese visa centre or embassy for where you live. Aim for at least a month before departure, with a passport valid for 6 months or more${entries > 1 ? `, and ask for ${entries === 2 ? 'a double' : 'a multiple'}-entry visa because your route enters the mainland ${entries} times` : ''}.`,
      `请通过居住地的中国签证中心或使领馆申请旅游（L）签证，建议至少提前一个月办理，护照有效期不少于 6 个月${entries > 1 ? `。行程会进入内地 ${entries} 次，请申请${entries === 2 ? '两次' : '多次'}入境签证` : ''}。`], [], entrySources.visa);
  return routes.sort((a, b) => Number(b.ok) - Number(a.ok));
}
export const bestRoute = (input: EntryInput) => entryRoutes(input)[0]!;

export function entryNotes({cities = [], entries = 1}: Pick<EntryInput, 'cities' | 'entries'>): Pair[] {
  const notes: Pair[] = [];
  const has = (id: string) => cities.includes(id);
  if (entries > 1) notes.push([`Your route enters the mainland ${entries} times. Each entry must meet the rules again.`, `行程会进入内地 ${entries} 次，每次入境都要重新符合条件。`]);
  if (has('hongkong')) notes.push(['Hong Kong checks visitors separately. Mainland visa-free rules do not apply there.', '香港单独办理入境，内地的免签政策不适用。']);
  if (has('macao')) notes.push(['Macao checks visitors separately. Many nationalities enter without a visa, with a passport valid 90 days beyond the stay.', '澳门单独办理入境，许多国家的旅客免签，护照有效期须比停留期多 90 天。']);
  if (has('taipei')) notes.push(['Taiwan checks visitors separately. A mainland visa or visa exemption is not valid there.', '台湾单独办理入境，大陆签证或免签不适用。']);
  if (has('lhasa')) notes.push(['Tibet: every foreign visitor also needs a Tibet Travel Permit and a booked tour with a licensed agency. Start at least 20 to 30 days ahead.', '西藏：外国旅客还必须办理进藏函，并由有资质的旅行社安排行程，至少提前 20 至 30 天开始办理。']);
  return notes;
}

// Things every visitor does, whichever way they enter.
export const arrivalSteps: readonly {title: Pair; body: Pair; url?: string}[] = [
  {title: ['Fill in the arrival card online', '网上填写入境卡'], url: entrySources.card,
    body: ['It is free on the immigration website, the NIA 12367 app, or its Alipay and WeChat mini program. Visa-free visitors fill it in too. Sites that charge a fee are not official. Paper cards remain available at the border.',
      '可在移民局官网、移民局 12367 应用或支付宝、微信小程序免费填写，免签旅客也要填。收费网站都不是官方渠道，口岸仍提供纸质卡。']},
  {title: ['Carry these at the border', '入境时随身带好'],
    body: ['Passport, return or onward ticket, first hotel booking with its Chinese address, and a simple itinerary. Keep copies you can open offline.', '护照、返程或联程票、第一家酒店的订单和中文地址，以及简单行程，并保存可离线打开的副本。']},
  {title: ['Know what to declare', '了解申报规定'],
    body: ['Declare cash of ¥20,000 or more, or foreign cash worth US$5,000 or more. Duty-free limits are 1.5 litres of spirits and 400 cigarettes. Fresh fruit, meat and dairy are not allowed in.',
      '携带 2 万元及以上人民币现金，或等值 5,000 美元及以上外币须申报。免税限量为烈酒 1.5 升、香烟 400 支。新鲜水果、肉类和奶制品不能带入。']},
  {title: ['Bring medicines safely', '安全携带药品'],
    body: ['Bring only what you need, in the original packaging, with the prescription or a doctor’s letter. Strong painkillers, sedatives and ADHD medicines may be controlled: declare them and ask the Chinese embassy first.',
      '只带自用量，保留原包装，并带处方或医生证明。强效止痛药、镇静药和多动症药物可能受管制，应提前咨询使领馆并申报。']},
];
