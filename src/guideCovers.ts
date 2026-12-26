import {publicPlaces} from './publicPlaces';
// Lead with a wide view of the landmark before the gallery's detail shots.
export const originalFirst = new Set(['temple-heaven', 'wall', 'wulingyuan', 'nanjing-road', 'army', 'chen-clan']);

// These subjects represent a theme, independent of city gallery order.
export const themePhotos = {
  'First visit': 'beijing-52',
  Food: 'chengdu-91',
  Nature: 'guilin-47',
  History: 'xian-53',
  Beaches: 'sanya-01',
  Winter: 'harbin-08',
  'Food & City': 'chongqing-09',
  Culture: 'suzhou-09',
  Trips: 'guilin-16',
} as const;
export type PhotoTheme = keyof typeof themePhotos;

// Keep the full gallery and its credits out of the initial bundle.
export const photographedOutings = new Set(['jiuzhaigou', 'huanglong', 'badaling', 'tiananmen-square']);

// Catalogue IDs with only a bundled photo or an illustration. They can be
// resolved locally even if the preview index is slow or unavailable. The
// gallery test checks the complete partition against the reviewed records.
export const localOnly = new Set([
  ...[...publicPlaces].filter(id => !photographedOutings.has(id)),
  'jingshan', 'great-wall', 'qianmen', 'old-summer-palace', 'drum-tower', '798', 'olympic',
  'muslim-quarter', 'drum', 'shaanxi-museum', 'tang-city', 'qujiang-park', 'huaqing', 'small-pagoda',
  'sh-museum', 'xintiandi', 'fuxing', 'west-bund', 'tower', 'postal',
  'pingjiang', 'lion-grove', 'lingering',
  'bai', 'gongchen',
  'chengdu-teahouse', 'wuhou', 'chengdu-museum',
  'hongyadong', 'yangtze-cableway', 'three-gorges-museum', 'longmenhao',
  'elephant-hill', 'xingping', 'west-street',
  'golden-whip', 'baofeng', 'yellow-dragon-cave',
  'baisha', 'dali-old-town', 'erhai',
  'yuexiu', 'guangdong-museum',
  'oct-loft', 'dafen', 'shenzhen-museum',
  'central-market', 'm-plus',
  'sun-yat-sen', 'nanjing-museum', 'fuzimiao', 'zhonghua-gate',
  'zhongshan-road-xm', 'hulishan', 'huandao',
  'heilongjiang-museum', 'harbin-opera',
  'mogao', 'dunhuang-museum', 'shazhou-market', 'yumen-pass', 'yangguan',
  'xinjiang-museum', 'shuimogou', 'xinjiang-ich',
  'tj-porcelain', 'tj-museum', 'tj-italian',
  'qd-beer', 'qd-museum',
  'cd-jinshanling', 'cd-museum', 'cd-luohe',
  'dt-yingxian', 'dt-museum',
  'py-county', 'py-street',
  'hh-saishang', 'hh-museum', 'hh-zhaojun', 'hh-horqin',
  'ly-museum', 'ly-yingtian',
  'wh-hubu', 'wh-ferry', 'wh-museum',
  'hs-huizhou', 'hs-museum',
  'jd-taoxichuan', 'jd-workshop', 'jd-taoyangli', 'jd-museum', 'jd-wuyuan',
  'cs-museum', 'cs-pozi', 'cs-taiping', 'cs-xiejiaping',
  'gy-qingyun', 'gy-museum',
  'km-flower', 'km-museum',
  'dl-erhai', 'dl-xizhou', 'dl-town', 'dl-cangshan',
  'sy-nanshan', 'sy-bay', 'sy-market',
  'sys-zhongjie', 'sys-museum', 'sys-industry',
  'yj-market', 'yj-folk', 'yj-university', 'yj-river',
  'yc-wine', 'yc-zhenbeibu', 'yc-museum', 'yc-market',
  'xn-museum', 'xn-tibetan', 'xn-mojia',
  'ls-barkhor', 'ls-sera', 'ls-museum',
  'kg-livestock', 'kg-karakul', 'kg-tomb',
  'mo-fortress', 'mo-ama', 'mo-taipa', 'mo-coloane', 'mo-cotai',
  'tp-shilin', 'tp-longshan', 'tp-jiufen',
]);
