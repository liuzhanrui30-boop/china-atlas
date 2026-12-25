import {routeAliases} from './routeLookup';
import {sightTitle} from './sightTitle';
import {cities, cityIds, type Place} from './catalog';
import {diningGuide} from './diningGuide';
import {fieldNotes} from './fieldNotes';
import {citySections, hubs, placeSections, regionSections, sectionRows, type CitySection, type PlaceSection, type RegionSection} from './guideSections';
import {toChinese} from './language';
import {knowHow} from './knowHow';
import {knowIndex, type KnowId} from './knowHowIndex';
import {templates} from './planner';
import {isRegionId, regionalGuide} from './regionPlan';
import {regionIdeas} from './regional';
import {browseCities, regions} from './regions';
import {guideCopy, routeId} from './routeGuide';
import type {AppRoute} from './router';
import {searchText, searchWords, spellingMatch} from './searchWords';
import {normalize, sightAliases} from './sightNames';
import {tools, type ToolId} from './toolDirectory';
import type {IconName} from './ui';
import {destination, visit} from './visit';

export type GuideLink = {
  route: AppRoute; citySection?: CitySection; placeSection?: PlaceSection; regionSection?: RegionSection;
  regionPick?: number; directory?: boolean; tool?: ToolId;
};
export type LibraryLink = 'cities' | 'recent' | 'favorites' | 'transfer' | 'credits' | 'account';
type Target = GuideLink | {article: KnowId} | {tripOptions: true} | {library: LibraryLink};
type Entry = {title: string; chinese?: string; name: string; icon: IconName; target: Target; names: string[]; terms: string[]};
type Text = string | undefined;
const keys = (values: Text[]) => [...new Set(values.flatMap(s => s ? [normalize(s), normalize(toChinese(s))] : []))];

// Built inside the lazy search page. Index the same copy that appears in each
// detail view, including downloaded venue updates. Keep private trip data out.
export function guideIndex(catalog: Place[]) {
  const entries: Entry[] = [];
  const add = (title: string, name: string, icon: IconName, target: Target, fields: Text[] = [], aliases: Text[] = [], chinese?: string) =>
    entries.push({title, chinese, name, icon, target, names: keys([name, ...aliases]), terms: keys([title, ...fields])});
  for (const key of cityIds) {
    const city = cities[key], places = catalog.filter(place => place.city === key);
    const notes = fieldNotes[key], dining = diningGuide[key];
    const facts = {
      Places: [notes.en, notes.zh, 'One full day', '一日游', ...places.map(p => p.name)],
      Food: [city.food, dining.name, dining.zh, dining.area, dining.address, ...city.dishes?.flatMap(d => [d.name, d.chinese, d.description]) ?? []],
      Stay: ['Hotels', '酒店', ...city.hotels.flatMap(h => [h.example, h.area, h.detail])],
      Transit: [city.transport, city.airport, hubs[key], 'Transit', 'Airport', '机场'],
      Areas: places.map(p => p.zone),
      Tips: [city.summary, city.subtitle, city.bestSeason, city.stay, 'Insider tips', 'Routes through this city', ...city.insiderTips ?? [], ...city.vibe ?? []],
      Photos: ['Travel journals'],
    };
    for (const {key: section, title, icon} of sectionRows(citySections)) {
      if (section === 'Areas' && !facts.Areas.some(Boolean)) continue;
      add(title, city.name, icon, section === 'Photos' ? {route: {name: 'journals', city: city.name}} :
        {route: {name: 'city', key}, citySection: section}, facts[section], [city.chinese]);
    }
  }
  for (const place of catalog) {
    const facts = {
      Visit: [place.note, place.insiderTip, place.bestTime, 'Photo credits', 'Photos'],
      Tickets: [place.bookingTip, place.reservation, place.price, place.ticketCny, place.hours, 'Hours', '开放时间'],
      Directions: [place.address, destination(place.id, place.address), 'Navigate', 'Match your ticket'],
      Driver: [place.address, 'Taxi', 'Show to driver'], Notes: [place.zone, 'Nearby', 'Report outdated information'],
    };
    for (const {key, title, icon} of sectionRows(placeSections)) {
      add(title, sightTitle(place.name), icon, {route: {name: 'place', id: place.id}, placeSection: key}, facts[key], [place.name,...sightAliases(place.id)]);
    }
  }
  for (const region of regions) {
    const route = {name: 'region', id: region.id} as const;
    const ideas = regionIdeas(region);
    const data = isRegionId(region.id) ? regionalGuide(region.id).data : undefined;
    const facts = {
      Picks: [ideas.advice, ideas.zh, 'Schedule my picks', 'Copy bilingual plan'],
      Cities: region.cities, Tips: [region.bestSeason, region.travelTip, region.signatureFood, region.description, region.stay, 'Signature food', 'Travel tip'],
    };
    for (const {key, title, icon} of sectionRows(regionSections))
      add(title, region.name, icon, {route, regionSection: key}, facts[key], [region.chinese]);
    ideas.choices.forEach((choice, regionPick) => {
      const info = visit(region.id, regionPick, choice.chinese);
      add(sightTitle(choice.name), region.name, 'pin', {route, regionPick}, [choice.name, choice.chinese, info.pin, info.en, info.zh]);
    });
    if (data) add(data.title, region.name, 'route', {route: {name: 'journey', id: region.id}},
      [data.titleZh, data.tip, data.tipZh, data.idea, data.ideaZh, data.travel, data.travelZh, data.gateway], [region.chinese], data.titleZh);
    for (const name of region.cities.filter(name => !Object.values(cities).some(c => c.name === name))) {
      add('Local tips', name, 'help', {route: {name: 'city', key: name}, citySection: 'Tips'}, [browseCities[name], ...region.highlights]);
      add('Top sights', name, 'landmark', {route: {name: 'city', key: name}, citySection: 'Places'});
      add('Where to stay', name, 'bed', {route: {name: 'city', key: name}, citySection: 'Stay'},
        data?.bases.flatMap(b => [b.area, b.areaZh]));
      add('Getting around', name, 'train', {route: {name: 'city', key: name}, citySection: 'Transit'}, [data?.travel, data?.travelZh, data?.gateway]);
      add('Photos', name, 'photo', {route: {name: 'city', key: name}, citySection: 'Photos'});
      add('Food', name, 'food', {route: {name: 'city', key: name}, citySection: 'Food'}, [region.signatureFood]);
    }
  }
  for (const template of templates) {
    add(template.name, 'Featured routes', 'route', {route: {name: 'route', id: routeId(template)}},
      [...routeAliases(template), template.description, ...template.cities.map(id => cities[id].name),
        ...Object.values(guideCopy(template, false)), ...Object.values(guideCopy(template, true))]);
  }
  add('See all cities', 'Discover', 'map', {library: 'cities'}, ['Cities']);
  add('Favourites', 'Account and settings', 'heart', {library: 'favorites'}, ['Favorites']);
  add('Recently viewed', 'Account and settings', 'time', {library: 'recent'});
  add('Transfer itinerary', 'Account and settings', 'switch', {library: 'transfer'});
  add('Privacy and credits', 'Account and settings', 'privacy', {library: 'credits'}, ['Photo credits']);
  add('Account and settings', 'China Atlas', 'account', {library: 'account'}, ['Help and feedback', 'Language', 'Appearance']);
  add('Plan a trip', 'Trips', 'calendar', {route: {name: 'plan'}}, ['Edit cities', 'Nights by city', 'Make it yours', 'Must-see', 'Travel dates']);
  add('Featured routes', 'Discover', 'route', {route: {name: 'routes'}}, ['Browse routes', 'Curated routes']);
  add('Trip options', 'Trips', 'trip', {tripOptions: true}, ['Trip budget', 'Reservations', '预订时间表', 'Trip map', 'Checklist',
    'Prepare', 'Share this itinerary', 'Spending', '旅行支出', 'Take your trip offline', 'Transfer itinerary', 'Offline copy', 'Bookings']);
  add('All tools', 'Toolkit', 'kit', {route: {name: 'toolkit'}, directory: true});
  for (const id of Object.keys(tools) as ToolId[]) {
    const [title, icon] = tools[id];
    add(title, 'Toolkit', icon, {route: {name: 'toolkit'}, directory: true, tool: id},
      id === 'phrases' ? ['Restroom', 'Metro', 'Taxi', 'Cash', '洗手间', '打车', '现金', '地铁'] : id === 'visa' ? ['Visa', '签证'] : []);
  }
  for (const [article, , icon, en, zh] of knowIndex) {
    const body = knowHow[article];
    add(en, 'Practical guides', icon as IconName, {article}, [zh, ...body.answer, ...body.steps.flat(), ...body.say?.flat() ?? []], [], zh);
  }
  return entries;
}

export function findSections(index: Entry[], query: string) {
  const {key:q,parts} = searchWords(query);
  if (!q || q.length < 2 && !/[\u3400-\u9fff]/.test(q)) return [];
  const words = searchText(query).split(/\s+/).map(normalize).filter(w => w.length > 1);
  const canCorrect = parts.length <= 6 && parts.some(word => /^[a-z]{5,}$/.test(word));
  return index.flatMap(entry => {
    const title = normalize(entry.title), zh = normalize(entry.chinese ?? toChinese(entry.title));
    const term = entry.names.find(name => name && q.includes(name));
    const rest = term ? q.replace(term, '') : q;
    const direct = rest === title || rest === zh || entry.terms.includes(rest) ||
      'tripOptions' in entry.target && entry.terms.some(value => value.includes(q));
    const score = q === title || q === zh ? 6 : direct && term ? 5 : direct ? 4 : term && !rest ? 3 :
      entry.terms.some(value => value.includes(rest)) ? (term ? 3 : 2) :
      words.length > 1 && words.every(word => [...entry.names, ...entry.terms].some(value => value.includes(word))) ? 1 :
      canCorrect && parts.every(word => entry.names.some(value=>value.includes(word)) || entry.terms.some(value=>value.includes(word)) ||
        spellingMatch(word,[entry.title,entry.name,...entry.names,...entry.terms])) ? .5 : 0;
    return score ? [{entry, score}] : [];
  }).sort((a, b) => b.score - a.score).map(hit => hit.entry);
}
