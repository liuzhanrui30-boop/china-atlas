import type { Place } from './catalog';

export const normalize = (value: string) => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f’'\s_.-]/g, '');

const names: Record<string, string[]> = {
  'panda-base': ['panda', 'pandas', 'panda base', 'giant pandas', '熊猫', '大熊猫基地'],
  'great-wall': ['great wall', 'great wall of china', 'the great wall of china', 'mutianyu', '长城', '慕田峪'],
  palace: ['forbidden city', 'the forbidden city', 'gugong', '故宫', '紫禁城'],
  army: ['terracotta', 'terracotta warriors', 'terra cotta army', 'terracotta soldiers', '兵马俑'],
  'west-lake': ['west lake', 'xihu', '西湖'],
  bund: ['bund', '外滩'],
  wulingyuan: ['avatar mountains', 'avatar', '张家界国家森林公园', '武陵源'],
  'li-river': ['li river', '漓江'],
  'jade-dragon': ['jade dragon', '玉龙雪山'],
  'summer-palace': ['颐和园'],
  'dali-old-town': ['大理古城'],
  'erhai': ['洱海'],
};
export function sightAliases(id: string) { return names[id] ?? []; }

export function sightsInText(text: string, catalog: Place[]) {
  const query = normalize(text);
  if (!query) return [];
  return catalog.filter(place => [place.name, ...sightAliases(place.id)].some(name => {
    // Short names such as "bund" should not match inside another word.
    if (/^[a-z]+$/i.test(name)) return new RegExp('\\b' + name + '\\b', 'i').test(text);
    return query.includes(normalize(name));
  })).map(place => place.id);
}

export function splitRequests(text: string) {
  const negative: string[] = [];
  const normalized=text.replace(/\b(?:do not|don['’]?t)\s+(?:miss|skip|exclude|leave out)\b|不要错过|别错过|不可错过/giu,' include ')
    .replace(/\b(?:do not|don['’]?t)\s+(?:add|include|visit|go to)\b|不要安排|不想看|不包括/giu,' skip ');
  const positive = normalized.replace(/(?:\b(?:skip|avoid|no|without|exclude|excluding|leave out|don['’]?t want(?: to (?:see|visit))?)\b|不去|不要|避开|跳过|不想去)[^,;，。；.!！\n]*?(?=[,;，。；.!！\n]|\b(?:but|instead|then|include)\b|但是|改去|想去|$)/giu,
    value => { negative.push(value); return ' '; });
  return { positive, negative };
}
