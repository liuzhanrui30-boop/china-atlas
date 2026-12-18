import { regionalPhotos } from './fieldPhotos';
import { places } from './catalog';
import { related } from './visit';
import { sightAttribution, sightPhoto } from './sightPhotos';

export type RegionMedia = {source:number;url:string;artist:string;license:string;terms:string};
export const images:Record<string,RegionMedia>={
  ...regionalPhotos,
  ah0: {source:require('../assets/regions/ah0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Huangshan_pic_4.jpg","artist":"Chi King","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  bj0: {source:require('../assets/regions/bj0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:The_Forbidden_City_-_View_from_Coal_Hill.jpg","artist":"Pixelflake","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  gs0: {source:require('../assets/regions/gs0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Jiucenglou_of_Mogao_Caves.jpg","artist":"慕尼黑啤酒","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  gx0: {source:require('../assets/regions/gx0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:87318-Li-River.jpg","artist":"xiquinhosilva","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  fj0: {source:require('../assets/regions/fj0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:2018%E5%B9%B4%E7%9A%84%E9%BC%93%E6%B5%AA%E5%B1%BF.jpg","artist":"-森屿-","license":"CC BY 2.5","terms":"https://creativecommons.org/licenses/by/2.5"}},
  gz0: {source:require('../assets/regions/gz0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:%E9%BB%84%E6%9E%9C%E6%A0%91%E7%80%91%E5%B8%83_2026-07-31_01.jpg","artist":"Kcx36","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  hn0: {source:require('../assets/regions/hn0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:1_tianzishan_wulingyuan_zhangjiajie_2012.jpg","artist":"chensiyuan","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  hi0: {source:require('../assets/regions/hi0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Sanya_Bay_01.jpg","artist":"Zhangmoon618","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  jl0: {source:require('../assets/regions/jl0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Laika_ac_Mt._Paekdu_(7998657081).jpg","artist":"Laika ac from USA","license":"CC BY-SA 2.0","terms":"https://creativecommons.org/licenses/by-sa/2.0"}},
  ha0: {source:require('../assets/regions/ha0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:27427-Luoyang_(49067744628).jpg","artist":"xiquinhosilva","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  he0: {source:require('../assets/regions/he0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Chengde_Mountain_Resort_22944-Chengde_(44830038471).jpg","artist":"xiquinhosilva","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  js0: {source:require('../assets/regions/js0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:%E6%8B%99%E6%94%BF%E5%9B%AD%E8%A7%81%E5%B1%B1%E6%A5%BC2024.11_(1).jpg","artist":"ScareCriterion12","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  sd0: {source:require('../assets/regions/sd0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:%E9%9D%92%E5%B2%9B%E5%85%AB%E5%A4%A7%E5%85%B3%E8%8A%B1%E7%9F%B3%E6%A5%BC.jpg","artist":"Gisling","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  ln0: {source:require('../assets/regions/ln0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Mukden_Palace_drone_view_5_(cropped_%26_rotated).jpg","artist":"Techyan","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  sh0: {source:require('../assets/regions/sh0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:The_Bund_2.jpg","artist":"钉钉","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  sn0: {source:require('../assets/regions/sn0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:51714-Terracota-Army.jpg","artist":"xiquinhosilva","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  nx0: {source:require('../assets/regions/nx0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Xi_Xia_Imperial_Tombs_(54154641924).jpg","artist":"xiquinhosilva","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  xz0: {source:require('../assets/regions/xz0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Potala.jpg","artist":"Ondřej Žváček","license":"CC BY 2.5","terms":"https://creativecommons.org/licenses/by/2.5"}},
  hk0: {source:require('../assets/regions/hk0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Tsim_Sha_Tsui_Ferry_Pier.jpg","artist":"Baycrest","license":"CC BY-SA 2.5","terms":"https://creativecommons.org/licenses/by-sa/2.5"}},
  sc0: {source:require('../assets/regions/sc0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Chengdu_Research_Base_Eingang.jpg","artist":"Kreisverkehrsampel","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  yn0: {source:require('../assets/regions/yn0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Lijiang_-_panoramio_(6).jpg","artist":"Pavel Špindler","license":"CC BY 3.0","terms":"https://creativecommons.org/licenses/by/3.0"}},
  sx0: {source:require('../assets/regions/sx0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:61292-Yungang-Grottoes_(28498548881).jpg","artist":"xiquinhosilva","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  zj0: {source:require('../assets/regions/zj0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:West_Lake,_Hangzhou_2025.jpg","artist":"Takashishin","license":"CC BY 4.0","terms":"https://creativecommons.org/licenses/by/4.0"}},
  tj0: {source:require('../assets/regions/tj0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:View_of_the_Hai_River_from_Jinwan_Plaza_in_central_Tianjin.jpg","artist":"Amazingloong","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  tw0: {source:require('../assets/regions/tw0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Shilin_night_market_alley_2.jpg","artist":"Wikimedia Commons","license":"Public domain","terms":"https://commons.wikimedia.org/wiki/Commons:Public_domain"}},
  mo0: {source:require('../assets/regions/mo0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Centre_of_Makau.jpg","artist":"Андрей Суриков / Andrey Surikov.\n\nOriginal uploader was Сура at ru.wikipedia","license":"CC BY 2.5","terms":"https://creativecommons.org/licenses/by/2.5"}},
  hl1: {source:require('../assets/regions/hl1.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Harbin_Ice_Festival.jpg","artist":"Original uploader was LiYan at zh.wikipedia","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0/"}},
  bj2: {source:require('../assets/regions/bj2.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Great_Wall_of_China_July_2006.JPG","artist":"Velatrix","license":"CC0","terms":"https://creativecommons.org/publicdomain/zero/1.0/deed.en"}},
  hb1: {source:require('../assets/regions/hb1.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:CN_-_Hubei_-_Wuhan_-_Kranichpagode.jpg","artist":"MonsieurRoi","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  xj2: {source:require('../assets/regions/xj2.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:The_Heavenly_Lake_%E5%A4%A9%E6%B1%A0_(8064381762).jpg","artist":"Caitriana Nicholson from 北京 ~ Beijing, 中国 ~ China","license":"CC BY-SA 2.0","terms":"https://creativecommons.org/licenses/by-sa/2.0"}},
  gd2: {source:require('../assets/regions/gd2.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Jinjiangli_0004.jpg","artist":"Stefan Fussan","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  jx2: {source:require('../assets/regions/jx2.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:19194-SanQingShan_(46786622272).jpg","artist":"xiquinhosilva","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  sc2: {source:require('../assets/regions/sc2.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Leshan_Buddha_Statue_View.JPG","artist":"Ariel Steiner","license":"CC BY-SA 2.5","terms":"https://creativecommons.org/licenses/by-sa/2.5"}},
  sn2: {source:require('../assets/regions/sn2.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Hua_Shan.jpg","artist":"Ondřej Žváček","license":"CC BY 2.5","terms":"https://creativecommons.org/licenses/by/2.5"}},
  mo1: {source:require('../assets/regions/mo1.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:A_Ma_Temple_200907.jpg","artist":"WiNG","license":"CC BY 3.0","terms":"https://creativecommons.org/licenses/by/3.0"}},
  sx1: {source:require('../assets/regions/sx1.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Pingyao_Shilou_2013.08.25_07-01-33.jpg","artist":"Zhangzhugang","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  ah1: {source:require('../assets/regions/ah1.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Yixian_Hongcun_2016.09.09_17-27-03.jpg","artist":"Zhangzhugang","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  hk1: {source:require('../assets/regions/hk1.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:High_West_and_Victoria_Peak_from_Victoria_Gap_(crop1).jpg","artist":"Daniel Case","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  sd2: {source:require('../assets/regions/sd2.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:50304-Taishan_(49055660366).jpg","artist":"xiquinhosilva","license":"CC BY 2.0","terms":"https://creativecommons.org/licenses/by/2.0"}},
  js3: {source:require('../assets/regions/js3.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:%E8%8B%8F%E5%B7%9E%E5%8D%9A%E7%89%A9%E9%A6%86%C2%B7%E8%8B%8F%E5%B7%9E%C2%B7%E8%A5%BF%E5%8D%97%E5%90%91%E4%B8%9C%E5%8C%97.jpg","artist":"Legolas1024","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  nm0: {source:require('../assets/regions/nm0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:Dazhao_Temple_20230730.jpg","artist":"Huangdan2060","license":"CC BY 4.0","terms":"https://creativecommons.org/licenses/by/4.0"}},
  qh0: {source:require('../assets/regions/qh0.jpg'), ...{"url":"https://commons.wikimedia.org/wiki/File:202606_Qinghai_Lake_04.jpg","artist":"Jonashtand","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
  cq1: {source:require('../assets/regions/cq1.png'), ...{"url":"https://commons.wikimedia.org/wiki/File:%E6%9D%8E%E5%AD%90%E5%9D%9D%E7%AB%99%E8%BD%BB%E8%BD%A8%E7%A9%BF%E6%A5%BC_0023.png","artist":"David290","license":"CC BY-SA 4.0","terms":"https://creativecommons.org/licenses/by-sa/4.0"}},
};
// Where a city guide and a regional stop describe the same place, reuse its licensed asset.
for (const [key,id] of Object.entries(related)) {
  if (images[key]) continue;
  const sight=places.find(p=>p.id===id);
  if (!sight) continue;
  const credit=sightAttribution(sight), source=sightPhoto(sight);
  if (credit && source!==undefined) images[key]={source,url:credit.original,artist:credit.author,license:credit.license,terms:credit.terms};
}

export const films:Record<string,RegionMedia>={
  ah0:{source:require('../assets/regions/ah0.mp4'), ...{"url":"https://commons.wikimedia.org/wiki/File:Hu%C3%A1ngsh%C4%81n.ogv","artist":"Thomas LOMBARD","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  hk0:{source:require('../assets/regions/hk0.mp4'), ...{"url":"https://commons.wikimedia.org/wiki/File:Timelapse_ferry.ogv","artist":"Clément Bucco-Lechat","license":"CC BY-SA 3.0","terms":"https://creativecommons.org/licenses/by-sa/3.0"}},
  sh0:{source:require('../assets/regions/sh0.mp4'), ...{"url":"https://commons.wikimedia.org/wiki/File:Shanghai_Bund,_Lujiazui_Skyline_Timelapse.webm","artist":"Yigang Yu","license":"CC0","terms":"https://creativecommons.org/publicdomain/zero/1.0/deed.en"}},
};
