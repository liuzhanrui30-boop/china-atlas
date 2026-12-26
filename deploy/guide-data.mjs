import {exampleRows,outingSchedule} from '../src/outingSchedule.ts';
import {connectionLinks} from '../src/outingTransport.ts';
import {outingDaysNeeded,shortStay,travelLabel} from '../src/outingPlan.ts';
import {createRequire} from 'node:module';
import {cities, places} from '../src/catalog.ts';
import {resolveCity} from '../src/cityLookup.ts';
import {localOnly, originalFirst} from '../src/guideCovers.ts';
import {toChinese} from '../src/language.ts';
import notices from '../src/notices.json' with {type:'json'};
import {buildTrip, defaultPreferences, nextDate, openOn, templatePreferences, templates} from '../src/planner.ts';
import {regionalClosure} from '../src/regionAccess.ts';
import {dayLabel, defaultRegionPlan, placeNames, regionalDays, regionalGuide, visitName} from '../src/regionPlan.ts';
import {browseCities, regions} from '../src/regions.ts';
import {guideCopy, scheduledCover, routeId} from '../src/routeGuide.ts';
import {sightTitle} from '../src/sightTitle.ts';
import {gapText,signatureAdvice} from '../src/signatureAdvice.ts';
import {centers} from '../src/weatherCities.ts';
import {connectGuides} from './guide-directory.mjs';

// A Wednesday between New Year and Spring Festival keeps the winter stops
// in season and avoids losing signature sights to weekly closures. Never print it.
export const guideStart = '2027-01-13';

export function guidePlans(records = notices) {
  // Undated examples omit only whole-place closures lasting at least four
  // weeks (inclusive) or with no end date, on the affected visit days.
  const closures = records.filter(n => n.closed && (!n.until || n.until >= nextDate(n.from, 27)));
  const closed = (id, date) => closures.some(n => n.id === id && n.from <= date && (!n.until || date <= n.until));
  const isOpen = (place, date) => openOn(place, date, closed);
  const trip = preferences => buildTrip(preferences, places, undefined, [], [], isOpen);
  return {
    advice: (plan, zh) => signatureAdvice(plan, places, isOpen).map(gap => {
      const {message, action} = gapText(gap, zh, zh ? toChinese : name => name);
      if(!action)return message;
      return zh ? message+action+'。' : message+' '+action+'.';
    }),
    place: p => buildTrip(defaultPreferences(outingDaysNeeded(p), [p.city], guideStart), places, p.id, [], [], isOpen),
    city: ({id, stay}) => trip(defaultPreferences(parseInt(stay, 10), [id], guideStart)),
    route: template => trip(templatePreferences(template, guideStart)),
    region: id => defaultRegionPlan(id, guideStart, undefined, (key, date) => regionalClosure(key, date, closed)),
  };
}

// Use the same asset identities for the offline index, original photos and credits.
// Outside Metro, require returns the local filename instead of an asset number.
export function guideMedia() {
  const load = createRequire(import.meta.url);
  const extensions = ['.jpg', '.png', '.mp4'];
  const previous = extensions.map(ext => load.extensions[ext]);
  try {
    for (const ext of extensions) load.extensions[ext] = (module, file) => { module.exports = file; };
    // Keep gallery order and the same sight exceptions as DiscoverPhoto.
    const gallery = new Map();
    for (const photo of load('../src/guidePhotoAssets').guidePhotos) {
      const keys = ['city/' + photo.city];
      if (photo.sightId && !originalFirst.has(photo.sightId) && !localOnly.has(photo.sightId))
        keys.push('place/' + photo.sightId);
      for (const key of keys) if (!gallery.has(key)) gallery.set(key, {file:photo.image(), credit:photo});
    }
    return {gallery, ...load('../src/cityPhotos'), ...load('../src/sightPhotos'), ...load('../src/regionMedia'),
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
const destinations = [...new Set([...Object.keys(browseCities), ...regions.flatMap(r => r.cities)])];
const cityId = name => resolveCity(name).city?.id ?? name.toLowerCase();

// A day trip can leave its overnight city. Include destinations named in
// scheduled sight addresses (for example, Yangshuo County and Dali City).
function routeCities(trip) {
  const ids = new Set();
  for (const day of trip.days) {
    if (day.rail) ids.add(day.rail.from);
    ids.add(day.city);
    for (const stop of day.stops) {
      const {address} = sights.get(stop);
      for (const name of destinations) {
        const zh = toChinese(name);
        if (address?.includes(zh + '市') || address?.includes(zh + '县')) ids.add(cityId(name));
      }
    }
  }
  return [...ids];
}

function dayPlan(trip, zh) {
  const city = id => zh ? cities[id].chinese : cities[id].name;
  const stages = zh ? {arrival:'抵达', departure:'离开', explore:'自由活动', rail:'换城'}
    : {arrival:'Arrival', departure:'Departure', explore:'Free time', rail:'Transfer'};
  return trip.days.map(day => {
    const stops = day.stops.map(id => {
      // Its English name starts with Sunday. A numbered day cannot promise that.
      if (id === 'kg-livestock') return zh ? '牛羊巴扎（请先确认开市日）' : 'Livestock market (check market day)';
      const name = sightTitle(sights.get(id).name);
      return zh ? toChinese(name) : name;
    });
    // Rail days start with travel to day.city. All their sights are there.
    if (day.kind === 'departure') stops.push(stages.departure);
    else if (!stops.length || day.kind !== 'explore') stops.unshift(stages[day.kind]);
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
  const plans = guidePlans();
  function add(kind, id, file, credit, localise, details) {
    const path = kind + '/' + id;
    if (!/^[a-z0-9-]+$/.test(id) || !file || !credit?.author?.trim() ||
        !/^https:\/\//.test(credit.original) || !/^https:\/\//.test(credit.terms) ||
        !/^(?:CC BY(?:-SA)? [234]\.\d|CC BY 3\.0 PL|CC0|Public domain|Unsplash)$/.test(credit.license))
      throw Error('Missing or unrecognised photo credit for ' + path);
    const content = zh => {
      const data = localise(zh);
      return {...data, alt:(zh ? credit.captionZh : credit.captionEn) ?? data.alt};
    };
    guides.push({path, file, credit, en:content(false), zh:content(true), ...details});
  }
  for (const city of Object.values(cities)) {
    const {id, name, chinese, bestSeason, transport, food, summary} = city;
    const trip = plans.city(city);
    const photo = media.gallery.get('city/' + id);
    add('city', id, photo?.file, photo?.credit, zh => ({
      title:zh ? chinese : name, description:zh ? toChinese(summary) : summary,
      alt:zh ? chinese : name, app:'city/' + id, days:dayPlan(trip, zh), advice:plans.advice(trip, zh),
      facts:zh ? [['旅行季节', toChinese(bestSeason)], ['市内交通', toChinese(transport)], ['当地风味', toChinese(food)]]
        : [['When to go', bestSeason], ['Getting around', transport], ['Local food', food]],
    }), {point:centers[id]});
  }
  for (const template of templates) {
    const trip = plans.route(template), cover = scheduledCover(template, trip);
    const subject = media.routeSubject(template, cover);
    const hasPhoto = subject && media.sightPhoto(subject);
    const city = cities[template.cities[0]];
    const photo = media.gallery.get(subject ? 'place/' + subject.id : 'city/' + city.id);
    const credit = photo ? photo.credit : hasPhoto ? media.sightAttribution(subject) : media.photoCredits.find(p => p.city === city.id);
    const id = routeId(template), alt = hasPhoto ? sightTitle(subject.name) : city.name;
    add('route', id, photo ? photo.file : media.routeCover(template, cover), credit, zh => {
      const {forWhom, length, watch} = guideCopy(template, zh);
      return {
        title:zh ? toChinese(template.name) : template.name,
        description:zh ? toChinese(template.description) : template.description,
        alt:zh ? toChinese(alt) : alt, app:'route/' + id, days:dayPlan(trip, zh), advice:plans.advice(trip, zh),
        facts:zh ? [['适合谁', forWhom], ['天数安排', length], ['出行提示', watch]]
          : [['Who it suits', forWhom], ['How long to stay', length], ['Travel tip', watch]],
      };
    }, {visits:routeCities(trip)});
  }
  function regional(kind, id, stop, localise, details) {
    const photo = media.images[stop.key];
    add(kind, id, photo.source, {author:photo.artist, original:photo.url, license:photo.license, terms:photo.terms},
      zh => ({...localise(zh), alt:visitName(stop, zh ? 'zh' : 'en')}), details);
  }
  for (const region of regions) {
    const {id} = region, guide = regionalGuide(id), {data, stops} = guide;
    const plan = plans.region(id), days = regionalDays(plan);
    // Match the recommended itinerary header in RegionalJourney.
    const cover = id === 'bj' && plan.order.includes(2) ? 2 : plan.order.includes(0) ? 0 : plan.order[0];
    const photoStop = stops[cover];
    if (!media.images[photoStop.key]) throw Error('No credited regional cover for ' + id);
    const visits = new Set();
    for (const i of plan.order) {
      const names = [data.bases[stops[i].base].en, ...placeNames(stops[i])];
      for (const name of region.cities) if (names.some(label => label.includes(name))) visits.add(cityId(name));
    }
    regional('journey', id, photoStop, zh => ({
      title:zh ? data.titleZh : data.title, description:zh ? data.ideaZh : data.idea,
      app:'journey/' + id, facts:regionalFacts(region, zh),
      days:days.map(day => [dayLabel(guide, day, zh ? 'zh' : 'en')]),
    }), {visits:[...visits], region:{en:region.name, zh:region.chinese}, areaCities:region.cities.map(cityId)});
  }
  for (const name of destinations) {
    const {city, region} = resolveCity(name);
    if (city) continue;
    const [index, translation] = shortGuides[name];
    const stop = regionalGuide(region.id).stops[index];
    regional('city', name.toLowerCase(), stop, zh => ({
      title:zh ? toChinese(name) : name, description:zh ? translation : browseCities[name],
      app:'city/' + encodeURIComponent(name), area:zh ? region.chinese : region.name,
      facts:regionalFacts(region, zh), days:[[visitName(stop, zh ? 'zh' : 'en'), zh ? stop.zh : stop.en]],
    }), {point:[stop.location.lat, stop.location.lon]});
  }
  // Use the app's pinned itinerary for sight guides. Only longer stays
  // omit arrival and departure days in the planning base.
  const load = createRequire(import.meta.url);
  for (const p of places.filter(p => p.outing)) {
    const trip = plans.place(p), path = 'place/' + p.id;
    const walk = load('../src/sightGuides/' + p.city + '.json').find(w => w.id === p.id);
    const content = zh => {
      const tr = zh ? toChinese : value => value, i = Number(zh);
      const title = zh ? tr(p.name) : p.id === 'mount-qingcheng' ? 'Mount Qingcheng (front)' : p.name;
      const schedule=outingSchedule(trip,places,zh?'zh':'en',shortStay(p));
      const days = trip.days.flatMap((d, j) => {
        const travel = travelLabel(trip.days, j, zh);
        if (!schedule[j] || !shortStay(p) && !travel && !d.stops.includes(p.id)) return [];
        const rows=exampleRows(schedule[j],zh?'zh':'en');
        if (d.stops.includes(p.id)) rows.push(walk.steps.map(s=>s.name[i]).join(' · '));
        const edge=d.kind==='arrival'?(zh?'抵达':'Arrival'):(zh?'离程':'Departure');
        return [[d.stops.includes(p.id)?title:travel??edge+' · '+tr(cities[p.city].name),rows.join('\n')]];
      });
      if (!days.length) days.push([title,zh ? '此行程日期无法安排。请先核实开放日期。' : 'Unavailable on the sample dates. Check reopening before planning.']);
      const base = cities[p.city];
      const advice = [tr(p.bestTime),tr(p.insiderTip)];
      if (p.id==='tiananmen-square'&&trip.days.some(d=>d.stops.includes(p.id)&&d.stops.includes('palace'))) {
        advice.unshift(zh ? '预约时段合适时，可同日游览故宫。请为安检留出时间。'
          : 'You can visit the Forbidden City on the same day if your time slots fit. Allow time for security.');
      }
      if (p.outing.stay) advice.unshift(zh ? '以'+base.chinese+'为行程基地，另订当地住宿，请核对往返班次。'
        : 'Plan from '+base.name+'. Book a separate stay and check both connections.');
      return {title, app:path, days, advice, description:walk.why[i],
        alt:zh ? title+' · 旅行插画' : title+' · travel illustration',
        facts:[[zh?'门票':'Admission',tr(p.ticketCny)],[zh?'开放时间':'Hours',tr(p.hours)],[zh?'预约与入场':'Booking and entry',tr(p.bookingTip)]],
        tips:[tr(p.note),walk.entry[i],walk.avoid[i],walk.children[i],walk.access[i],walk.photo[i]],
        transport:(connectionLinks[p.id]??[]).map(s=>({url:s.url,label:s.name[i]})),
        sources:[{url:p.url,label:zh?'官方信息':'Official information'},...(p.outing.links??[]).map(s=>({url:s.url,label:s.name[i]}))]};
    };
    const details = {baseCity:p.city, verified:p.verified};
    if (localOnly.has(p.id)) {
      guides.push({path, ...details, illustration:p.id, en:content(false), zh:content(true)});
    } else {
      const photo = media.gallery.get(path);
      add('place', p.id, photo?.file, photo?.credit, content, details);
    }
  }
  return connectGuides(guides);
}
