import { extraCities } from './extraCities';
import attractions from './attractions.json';
import { extraPlaces } from './extraPlaces';
import { addedCities, addedPlaces } from './moreCities';
import { cityGuide } from './cityGuide';
import { classicPlaceGuide } from './classicPlaceGuide';
import type { City, CityId, ClassicCityId, Interest, Place } from './catalogTypes';
import {railLinks} from './partnerLinks';
export { cityIds } from './catalogTypes';
export {hotelSearch} from './partnerLinks';
export type { City, CityId, Dish, Interest, Place } from './catalogTypes';

export const sources = {
  suzhou: 'https://whc.unesco.org/en/list/813/',
  hangzhou: 'https://whc.unesco.org/en/list/1334/',
  entry: 'https://en.nia.gov.cn/n147418/n147463/index.html',
  hongKongEntry: 'https://www.immd.gov.hk/eng/services/visas/visit_transit.html',
  macaoEntry:'https://www.macaotourism.gov.mo/en/travelessential/before-you-travel/entry-requirements',
  macaoTransit:'https://www.fsm.gov.mo/psp/eng/psp_top7_sm_11_1.html',
  taiwanEntry:'https://www.boca.gov.tw/cp-149-4486-7785a-2.html',
  taiwanTransit:'https://www.boca.gov.tw/cp-181-542-9dd6d-2.html',
  payment:'https://english.www.gov.cn/news/202404/11/content_WS6617c858c6d0868f4e8e5f4d.html',
  sim:'https://english.shanghai.gov.cn/en-LearnChinese/20240130/840c25f3be5d4d50a4d34f49a1873a99.html',
  essential: 'https://english.www.gov.cn/2025special/bizexpatsinchina2025',
  train: railLinks.train,
  railHelp: railLinks.help,
  beijing: 'https://english.beijing.gov.cn/specials/ticketing/',
  xian: 'https://visitxian.cn/en',
  shanghai: 'https://english.shanghai.gov.cn/en-CityTour/20260521/4b118b5779a0485595391c90cc457747.html',
};
const classic: Record<ClassicCityId, City> = {
  suzhou: {
    id: 'suzhou', name: 'Suzhou', chinese: '苏州', subtitle: 'Gardens and canal lanes', stay: '2–3 days',
    summary: 'Pair a classical garden with a canal walk. Stay overnight to see the quieter lanes in the morning.',
    airport: 'From Shanghai, compare trains to Suzhou Railway Station and Suzhou North. Confirm the departure station before leaving the airport.',
    transport: 'Check the Chinese station name on your ticket. Use a specific garden gate or canal bridge as a taxi destination.',
    food: 'Try Suzhou broth noodles for breakfast and share a sweet-and-sour mandarin fish at dinner.',
    source: sources.suzhou, hotels: [{ area: 'Gusu old town', detail: 'Stay near the canals and gardens. Ask how far you will walk from the taxi drop-off.', example: 'Pan Pacific Suzhou', url: 'https://www.panpacific.com/en/hotels-and-resorts/pp-suzhou.html' }],
  },
  hangzhou: {
    id: 'hangzhou', name: 'Hangzhou', chinese: '杭州', subtitle: 'West Lake and Longjing tea', stay: '2–3 days',
    summary: 'Walk the east shore early and give the tea villages a separate half-day.',
    airport: 'At Xiaoshan Airport follow signs for metro or official taxis. Hangzhou East and Hangzhou Railway Station are separate arrival points.',
    transport: 'Use metro for longer trips and walk the causeways. Choose a specific pier or gate around West Lake.',
    food: 'Try Longjing tea, Dongpo pork and a bowl of pian’er chuan noodles.',
    source: sources.hangzhou, hotels: [{ area: 'Hubin / east shore', detail: 'A convenient base for lakeside walks, food and the metro near Longxiangqiao.', example: 'Grand Hyatt Hangzhou', url: 'https://www.hyatt.com/grand-hyatt/en-US/hangz-grand-hyatt-hangzhou' }],
  },
  beijing: {
    id: 'beijing', name: 'Beijing', chinese: '北京', subtitle: 'Imperial history & hutong life', stay: '3–5 days',
    summary: 'Start in the old imperial city, make space for a Great Wall day, and end one evening over noodles in the hutongs.',
    airport: 'Capital Airport (PEK): follow signs for the Airport Express towards the city. Daxing (PKX): follow Daxing Airport Express signs towards Caoqiao. Keep your hotel’s Chinese address ready for the taxi queue.',
    transport: 'The metro covers most central stops. For Mutianyu, plan a separate coach or taxi transfer and confirm your return pickup in advance.',
    food: 'Try zhajiang noodles (炸酱面), then book a Peking duck dinner if it’s on your list.',
    source: sources.beijing,
    hotels: [
      { area: 'Wangfujing / Dongcheng', detail: 'Best for the first stay, with metro access and short trips to the imperial sights.', example: 'Novotel Beijing Peace', url: 'https://all.accor.com/hotel/0572/index.en.shtml' },
      { area: 'Shichahai / Gulou', detail: 'Best for hutongs and evening walks. Confirm taxi access if your address is down an alley.', example: 'The Orchid Beijing', url: 'https://www.theorchidbeijing.com/' },
    ],
  },
  xian: {
    id: 'xian', name: 'Xi’an', chinese: '西安', subtitle: 'Silk Road flavours & ancient walls', stay: '2–4 days',
    summary: 'Base yourself inside the old walls for food and evening walks. Keep a separate half-day or more for the Terracotta Army in Lintong.',
    airport: 'Xi’an Xianyang Airport (XIY): Metro Line 14 serves Xi’an North railway station. Check its onward metro connection to your hotel or use the official taxi queue.',
    transport: 'The Bell Tower and Yongning Gate work well as central bases. For Lintong, compare your hotel’s transfer instructions with the museum’s official directions.',
    food: 'Try a roujiamo (肉夹馍), biangbiang noodles (油泼扯面) or a bowl of yangrou paomo (羊肉泡馍).',
    source: sources.xian,
    hotels: [
      { area: 'Bell Tower / inside the city wall', detail: 'Central for the Drum Tower, food streets and metro. Ask for a quiet room if facing a busy street.', example: 'Novotel Xi’an The Bell Tower', url: 'https://all.accor.com/hotel/B6K7/index.en.shtml' },
      { area: 'Qujiang / Giant Wild Goose Pagoda', detail: 'Good for Tang-era sights and evening promenades. Allow extra time to reach Xi’an North station.', example: 'The Westin Xi’an', url: 'https://www.marriott.com/en-us/hotels/xiywi-the-westin-xian/overview/' },
    ],
  },
  shanghai: {
    id: 'shanghai', name: 'Shanghai', chinese: '上海', subtitle: 'Riverfront walks & modern China', stay: '3–4 days',
    summary: 'See the skyline from the Bund, take your time in the lane house neighbourhoods, and split Puxi and Pudong into separate outings.',
    airport: 'Pudong (PVG): check Metro Line 2, the Maglev connection via Longyang Road or a taxi. Hongqiao (SHA): check the terminal and metro entrance before transferring.',
    transport: 'Use the metro for longer hops. The Bund is on the west bank, Lujiazui is on the east bank. Budget extra time around Hongqiao Railway Station.',
    food: 'Try xiaolongbao (小笼包) or pan-fried shengjianbao (生煎包). Take a small bite first as the broth is hot.',
    source: sources.shanghai,
    hotels: [
      { area: 'People’s Square / East Nanjing Road', detail: 'A convenient first base for the Bund and major metro lines.', example: 'Radisson Blu Hotel Shanghai New World', url: 'https://www.radissonhotels.com/en-us/hotels/radisson-blu-shanghai-new-world' },
      { area: 'Jing’an', detail: 'Good for cafés, neighbourhood walks and easy metro connections west of the centre.', example: 'The Portman Ritz-Carlton, Shanghai', url: 'https://www.ritzcarlton.com/en/hotels/sharz-the-portman-ritz-carlton-shanghai/overview/' },
    ],
  },
};

type PlaceRow = [string, string, string, string, Interest, number, string, string, { closure?: number; reservation?: string; url?: string }?];
const rows: Record<ClassicCityId, PlaceRow[]> = {
  suzhou: [
    ['humble-garden', 'Humble Administrator’s Garden', '苏州市姑苏区东北街 拙政园', 'Old town', 'Nature', 120, 'Ticket', 'Allow time for the ponds and pavilions.', { reservation: 'Check timed entry and passport booking before visiting.' }],
    ['pingjiang', 'Pingjiang Road', '苏州市姑苏区 平江路', 'Old town', 'Food', 90, 'Free to walk', 'Explore the small bridges and stop for a bowl of noodles.'],
    ['lion-grove', 'Lion Grove Garden', '苏州市姑苏区园林路 狮子林', 'Old town', 'History', 90, 'Ticket', 'Wear shoes with grip for the rockery paths.'],
    ['lingering', 'Lingering Garden', '苏州市姑苏区留园路 留园', 'West canals', 'History', 110, 'Ticket', 'Follow the covered walkways around the pond.'],
    ['shantang', 'Shantang Street', '苏州市姑苏区 山塘街', 'West canals', 'Food', 75, 'Free to walk', 'Visit in the morning for quiet canals or in the evening for lanterns.'],
    ['jinji', 'Jinji Lake', '苏州市工业园区 金鸡湖 湖滨大道', 'Jinji Lake', 'Modern city', 95, 'Free to walk', 'Choose one shore for a walk before sunset.'],
  ],
  hangzhou: [
    ['west-lake', 'West Lake at Hubin', '杭州市上城区 湖滨公园', 'East shore', 'Nature', 90, 'Free to walk', 'Walk the east shore north towards Broken Bridge.'],
    ['bai', 'Bai Causeway', '杭州市西湖区 西湖白堤', 'East shore', 'History', 85, 'Free to walk', 'Go early for calmer lake views.'],
    ['hefang', 'Hefang Street', '杭州市上城区 河坊街', 'Old town', 'Food', 95, 'Free to walk', 'Try local snacks while exploring the pedestrian streets.'],
    ['imperial-street', 'Southern Song Imperial Street', '杭州市上城区 南宋御街', 'Old town', 'History', 70, 'Free to walk', 'Pair this walk with nearby Hefang Street.'],
    ['longjing', 'Longjing tea village', '杭州市西湖区 龙井村', 'Tea hills', 'Nature', 180, 'Free to walk', 'Agree on a price before a tea tasting and allow time for a return ride.'],
    ['gongchen', 'Gongchen Bridge', '杭州市拱墅区 拱宸桥', 'Grand Canal', 'History', 90, 'Free to walk', 'Cross the bridge and explore the old waterside streets.'],
  ],
  beijing: [
    ['palace', 'Palace Museum', '北京市东城区景山前街4号 故宫博物院', 'Imperial centre', 'History', 180, 'Ticket', 'Enter via the Meridian Gate. Carry the original ID used for the reservation.', { closure: 1, reservation: 'Reserve in advance on the official site using the passport you will carry.', url: 'https://intl.dpm.org.cn/visit.html' }],
    ['jingshan', 'Jingshan Park', '北京市西城区景山西街44号 景山公园', 'Imperial centre', 'Nature', 70, 'Low-cost ticket', 'A short hill climb brings you above the palace rooftops.'],
    ['beihai', 'Beihai Park', '北京市西城区文津街1号 北海公园', 'Imperial centre', 'Nature', 100, 'Ticket', 'Follow the lake edge for an easier walk. Check separate access to the island sights.'],
    ['great-wall', 'Mutianyu Great Wall', '北京市怀柔区渤海镇 慕田峪长城景区', 'Huairou', 'History', 420, 'Check ticket and transfer fees', 'Allow most of the day for the round trip. Check cable-car and bus hours before leaving.', { reservation: 'Confirm admission and the return transfer before the outing.', url: 'https://en.mutianyugreatwall.com/' }],
    ['temple-heaven', 'Temple of Heaven', '北京市东城区天坛东里甲1号 天坛公园', 'Southern centre', 'History', 150, 'Ticket', 'Check which ticket includes the Hall of Prayer if that is the part you want to see.'],
    ['qianmen', 'Qianmen and Dashilar', '北京市西城区前门大街 大栅栏', 'Southern centre', 'Food', 100, 'Free to walk', 'Browse the side streets for dumplings, noodles and traditional shops.'],
    ['summer-palace', 'Summer Palace', '北京市海淀区新建宫门路19号 颐和园', 'Haidian', 'Nature', 210, 'Ticket', 'Pick a gate and one section of the lake. It is a large park with long walks between gates.'],
    ['old-summer-palace', 'Yuanmingyuan', '北京市海淀区清华西路28号 圆明园遗址公园', 'Haidian', 'History', 120, 'Ticket', 'Check separate access for the Western Mansions ruins.'],
    ['shichahai', 'Shichahai lake and hutongs', '北京市西城区 什刹海前海北沿', 'Northern centre', 'Food', 120, 'Free to walk', 'Walk by Qianhai and choose one side lane for a snack or dinner.'],
    ['drum-tower', 'Drum and Bell Towers', '北京市东城区钟鼓楼', 'Northern centre', 'History', 80, 'Ticket', 'The tower stairs are steep. The surrounding lanes are worth seeing from street level.'],
    ['798', '798 Art District', '北京市朝阳区酒仙桥路4号 798艺术区', 'Chaoyang', 'Modern city', 150, 'Free to walk', 'Individual galleries set their own hours and ticket policies.'],
    ['olympic', 'Olympic Green', '北京市朝阳区奥林匹克公园', 'Northern Beijing', 'Modern city', 100, 'Free to walk', 'Walk the exterior promenade for views of the Bird’s Nest and Water Cube.'],
  ],
  xian: [
    ['army', 'Terracotta Army', '陕西省西安市临潼区秦陵北路 秦始皇帝陵博物院', 'Lintong', 'History', 210, 'Check ticket and transfer fees', 'Allow extra time for travel to Lintong. Bring the same passport used for the reservation.', { reservation: 'Advance reservation through the museum’s official ticketing channels.', url: 'https://www.bmy.com.cn/jingtai/bmyweb/ticketing.html' }],
    ['wall', 'City Wall at Yongning Gate', '陕西省西安市碑林区 西安城墙永宁门', 'Old city', 'History', 140, 'Ticket', 'Enter from the south gate and walk a section. Confirm bicycle rental hours if you intend to cycle.'],
    ['bell', 'Bell Tower', '陕西省西安市碑林区 西安钟楼', 'Old city', 'History', 65, 'Ticket', 'Use the pedestrian underpass. Street-level photos are a good alternative on a busy day.'],
    ['muslim-quarter', 'Muslim Quarter food lanes', '陕西省西安市莲湖区 北院门', 'Old city', 'Food', 100, 'Free to walk', 'Go beyond the main lane for smaller stalls and try one dish at a time.'],
    ['drum', 'Drum Tower', '陕西省西安市莲湖区北院门74号 西安鼓楼', 'Old city', 'History', 70, 'Ticket', 'A compact stop near the food lanes and the Bell Tower.'],
    ['shaanxi-museum', 'Shaanxi History Museum', '陕西省西安市雁塔区小寨东路91号 陕西历史博物馆', 'Qujiang', 'History', 150, 'Free general admission', 'Select the Xiaozhai main museum when booking this stop. Holiday openings may vary.', { closure: 1, reservation: 'Use the museum’s international visitor reservation instructions.', url: 'https://www.sxhm.com/en/visit.html' }],
    ['pagoda', 'Giant Wild Goose Pagoda', '陕西省西安市雁塔区 大慈恩寺 大雁塔', 'Qujiang', 'History', 110, 'Ticket', 'The surrounding squares can be explored independently of the temple ticket.'],
    ['tang-city', 'Grand Tang Ever-Bright City', '陕西省西安市雁塔区 大唐不夜城', 'Qujiang', 'Modern city', 90, 'Free to walk', 'Best as an evening walk. Give extra time to busy metro entrances on weekends.'],
    ['qujiang-park', 'Qujiang Pool Park', '陕西省西安市雁塔区 曲江池遗址公园', 'Qujiang', 'Nature', 100, 'Free to walk', 'An easy waterfront walk and an outdoor fallback for the nearby museums.'],
    ['huaqing', 'Huaqing Palace', '陕西省西安市临潼区华清路38号 华清宫', 'Lintong', 'History', 160, 'Check ticket and transfer fees', 'The outdoor site and the evening performance have separate arrangements.'],
    ['calligraphy', 'Shuyuanmen calligraphy street', '陕西省西安市碑林区 书院门步行街', 'Old city', 'History', 75, 'Free to walk', 'Browse calligraphy supplies and stone-rubbing shops near the south gate.'],
    ['small-pagoda', 'Small Wild Goose Pagoda', '陕西省西安市碑林区友谊西路72号 西安博物院', 'Southern centre', 'History', 120, 'Free Xi’an Museum and grounds', 'Check the Xi’an Museum access instructions for the surrounding park and pagoda.', { closure: 2, reservation: 'Check reservation instructions before leaving.' }],
  ],
  shanghai: [
    ['bund', 'The Bund', '上海市黄浦区 中山东一路外滩', 'Huangpu', 'Modern city', 100, 'Free to walk', 'Walk the west bank promenade for the classic skyline view, especially near dusk.'],
    ['yuyuan', 'Yu Garden', '上海市黄浦区安仁街218号 豫园', 'Huangpu', 'History', 120, 'Ticket', 'The garden and the surrounding bazaar are separate visits. Check holiday opening times.', { closure: 1, reservation: 'Check the current ticket channel and timed entry before visiting.' }],
    ['sh-museum', 'Shanghai Museum, People’s Square', '上海市黄浦区人民大道201号 上海博物馆', 'Huangpu', 'History', 150, 'Check exhibition prices', 'Match the exhibition name to the branch before going to People’s Square.', { closure: 1, reservation: 'Check visitor requirements for the People’s Square building.', url: 'https://www.shanghaimuseum.net/mu/frontend/pg/m/en/service/visit-west' }],
    ['nanjing-road', 'East Nanjing Road', '上海市黄浦区 南京东路步行街', 'Huangpu', 'Food', 90, 'Free to walk', 'Use the pedestrian stretch from People’s Square toward the river for a simple first walk.'],
    ['xintiandi', 'Xintiandi lane houses', '上海市黄浦区太仓路181弄 上海新天地', 'French Concession', 'History', 100, 'Free to walk', 'Look for the shikumen stone doorways before stopping in a café or restaurant.'],
    ['fuxing', 'Fuxing Park', '上海市黄浦区雁荡路105号 复兴公园', 'French Concession', 'Nature', 75, 'Free to walk', 'A shaded morning stop that pairs well with nearby lane-house streets.'],
    ['wukang', 'Wukang Road', '上海市徐汇区 武康路 武康大楼', 'Xuhui', 'Food', 100, 'Free to walk', 'Take a slow walk past the apartment buildings and cafés. Keep driveways and crossings clear.'],
    ['west-bund', 'West Bund riverside', '上海市徐汇区 西岸滨江', 'Xuhui', 'Modern city', 105, 'Free to walk', 'Walk the west-bank river path. Galleries nearby run their own schedules.'],
    ['lujiazui', 'Lujiazui riverfront', '上海市浦东新区 滨江大道 陆家嘴', 'Pudong', 'Modern city', 100, 'Free to walk', 'See the same river from the opposite bank, then take the metro or local ferry back.'],
    ['tower', 'Shanghai Tower', '上海市浦东新区银城中路501号 上海中心大厦', 'Pudong', 'Modern city', 120, 'Ticket', 'Check visibility and last admission before buying a viewing deck ticket.', { reservation: 'Check the official ticket information, weather and entry time.', url: 'https://www.shanghaitower.com/' }],
    ['postal', 'Waibaidu Bridge and Suzhou Creek', '上海市虹口区 外白渡桥', 'Huangpu', 'History', 75, 'Free to walk', 'Cross the bridge and follow the north bank for quieter Bund views.'],
    ['jingan', 'Jing’an Temple', '上海市静安区南京西路1686号 静安寺', 'Jing’an', 'History', 75, 'Ticket', 'The entrance is close to Jing’an Temple metro station. Dress for a working religious site.'],
  ],
};

const classicPlaces: Place[] = Object.entries(rows).flatMap(([city, entries]) =>
  entries.map(([id, name, address, zone, interest, minutes, price, note, details]) => ({
    ...classicPlaceGuide[id], id, city: city as CityId, name, address, zone, interest, minutes, price,
    free: price === 'Free to walk', note, ...details,
    url: details?.url ?? classicPlaceGuide[id]?.url ?? sources[city as ClassicCityId],
    verified: '2026-12-10',
  })),
);
export {classicCities} from './homeRoutes';

// The tiered guide replaces the older hotel list. Keep the property's own
// website available when the named example is the same hotel.
export function hotelWebsite(city:CityId,example:string){
  if(!Object.hasOwn(classic,city))return;
  const key=(s:string)=>s.replace(/,/g,'');
  return classic[city as ClassicCityId].hotels.find(h=>key(h.example)===key(example))?.url;
}

export const cities = Object.fromEntries(
  [...Object.entries({ ...classic, ...extraCities }).map(([id, city]) => [id, { ...city, ...cityGuide[id as keyof typeof cityGuide] }]),
    ...Object.entries(addedCities)],
) as Record<CityId, City>;
import { applyVenueReview } from './venueUpdates';
export const places: Place[] = [...classicPlaces, ...extraPlaces, ...addedPlaces, ...attractions as Place[]].map(place => {
  const reviewed = applyVenueReview(place);
  // "Ticket" also covers free public areas with paid extras. Don't imply a fee for entry.
  return reviewed.price === 'Ticket' ? {...reviewed, price: 'Check admission price'} : reviewed;
});
