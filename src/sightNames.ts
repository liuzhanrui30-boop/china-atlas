import { places, type CityId, type Place } from './catalog';

export const normalize = (value: string) => value.toLowerCase().normalize('NFD')
  .replace(/[\u0300-\u036f’'\s_.-]/g, '');

const names: Record<string, string[]> = {
  "shanghai-disneyland": ["上海迪士尼乐园","Shanghai Disney","Disneyland Shanghai","上海迪士尼","上海迪士尼度假区","Shanghai Disneyland Park"],
  "universal-beijing": ["北京环球度假区","Universal Beijing","Beijing Universal Studios","Universal Studios Beijing","北京环球影城","环球度假区"],
  "hong-kong-disneyland": ["香港迪士尼乐园","Hong Kong Disney","HK Disneyland","Disneyland Hong Kong","香港迪士尼","港迪","Hongkong Disneyland"],
  "ocean-park": ["香港海洋公园","Ocean Park Hong Kong","海洋公园","港岛海洋公园"],
  "chimelong-safari": ["广州长隆野生动物世界","Guangzhou Chimelong Safari Park","长隆野生动物世界"],
  "chimelong-paradise": ["广州长隆欢乐世界","Guangzhou Chimelong Paradise","长隆欢乐世界"],
  "chimelong-ocean-kingdom": ["珠海长隆海洋王国","Chimelong Zhuhai","Zhuhai Chimelong","Zhuhai","珠海长隆","长隆海洋王国"],
  "tiananmen-square": ["天安门广场","Tiananmen","Tian’anmen Square","天安门","天安门广场预约参观服务平台","Tiananmen Square Beijing"],
  "ming-tombs": ["明十三陵","Ming Dynasty Tombs","Thirteen Ming Tombs","Dingling","Changling","Zhaoling","Sacred Way","十三陵","定陵","长陵","昭陵","神路"],
  "badaling": ["八达岭长城","Great Wall Badaling","八达岭"],
  "jiuzhaigou": ["九寨沟","Jiuzhai Valley","Jiuzhai","九寨沟风景区","九寨","Jiuzhaigou National Park"],
  "huanglong": ["黄龙风景名胜区","Huanglong Valley","黄龙景区","黄龙","Huanglong"],
  "dujiangyan": ["都江堰","都江堰水利工程"],
  "mount-qingcheng": ["青城山前山","Qingcheng Mountain","Qingchengshan","Mount Qingcheng","青城山","青城前山"],
  "mount-emei": ["峨眉山","Emeishan","Emei Shan","Golden Summit","峨眉","金顶","雷洞坪"],
  "zhangye-danxia": ["张掖七彩丹霞旅游景区","Zhangye National Geopark","Rainbow Mountains","Zhangye","七彩丹霞","张掖"],
  "wuzhen": ["乌镇","Wuzhen Water Town","乌镇西栅","乌镇东栅"],
  "zhouzhuang": ["周庄古镇","Zhouzhuang Water Town","周庄"],
  "zhujiajiao": ["朱家角古镇","Zhujiajiao Water Town","朱家角"],
  'panda-base': ['panda', 'pandas', 'panda base', 'giant pandas', '熊猫', '大熊猫基地'],
  'great-wall': ['great wall', 'great wall of china', 'the great wall of china', 'mutianyu', '长城', '慕田峪'],
  palace: ['forbidden city', 'Forbidden City · Palace Museum', '故宫博物院', 'the forbidden city', 'gugong', '故宫', '紫禁城'],
  army: ['terracotta', 'terracotta warriors', 'terra cotta army', 'terracotta soldiers', '兵马俑'],
  'west-lake': ['west lake', 'xihu', '西湖'],
  bund: ['bund', '外滩'],
  wulingyuan: ['avatar mountains', 'avatar', '张家界国家森林公园', '武陵源'],
  'li-river': ['li river', '漓江'],
  'jade-dragon': ['jade dragon', '玉龙雪山'],
  'summer-palace': ['颐和园'],
  'dali-old-town': ['大理古城'],
  'erhai': ['erhai', '洱海'],
  'dl-erhai': ['erhai', 'erhai lake', '洱海'],
  'dl-town': ['dali old town', 'dali ancient town', '大理古城'],
  'dl-xizhou': ['xizhou', '喜洲'],
  'hs-mountain': ['yellow mountain', 'yellow mountains', '黄山风景区'],
  'hs-hongcun': ['hongcun', '宏村'],
  'ly-longmen': ['longmen', 'longmen grottoes', '龙门石窟'],
  'ly-shaolin': ['shaolin', 'shaolin temple', '少林寺'],
  'dt-yungang': ['yungang', 'yungang grottoes', '云冈石窟'],
  'dt-hanging': ['hanging temple', 'hanging monastery', '悬空寺'],
  'ls-potala': ['potala', 'potala palace', '布达拉宫'],
  'ls-jokhang': ['jokhang', '大昭寺'],
  'ls-yamdrok': ['yamdrok', '羊湖', '羊卓雍措'],
  'xn-lake': ['qinghai lake', '青海湖'],
  'xn-kumbum': ['kumbum', '塔尔寺'],
  'km-stone-forest': ['stone forest', '石林'],
  'gy-huangguoshu': ['huangguoshu', '黄果树'],
  'gy-xijiang': ['xijiang', '西江苗寨', '千户苗寨'],
  'wh-crane': ['yellow crane tower', '黄鹤楼'],
  'yj-changbai': ['changbai', 'changbaishan', 'changbai mountain', '长白山'],
  'jd-wuyuan': ['wuyuan', '婺源'],
  'hh-grassland': ['xilamuren', '希拉穆仁'],
  'py-qiao': ['qiao family courtyard', '乔家大院'],
  'mo-senado': ['ruins of st paul', 'ruins of saint paul', 'senado square', '大三巴'],
  'tp-jiufen': ['jiufen', '九份'],
  'tp-palace': ['national palace museum', '台北故宫'],
  'sy-yalong': ['yalong bay', '亚龙湾'],
  'kg-karakul': ['karakul', '卡拉库里湖'],
};
export function sightAliases(id: string) { return names[id] ?? []; }

// Dali Old Town and Erhai were first filed under Lijiang, and saved trips still use
// those records. Match a name to one of the two cities, never to both.
const underLijiang = ['erhai', 'dali-old-town'], underDali = ['dl-erhai', 'dl-town'];
export function placesFor(lijiangOnly: boolean, catalog: Place[] = places) {
  const other = lijiangOnly ? underDali : underLijiang;
  return catalog.filter(place => !other.includes(place.id));
}

export function sightsInText(text: string, catalog: Place[]) {
  const query = normalize(text);
  if (!query) return [];
  return catalog.filter(place => [place.name, ...sightAliases(place.id)].some(name => {
    // A request for the Badaling section does not imply a second Wall day.
    if(place.id==='great-wall'&&/badaling|八达岭/.test(query)&&!/mutianyu|慕田峪/.test(query))return false;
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

/** Other names people type for a city, already normalized. */
export const cityNicknames: Partial<Record<CityId, string[]>> = {
  beijing: ['peking'], guangzhou: ['canton'], hongkong: ['hk', 'hksar'],
  chongqing: ['chungking'], xiamen: ['amoy'], nanjing: ['nanking'], urumqi: ['wulumuqi', 'urumchi'],
  macao: ['macau'], kashgar: ['kashi'], huangshan: ['yellowmountain'], hohhot: ['huhehaote'], lhasa: ['tibet'],
};
