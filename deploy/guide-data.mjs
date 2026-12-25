import {createRequire} from 'node:module';
import {cities, places} from '../src/catalog.ts';
import {resolveCity} from '../src/cityLookup.ts';
import {toChinese} from '../src/language.ts';
import {buildTrip, defaultPreferences, templates} from '../src/planner.ts';
import {dayLabel, recommendedPlan, regionalDays, regionalGuide, visitName} from '../src/regionPlan.ts';
import {browseCities, regions} from '../src/regions.ts';
import {guideCopy, previewRoute, routeId} from '../src/routeGuide.ts';
import {sightTitle} from '../src/sightTitle.ts';

// Use the same asset identities for the offline index, original photos and credits.
// Outside Metro, require returns the local filename instead of an asset number.
export function guideMedia() {
  const load = createRequire(import.meta.url);
  const extensions = ['.jpg', '.png', '.mp4'];
  const previous = extensions.map(ext => load.extensions[ext]);
  try {
    for (const ext of extensions) load.extensions[ext] = (module, file) => { module.exports = file; };
    return {...load('../src/cityPhotos'), ...load('../src/sightPhotos'), ...load('../src/regionMedia'),
      ...load('../src/routeCover')};
  } finally {
    extensions.forEach((ext, i) => {
      if (previous[i]) load.extensions[ext] = previous[i];
      else delete load.extensions[ext];
    });
  }
}

// These Discover cities have a regional stop and a short English guide, but
// no single-city planner. Pair that stop with a translation of browseCities.
const shortGuides = {
  Yangshuo: [1, '清早沿遇龙河骑行，再去兴坪看漓江。出发前确认末班回程车。'],
  Haikou: [1, '一天可逛骑楼老街和海边。早市尝尝海南小吃，再坐环岛列车南下。'],
  Zhengzhou: [1, '河南博物院和二七广场可放在同一天。少林寺另留一天，山景区和博物馆需分别预约。'],
  Yichang: [2, '可住在江边，先确认游船从市区还是更上游的码头出发。部分航线的下船码头不同。'],
  Changchun: [2, '上午参观伪满皇宫，下午去南湖公园。给安检留时间，先查周一开放安排。'],
  Wuyuan: [1, '选一片相邻村落，避免整天在县里来回赶路。花季早点出发，避开旅行团。'],
  Dalian: [1, '上午走一段滨海路，中午去市中心吃海鲜。海边步道较空旷，先选好离开步道的位置。'],
  Qufu: [1, '孔庙和孔府一起逛，再留时间去北面的孔林。分别确认各处停止入场的时间。'],
  Leshan: [2, '看大佛可以走临崖栈道，也可以坐船。之后进城尝尝甜皮鸭。'],
  Ningbo: [2, '逛完天一阁，去老外滩散步。城外寺庙另留半天，先查回程交通。'],
  Tainan: [1, '步行串起市中心的寺庙和小吃店，下午坐公交去安平。小型博物馆先查闭馆日。'],
};

const sights = new Map(places.map(place => [place.id, place]));
function dayPlan(trip, zh) {
  const city = id => zh ? cities[id].chinese : cities[id].name;
  const stages = zh ? {arrival:'抵达', departure:'离开', explore:'自由活动', rail:'换城'}
    : {arrival:'Arrival', departure:'Departure', explore:'Free time', rail:'Transfer'};
  return trip.days.map(day => {
    const stops = day.stops.map(id => {
      const name = sightTitle(sights.get(id).name);
      return zh ? toChinese(name) : name;
    });
    if (!stops.length || day.kind !== 'explore') stops.unshift(stages[day.kind]);
    const from = day.rail ? city(day.rail.from) + ' → ' : '';
    return [from + city(day.city), stops.join(' · ')];
  });
}

function regionalFacts(region, zh) {
  const food = region.signatureFood.split(' · ');
  return zh ? [['旅行季节', toChinese(region.bestSeason)], ['当地风味', food[1]], ['出行提示', toChinese(region.travelTip)]]
    : [['When to go', region.bestSeason], ['Local food', food[0]], ['Travel tip', region.travelTip]];
}

export function publicGuides(media = guideMedia()) {
  const guides = [];
  function add(kind, id, file, credit, localise) {
    const path = kind + '/' + id;
    if (!/^[a-z0-9-]+$/.test(id) || !file || !credit?.author?.trim() ||
        !/^https:\/\//.test(credit.original) || !/^https:\/\//.test(credit.terms) ||
        !/^(?:CC BY(?:-SA)? [234]\.\d|CC0|Public domain|Unsplash)$/.test(credit.license))
      throw Error('Missing or unrecognised photo credit for ' + path);
    guides.push({path, file, credit, en:localise(false), zh:localise(true)});
  }
  for (const city of Object.values(cities)) {
    const {id, name, chinese, stay, bestSeason, transport, food, summary} = city;
    const trip = buildTrip(defaultPreferences(parseInt(stay, 10), [id]), places);
    add('city', id, media.cityPhotos[id], media.photoCredits.find(p => p.city === id), zh => ({
      title:zh ? chinese : name, description:zh ? toChinese(summary) : summary,
      alt:zh ? chinese : name, app:'city/' + id, days:dayPlan(trip, zh),
      facts:zh ? [['旅行季节', toChinese(bestSeason)], ['市内交通', toChinese(transport)], ['当地风味', toChinese(food)]]
        : [['When to go', bestSeason], ['Getting around', transport], ['Local food', food]],
    }));
  }
  for (const template of templates) {
    const {trip, cover} = previewRoute(template, places);
    const subject = media.routeSubject(template, cover);
    const hasPhoto = subject && media.sightPhoto(subject);
    const city = cities[template.cities[0]];
    const credit = hasPhoto ? media.sightAttribution(subject) : media.photoCredits.find(p => p.city === city.id);
    const id = routeId(template), alt = hasPhoto ? sightTitle(subject.name) : city.name;
    add('route', id, media.routeCover(template, cover), credit, zh => {
      const {forWhom, length, watch} = guideCopy(template, zh);
      return {
        title:zh ? toChinese(template.name) : template.name,
        description:zh ? toChinese(template.description) : template.description,
        alt:zh ? toChinese(alt) : alt, app:'route/' + id, days:dayPlan(trip, zh),
        facts:zh ? [['适合谁', forWhom], ['天数安排', length], ['出行提示', watch]]
          : [['Who it suits', forWhom], ['How long to stay', length], ['Travel tip', watch]],
      };
    });
  }
  function regional(kind, id, stop, localise) {
    const photo = media.images[stop.key];
    add(kind, id, photo.source, {author:photo.artist, original:photo.url, license:photo.license, terms:photo.terms},
      zh => ({...localise(zh), alt:visitName(stop, zh ? 'zh' : 'en')}));
  }
  for (const region of regions) {
    const {id} = region, guide = regionalGuide(id), {data, stops} = guide;
    const plan = recommendedPlan(id), days = regionalDays(plan);
    const photoStop = plan.order.map(i => stops[i]).find(stop => media.images[stop.key]);
    if (!photoStop) throw Error('No credited regional cover for ' + id);
    regional('journey', id, photoStop, zh => ({
      title:zh ? data.titleZh : data.title, description:zh ? data.ideaZh : data.idea,
      app:'journey/' + id, facts:regionalFacts(region, zh),
      days:days.map(day => [dayLabel(guide, day, zh ? 'zh' : 'en')]),
    }));
  }
  for (const name of new Set([...Object.keys(browseCities), ...regions.flatMap(r => r.cities)])) {
    const {city, region} = resolveCity(name);
    if (city) continue;
    const [index, translation] = shortGuides[name];
    const stop = regionalGuide(region.id).stops[index];
    regional('city', name.toLowerCase(), stop, zh => ({
      title:zh ? toChinese(name) : name, description:zh ? translation : browseCities[name],
      app:'city/' + encodeURIComponent(name), area:zh ? region.chinese : region.name,
      facts:regionalFacts(region, zh), days:[[visitName(stop, zh ? 'zh' : 'en'), zh ? stop.zh : stop.en]],
    }));
  }
  return guides;
}
