import type { AddedCityId, CityId } from './catalogTypes';
import { licensedPhotos } from './fieldPhotos';
import { addedCovers } from './moreCities';
import { regionPhotos } from './regionPhotos';

// Added cities reuse a licensed photo already bundled for the same place.
const titleOf = (url: string) => decodeURIComponent(url.split('File:')[1] ?? url).replaceAll('_', ' ');
const dali = licensedPhotos.erhai!;
const covers = [
  { city: 'dali' as AddedCityId, image: dali.image, title: dali.title, author: dali.author, original: dali.original, license: dali.license, terms: dali.terms },
  ...Object.entries(addedCovers).map(([city, key]) => {
    const photo = regionPhotos[key]!;
    return { city: city as AddedCityId, image: photo.source, title: titleOf(photo.url), author: photo.artist,
      original: photo.url, license: photo.license, terms: photo.terms };
  }),
];

export const cityPhotos: Record<CityId, number> = {
  beijing: require('../assets/beijing.jpg'),
  xian: require('../assets/xian.jpg'),
  shanghai: require('../assets/shanghai.jpg'),
  suzhou: require('../assets/cities/suzhou.jpg'),
  hangzhou: require('../assets/hangzhou-lake.jpg'),
  chengdu: require('../assets/cities/chengdu.jpg'),
  chongqing: require('../assets/cities/chongqing.jpg'),
  guilin: require('../assets/cities/guilin.jpg'),
  zhangjiajie: require('../assets/cities/zhangjiajie.jpg'),
  lijiang: require('../assets/cities/lijiang.jpg'),
  guangzhou: require('../assets/cities/guangzhou.jpg'),
  shenzhen: require('../assets/cities/shenzhen.jpg'),
  hongkong: require('../assets/cities/hongkong.jpg'),
  nanjing: require('../assets/cities/nanjing.jpg'),
  xiamen: require('../assets/cities/xiamen.jpg'),
  harbin: require('../assets/cities/harbin.jpg'),
  dunhuang: require('../assets/cities/dunhuang.jpg'),
  urumqi: require('../assets/cities/urumqi.jpg'),
  ...Object.fromEntries(covers.map(cover => [cover.city, cover.image])) as Record<AddedCityId, number>,
};

export type PhotoCredit = {
  city: CityId; title: string; author: string; original: string; license: string; terms: string;
};

export const photoCredits: readonly PhotoCredit[] = [
  {
    city: "beijing", title: "20090528 Beijing Forbidden City 8074.jpg", author: "Jakub Hałun",
    original: "https://commons.wikimedia.org/wiki/File:20090528_Beijing_Forbidden_City_8074.jpg",
    license: "CC BY-SA 3.0", terms: "https://creativecommons.org/licenses/by-sa/3.0/",
  },
  {
    city: "xian", title: "Yongningmen, Xi'an City Wall, Xi'an.jpg", author: "YikyuenG",
    original: "https://commons.wikimedia.org/wiki/File:Yongningmen,_Xi%27an_City_Wall,_Xi%27an.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
  {
    city: "shanghai", title: "Shanghai skyline from the bund.jpg", author: "Pxfuel / Wikimedia Commons",
    original: "https://commons.wikimedia.org/wiki/File:Shanghai_skyline_from_the_bund.jpg",
    license: "CC0", terms: "https://creativecommons.org/publicdomain/zero/1.0/",
  },
  {
    city: "suzhou", title: "The Humble Administrator's Garden, Suzhou, China (37825378061).jpg", author: "Ray in Manila",
    original: "https://commons.wikimedia.org/wiki/File:The_Humble_Administrator%27s_Garden,_Suzhou,_China_(37825378061).jpg",
    license: "CC BY 2.0", terms: "https://creativecommons.org/licenses/by/2.0",
  },
  {
    city: "hangzhou", title: "West lake-1, Hangzhou.jpg", author: "Rasbin1986",
    original: "https://commons.wikimedia.org/wiki/File:West_lake-1,_Hangzhou.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0/",
  },
  {
    city: "chengdu", title: "Anshun Bridge at night.jpg", author: "Travel Coffee Book",
    original: "https://commons.wikimedia.org/wiki/File:Anshun_Bridge_at_night.jpg",
    license: "CC0", terms: "https://creativecommons.org/publicdomain/zero/1.0/deed.en",
  },
  {
    city: "chongqing", title: "202308 Hongya Cave at night from Qiansimen Bridge.jpg", author: "Jonashtand",
    original: "https://commons.wikimedia.org/wiki/File:202308_Hongya_Cave_at_night_from_Qiansimen_Bridge.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  {
    city: "guilin", title: "Guilin Li River.jpg", author: "xiquinhosilva",
    original: "https://commons.wikimedia.org/wiki/File:Guilin_Li_River.jpg",
    license: "CC BY 2.0", terms: "https://creativecommons.org/licenses/by/2.0",
  },
  {
    city: "zhangjiajie", title: "1 tianzishan wulingyuan zhangjiajie 2012.jpg", author: "chensiyuan",
    original: "https://commons.wikimedia.org/wiki/File:1_tianzishan_wulingyuan_zhangjiajie_2012.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  {
    city: "lijiang", title: "1 lijiang old town yulong xueshan 2012.jpg", author: "chensiyuan",
    original: "https://commons.wikimedia.org/wiki/File:1_lijiang_old_town_yulong_xueshan_2012.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  {
    city: "guangzhou", title: "Canton Tower at night Guangzhou 2024 dllu.jpg", author: "Daniel Lu (User:dllu)",
    original: "https://commons.wikimedia.org/wiki/File:Canton_Tower_at_night_Guangzhou_2024_dllu.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  {
    city: "shenzhen", title: "Skyline of Shenzhen from Hong Kong.jpg", author: "Sparktour",
    original: "https://commons.wikimedia.org/wiki/File:Skyline_of_Shenzhen_from_Hong_Kong.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  {
    city: "hongkong", title: "Hong Kong Victoria Harbour - Hong Kong.jpg", author: "Donatingpictures",
    original: "https://commons.wikimedia.org/wiki/File:Hong_Kong_Victoria_Harbour_-_Hong_Kong.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  {
    city: "nanjing", title: "Qinhuai River Night.jpg", author: "SQFP",
    original: "https://commons.wikimedia.org/wiki/File:Qinhuai_River_Night.jpg",
    license: "CC BY 2.0", terms: "https://creativecommons.org/licenses/by/2.0",
  },
  {
    city: "xiamen", title: "2018年的鼓浪屿.jpg", author: "-森屿-",
    original: "https://commons.wikimedia.org/wiki/File:2018%E5%B9%B4%E7%9A%84%E9%BC%93%E6%B5%AA%E5%B1%BF.jpg",
    license: "CC BY 2.5", terms: "https://creativecommons.org/licenses/by/2.5",
  },
  {
    city: "harbin", title: "West facade of St. Sophia Cathedral, Harbin (20230721150450).jpg", author: "N509FZ",
    original: "https://commons.wikimedia.org/wiki/File:West_facade_of_St._Sophia_Cathedral,_Harbin_(20230721150450).jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  {
    city: "dunhuang", title: "Crescent Lake from the Singing Sand Dunes (20230918101214).jpg", author: "N509FZ",
    original: "https://commons.wikimedia.org/wiki/File:Crescent_Lake_from_the_Singing_Sand_Dunes_(20230918101214).jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  {
    city: "urumqi", title: "Tianchi Lake of Tian Shan.jpg", author: "螺钉",
    original: "https://commons.wikimedia.org/wiki/File:Tianchi_Lake_of_Tian_Shan.jpg",
    license: "CC BY-SA 4.0", terms: "https://creativecommons.org/licenses/by-sa/4.0",
  },
  ...covers.map(({ image, ...credit }) => credit),
];
