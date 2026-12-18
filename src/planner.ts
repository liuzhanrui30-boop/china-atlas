import { cities, classicCities, cityIds, places, sources, type CityId, type Interest, type Place } from './catalog';
import { isShortRail, train, type Rail } from './rail';
import type { IconName } from './ui';
export { train, type Rail } from './rail';

export const interests: Interest[] = ['History', 'Food', 'Nature', 'Modern city'];
export const budgets = ['Value', 'Comfort', 'Premium'] as const;
export const paces = ['Relaxed', 'Balanced', 'Full'] as const;
export type Preferences = {
  people?: number;
  excluded?: string[];
  start: string;
  days: number;
  cities: CityId[];
  arrival: CityId;
  departure: CityId;
  budget: typeof budgets[number];
  pace: typeof paces[number];
  interests: Interest[];
};

export type CustomItem = { id: string; title: string; note?: string };
export type Day = { date: string; city: CityId; stops: string[]; kind: 'arrival' | 'explore' | 'rail' | 'departure'; rail?: Rail; custom?: CustomItem[];
  agent?: { hour: number; note?: string; startTime?: string; original: string[] } };
export type Trip = {
  costs?: { intercity:number; tickets:number; other:number };
  preferences: Preferences; days: Day[]; checked: string[]; stays?: Partial<Record<CityId, string>>;
  mustSee?: string[]; visited?: string[];
};

export function chinaDate(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function nextDate(start: string, days: number): string {
  const date = new Date(start + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function formatDate(date: string, long = false, language: 'en' | 'zh' = 'en'): string {
  const time = new Date(date + 'T00:00:00Z');
  const locale = language === 'zh' ? 'zh-CN' : 'en-US';
  const formatted = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC', weekday: long && language === 'en' ? 'long' : undefined, month: language === 'zh' ? 'long' : 'short', day: 'numeric',
  }).format(time);
  return long && language === 'zh'
    ? formatted + '（' + new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' }).format(time) + '）'
    : formatted;
}

export function formatDayTitle(index: number, date: string, language: 'en' | 'zh'): string {
  return (language === 'zh' ? `第 ${index + 1} 天` : `Day ${index + 1}`) + ' · ' + formatDate(date, true, language);
}

function validDate(date: string): boolean {
  const time = new Date(date + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(time.valueOf()) && time.toISOString().slice(0, 10) === date;
}

export function defaultPreferences(days = 7, selected: CityId[] = [...classicCities]): Preferences {
  return { start: nextDate(chinaDate(), 14), days, cities: [...selected], arrival: selected[0]!, departure: selected[selected.length - 1]!, budget: 'Comfort', pace: days === 10 ? 'Relaxed' : 'Balanced', interests: ['History', 'Food'] };
}

export function setCities(previous: Preferences, selected: CityId[]): Preferences {
  const arrival = selected.includes(previous.arrival) ? previous.arrival : selected[0]!;
  const possibleEnds = selected.filter(city => city !== arrival);
  const roundTrip = previous.cities.length > 1 && previous.arrival === previous.departure;
  const departure = roundTrip ? arrival : possibleEnds.includes(previous.departure) ? previous.departure : possibleEnds.at(-1) ?? arrival;
  return { ...previous, cities: selected, arrival, departure };
}

export function minimumDays(count: number, roundTrip = false): number {
  return count <= 1 ? 1 : count * 2 + (roundTrip ? 0 : 1);
}

export const maxCities = 6;

export function minimumTripDays(pref: Preferences): number {
  const roundTrip = pref.arrival === pref.departure;
  const route = tripRoute(pref);
  const allShort = route.slice(1).every((to, index) => isShortRail(route[index]!, to));
  return pref.cities.length > 1 && !roundTrip && allShort ? pref.cities.length * 2 : minimumDays(pref.cities.length, roundTrip);
}

export function preferencesError(pref: Preferences): string | undefined {
  if (pref.people!==undefined && (!Number.isInteger(pref.people) || pref.people<1 || pref.people>20)) return 'Choose between 1 and 20 travelers.';
  if (!validDate(pref.start)) return 'Enter a real date in YYYY-MM-DD format.';
  if (pref.start > '2100-12-01' || pref.start < '2000-01-01') return 'Pick a travel date between 2000 and 2100.';
  if (!pref.cities.length || new Set(pref.cities).size !== pref.cities.length || !pref.cities.every(city => cityIds.includes(city)) || !pref.cities.includes(pref.arrival) || !pref.cities.includes(pref.departure)) return 'Choose the cities where you arrive and depart.';
  if (pref.days < 1 || pref.days > 30 || !Number.isInteger(pref.days)) return 'Choose a trip of 1 to 30 days.';
  if (pref.cities.length > maxCities) return 'Choose up to 6 cities.';
  const minimum = minimumTripDays(pref);
  if (pref.days < minimum) return 'Allow at least ' + minimum + ' days for these cities, or remove a city.';
}

const highlights = new Set([
  'palace', 'great-wall', 'army', 'wall', 'bund', 'yuyuan', 'humble-garden', 'west-lake',
  'panda-base', 'hongyadong', 'li-river', 'wulingyuan', 'tianmen', 'jade-dragon',
  'canton-tower', 'shenzhen-bay', 'victoria-harbour', 'sun-yat-sen', 'gulangyu', 'ice-snow-world', 'mogao', 'tianchi',
]);
const spending = {Value:[250,450],Comfort:[450,900],Premium:[900,null]} as const;

export function dailyBudget(budget: Preferences['budget'], days = 1, people = 1, extra = 0) {
  const [low,high] = spending[budget];
  const format = (price:number) => (price*days*people+extra).toLocaleString('en-US');
  return '¥'+format(low)+(high?'–'+format(high):'+');
}

export function seasonFits(place: Place, date: string) {
  // Use the winter planning window from the bundled Harbin guide, never predict opening dates.
  return place.id !== 'ice-snow-world' || ['12', '01', '02'].includes(date.slice(5, 7));
}
export function openOn(place: Place, date: string) {
  return seasonFits(place, date) && place.closure !== new Date(date + 'T00:00:00Z').getUTCDay();
}

function dayCapacity(day: Day, pace: Preferences['pace']): number {
  if (day.rail) return day.rail.long ? 0 : 100;
  if (day.kind !== 'explore') return 110;
  return pace === 'Relaxed' ? 330 : pace === 'Full' ? 485 : 425;
}

function canAdd(place: Place, previous: Place[], capacity: number): boolean {
  if (!previous.length) return place.minutes <= (capacity >= 330 ? Math.max(capacity, 420) : capacity);
  if (place.minutes >= 330 || previous.some(item => item.minutes >= 330 || item.zone !== place.zone)) return false;
  return previous.reduce((total, item) => total + item.minutes + 25, place.minutes) <= capacity;
}

export function moveStop(trip: Trip, dayIndex: number, stopId: string, offset: -1 | 1): Trip {
  const day = trip.days[dayIndex];
  if (!day) return trip;
  const index = day.stops.indexOf(stopId);
  if (index < 0 || !day.stops[index + offset]) return trip;
  const stops = [...day.stops];
  [stops[index], stops[index + offset]] = [stops[index + offset]!, stops[index]!];
  return { ...trip, days: trip.days.map((item, position) => position === dayIndex ? { ...item, stops } : item) };
}

function stopLimit(day: Day, pace: Preferences['pace']) {
  return day.kind === 'explore' ? (pace === 'Full' ? 3 : 2) : 1;
}

export function buildTrip(pref: Preferences, catalog = places, priority?: string | readonly string[], reservedDays: number[] = [], reservedIds: string[] = []): Trip {
  const error = preferencesError(pref);
  if (error) throw new Error(error);
  const order = tripRoute(pref);
  const roundTrip = order.length > 1 && pref.arrival === pref.departure;
  const base = order.map((_, index) => order.length === 1 ? Math.min(2, pref.days) :
    roundTrip && (index === 0 || index === order.length - 1) ? 1 : 2);
  const orderByCity = order.map((_, index) => index).filter(index => !roundTrip || index !== order.length - 1)
    .sort((a, b) => cityIds.indexOf(order[a]!) - cityIds.indexOf(order[b]!));
  const extra = pref.days - base.reduce((total, length) => total + length, 0);
  const distribute = orderByCity.length === 3 ? [orderByCity[0]!, orderByCity[2]!, orderByCity[0]!, orderByCity[1]!, orderByCity[2]!] : orderByCity;
  for (let i = 0; i < extra; i++) {
    const index = distribute[i % distribute.length]!;
    base[index] = base[index]! + 1;
  }

  const days: Day[] = [];
  for (const [index, city] of order.entries()) {
    const previous = order[index - 1];
    const length = base[index]!;
    for (let offset = 0; offset < length; offset++) {
      const first = offset === 0;
      const last = index === order.length - 1 && offset === length - 1;
      days.push({
        date: nextDate(pref.start, days.length), city, stops: [],
        kind: pref.days === 1 ? 'explore' : last ? 'departure' : first ? previous ? 'rail' : 'arrival' : 'explore',
        rail: first && previous ? train(previous, city) : undefined,
      });
    }
  }

  const used = new Set<string>();
  const requested = new Set(typeof priority === 'string' ? [priority] : priority);
  const allowed = catalog.filter(place => !pref.excluded?.includes(place.id) && !reservedIds.includes(place.id));
  const automatic = days.filter((_, index) => !reservedDays.includes(index));
  const pinned = allowed.filter(place => requested.has(place.id)).map(place => ({
    place, options: automatic.filter(day => day.city === place.city && openOn(place, day.date)
      && canAdd(place, [], dayCapacity(day, pref.pace))),
  })).sort((first, second) => first.options.length - second.options.length || second.place.minutes - first.place.minutes);
  const byId = new Map(catalog.map(place => [place.id, place]));
  for (const { place, options } of pinned) {
    const day = options.sort((first, second) => first.stops.length - second.stops.length ||
      dayCapacity(first, pref.pace) - dayCapacity(second, pref.pace))
      .find(item => item.stops.length < stopLimit(item, pref.pace) &&
        canAdd(place, item.stops.map(id => byId.get(id)!), dayCapacity(item, pref.pace)));
    if (day) { day.stops.push(place.id); used.add(place.id); }
  }
  const fill = (day: Day) => {
    const capacity = dayCapacity(day, pref.pace);
    const maxStops = stopLimit(day, pref.pace);
    const candidates = allowed.filter(place => place.city === day.city && !used.has(place.id) && openOn(place, day.date));
    const score = (place: Place) => (highlights.has(place.id) ? 6 : 0)
      + (pref.interests.includes(place.interest) ? 4 : 0)
      + (pref.budget === 'Value' && place.free ? 4 : 0);
    candidates.sort((a, b) => score(b) - score(a));
    const selected = day.stops.map(id => byId.get(id)!);
    for (const place of candidates) {
      if (selected.length >= maxStops) break;
      if (!canAdd(place, selected, capacity)) continue;
      selected.push(place);
      used.add(place.id);
    }
    day.stops = selected.map(place => place.id);
  };
  automatic.filter(day => day.kind === 'explore').forEach(fill);
  automatic.filter(day => day.kind !== 'explore').forEach(fill);
  return { preferences: pref, days, checked: [], ...(requested.size ? { mustSee: [...requested] } : {}) };
}

export function tripRoute(pref: Preferences): CityId[] {
  if (pref.cities.length === 1) return [...pref.cities];
  return [pref.arrival, ...pref.cities.filter(city => city !== pref.arrival && city !== pref.departure), pref.departure];
}

// Preserve the user's cities and dates. Offer an explicit extension only if it solves every conflict.
export function resolvePins(pref: Preferences, pins: string[], catalog: Place[]) {
  if (!pins.length || preferencesError(pref)) return { missing: [] as string[] };
  function unresolved(days: number) {
    const built = buildTrip({ ...pref, days }, catalog, pins);
    const placed = new Set(built.days.flatMap(day => day.stops));
    return pins.filter(id => !placed.has(id));
  }
  const missing = unresolved(pref.days);
  if (missing.length) {
    for (let days = pref.days + 1; days <= Math.min(30, pref.days + 7); days++) {
      if (!unresolved(days).length) return { missing, suggestion: days };
    }
  }
  return { missing };
}

export function availableStopsForDay(trip: Trip, dayIndex: number, catalog = places) {
  const day = trip.days[dayIndex];
  if (!day) return [];
  const used = new Set(trip.days.flatMap(item => item.stops));
  const selected = catalog.filter(place => day.stops.includes(place.id));
  const pace = trip.preferences.pace;
  return catalog.filter(place => place.city === day.city && !used.has(place.id) && !trip.preferences.excluded?.includes(place.id))
    .map(place => ({ ...place, closed: !openOn(place, day.date),
      fits: day.stops.length < stopLimit(day, pace) && canAdd(place, selected, dayCapacity(day, pace)) }));
}

function updateDay(trip: Trip, dayIndex: number, day: Day): Trip {
  return { ...trip, days: trip.days.map((item, index) => index === dayIndex ? day : item) };
}

export function addStopToDay(trip: Trip, dayIndex: number, stopId: string, catalog = places): Trip {
  const day = trip.days[dayIndex];
  if (!day || !availableStopsForDay(trip, dayIndex, catalog).some(place => place.id === stopId && !place.closed && place.fits)) return trip;
  return updateDay(trip, dayIndex, { ...day, stops: [...day.stops, stopId] });
}

export function addCustomItemToDay(trip: Trip, dayIndex: number, title: string, note?: string): Trip {
  const day = trip.days[dayIndex];
  if (!day || !title.trim()) return trip;
  const id = 'note-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  return updateDay(trip, dayIndex, { ...day, custom: [...day.custom ?? [], { id, title: title.trim(), note: note?.trim() || undefined }] });
}

export function removeCustomItemFromDay(trip: Trip, dayIndex: number, customId: string): Trip {
  const day = trip.days[dayIndex];
  if (!day?.custom?.some(item => item.id === customId)) return trip;
  return updateDay(trip, dayIndex, { ...day, custom: day.custom.filter(item => item.id !== customId) });
}

export function replacements(trip: Trip, dayIndex: number, stopId: string, catalog = places): Place[] {
  const day = trip.days[dayIndex];
  if (!day || !day.stops.includes(stopId)) return [];
  const used = new Set(trip.days.flatMap(item => item.stops));
  const remaining = day.stops.filter(id => id !== stopId).flatMap(id => catalog.filter(place => place.id === id));
  return catalog.filter(place => place.city === day.city && !used.has(place.id) && !trip.preferences.excluded?.includes(place.id) &&
    openOn(place, day.date) && canAdd(place, remaining, dayCapacity(day, trip.preferences.pace)));
}

export type TaskStage = '30d' | '7d' | 'before_flight' | 'arrival';
export type Task = { id: string; label: string; detail: string; url?: string; link?: string; stage?: TaskStage };
export const essentialTasks: Task[] = [
  { id: 'entry', stage: '30d', label: 'Check your entry requirements', detail: 'Use your passport nationality, purpose of travel, dates and route to look up current requirements. Check the official arrival-card guidance before departure.', url: sources.entry, link: 'National Immigration Administration' },
  { id: 'data', stage: '7d', label: 'Set up mobile data', detail: 'Ask your carrier about roaming or check that your unlocked phone supports your chosen eSIM. Save your itinerary and the Chinese address of your first hotel before leaving.', url: sources.essential, link: 'Official visitor guide' },
  { id: 'alipay', stage: '7d', label: 'Set up Alipay or WeChat Pay', detail: 'Install your preferred app, verify your account if prompted and check eligibility for linking your international card. Carry some RMB or another payment option in case a payment fails.', url: sources.essential, link: 'Official payment instructions' },
  { id: 'passport', stage: 'before_flight', label: 'Keep your original passport handy', detail: 'Use the same passport details on bookings and carry the original to rail stations, hotels and reserved attractions.' },
];

export function tripTasks(trip: Trip, catalog = places, language: 'en' | 'zh' = 'en'): Task[] {
  const arrival = cities[trip.preferences.arrival];
  const ticketed = new Set<string>();
  const includesHongKong = trip.preferences.cities.includes('hongkong');
  const hongKongOnly = includesHongKong && trip.preferences.cities.length === 1;
  const entryTasks: Task[] = includesHongKong ? [{
    stage: '30d', id: 'entry-hongkong', label: 'Hong Kong entry rules', url: sources.hongKongEntry,
    detail: 'Verify Hong Kong entry separately. If you return to mainland China, check the requirements for that crossing too.',
  }] : [];
  return [
    ...entryTasks,
    ...essentialTasks.filter(task => !hongKongOnly || task.id === 'passport' || task.id === 'data'),
    ...trip.preferences.cities.map((city): Task => ({
      stage: '30d',
      id: 'hotel-' + city, label: 'Book a hotel in ' + cities[city].name,
      detail: cities[city].hotels.map(hotel => hotel.area).join(' or ') + '. Confirm your dates, check-in instructions and cancellation terms with the property.',
      url: cities[city].hotels[0]?.url, link: 'View hotel example',
    })),
    ...trip.days.flatMap(day => day.rail ? [{
      stage: '7d' as const,
      id: 'rail-' + day.date, label: (day.rail.compareFlights ? 'Compare flights and trains to ' : 'Book the train to ') + cities[day.city].name,
      detail: formatDate(day.date, false, language) + ' · ' + (day.rail.compareFlights
        ? 'Compare direct flights for your dates. For rail, check transfers and both stations.'
        : day.rail.leaving + ' → ' + day.rail.arriving + ' · Search for the live train and confirm both stations on the ticket. Bring your original passport.'),
      url: sources.train, link: 'Open 12306 in English',
    }] : []),
    ...trip.days.flatMap(day => day.stops.flatMap(id => {
      const place = catalog.find(item => item.id === id);
      if (!place?.reservation || ticketed.has(id)) return [];
      ticketed.add(id);
      return [{ stage: '7d' as const, id: 'book-' + id, label: 'Check entry for ' + place.name, detail: formatDate(day.date, false, language) + ' · ' + place.reservation, url: place.url, link: 'Check visitor information' }];
    })),
    { id: 'airport-' + arrival.id, stage: 'arrival', label: 'Plan your arrival in ' + arrival.name, detail: arrival.airport, url: arrival.source, link: 'City visitor information' },
  ];
}
export const routeCategories = ['All', 'Classic', 'Nature', 'Food & City', 'Culture'] as const;
export type RouteTemplate = {
  cover: string;
  name: string; description: string; days: number; cities: readonly CityId[]; icon: IconName;
  category: Exclude<typeof routeCategories[number], 'All'>; roundTrip?: true;
  pace?: Preferences['pace']; interests?: Interest[];
};

export const templates: readonly RouteTemplate[] = [
  { days: 7, cover: 'palace', name: 'The first-timer’s classic', description: 'Imperial palaces, the Terracotta Army and the Bund.', icon: 'landmark', cities: classicCities, category: 'Classic' },
  { days: 6, cover: 'shantang', name: 'Gardens of Jiangnan', description: 'Canal lanes, classical gardens and West Lake.', icon: 'walk', cities: ['shanghai', 'suzhou', 'hangzhou'], roundTrip: true, category: 'Culture' },
  { days: 6, cover: 'panda-base', name: 'Pandas & 8D Chongqing', description: 'Panda mornings, riverside night views and Sichuan spice.', icon: 'pin', cities: ['chengdu', 'chongqing'], category: 'Food & City', interests: ['Nature', 'Food'] },
  { days: 7, cover: 'wulingyuan', name: 'Avatar Peaks & Karst Rivers', description: 'Sandstone pillars, river bends and Yangshuo villages.', icon: 'walk', cities: ['zhangjiajie', 'guilin'], category: 'Nature', interests: ['Nature'] },
  { days: 5, cover: 'bell', name: 'Two ancient capitals', description: 'Palace courtyards, old walls and Xi’an food lanes.', icon: 'landmark', cities: ['beijing', 'xian'], category: 'Culture' },
  { days: 6, cover: 'victoria-harbour', name: 'Greater Bay Food & Skyline', description: 'Dim sum, coastal walks and the Victoria Harbour ferry.', icon: 'train', cities: ['guangzhou', 'shenzhen', 'hongkong'], category: 'Food & City', interests: ['Food', 'Modern city'] },
  { days: 7, cover: 'crescent-lake', name: 'Ancient Silk Road', description: 'Imperial history, cave art and Xinjiang bazaars.', icon: 'landmark', cities: ['xian', 'dunhuang', 'urumqi'], category: 'Culture' },
  { days: 5, cover: 'jade-dragon', name: 'Yunnan Slow Mountains', description: 'Lijiang old towns, snowy peaks and time for a slower walk.', icon: 'walk', cities: ['lijiang'], category: 'Nature', pace: 'Relaxed', interests: ['Nature', 'History'] },
  { days: 7, cover: 'gulangyu', name: 'History, Canals & Coast', description: 'Shanghai lanes, Nanjing walls and Xiamen island walks.', icon: 'train', cities: ['shanghai', 'nanjing', 'xiamen'], category: 'Culture' },
  { days: 7, cover: 'saint-sophia', name: 'Winter Ice & Imperial North', description: 'Beijing’s palaces and Harbin’s seasonal ice sculptures.', icon: 'pin', cities: ['beijing', 'harbin'], category: 'Nature', interests: ['History', 'Nature'] },
  { days: 14, cover: 'li-river', name: 'Grand China Two-Week Loop', description: 'Five cities from Beijing’s hutongs to Shanghai’s Bund.', icon: 'globe', cities: ['beijing', 'xian', 'chengdu', 'guilin', 'shanghai'], roundTrip: true, category: 'Classic' },
  { days: 10, cover: 'yuyuan', name: 'China at an easy pace', description: 'Slower mornings and more time for local food and neighbourhoods.', icon: 'timer', cities: classicCities, category: 'Classic', pace: 'Relaxed' },
];

export function templatePreferences(template: RouteTemplate): Preferences {
  const preferences = defaultPreferences(template.days, [...template.cities]);
  if (template.roundTrip) preferences.departure = preferences.arrival;
  if (template.pace) preferences.pace = template.pace;
  if (template.interests) preferences.interests = [...template.interests];
  return preferences;
}
