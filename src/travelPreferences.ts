import type {Dish, Place} from './catalog';
import type {Day, Preferences} from './planner';

export const foodNeeds = ['halal', 'vegetarian', 'allergies', 'noSpice'] as const;
export type FoodNeed = typeof foodNeeds[number];
export type DefaultField = 'party' | 'pace' | 'budget' | 'arrival' | 'departure';

// Device-only answers. Missing fields preserve itineraries created before the guided planner.
export type TravelAnswers = {
  childAges?: (number | null)[]; // null means age unknown
  seniors?: number;
  mobility?: 'wheelchair' | 'limited';
  foodNeeds?: FoodNeed[];
  startTime?: string;
  arrivalTime?: string;
  departureTime?: string;
  arrivalPoint?: string;
  departurePoint?: string;
  hotel?: 'Value' | 'Comfort' | 'Premium';
  flexible?: boolean;
  month?: string;
  defaults?: DefaultField[];
};

export function validAnswers(p: Partial<Preferences>) {
  const ages = p.childAges, seniors = p.seniors;
  const clock = (time: unknown) => typeof time === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time);
  return (ages === undefined || Array.isArray(ages) && ages.every(n => n === null || Number.isInteger(n) && n >= 0 && n < 18))
    && (seniors === undefined || Number.isInteger(seniors) && seniors >= 0)
    && (ages?.length ?? 0) + (seniors ?? 0) <= (p.people ?? 1)
    && (p.mobility === undefined || p.mobility === 'wheelchair' || p.mobility === 'limited')
    && (p.foodNeeds === undefined || Array.isArray(p.foodNeeds) && p.foodNeeds.every(n => foodNeeds.includes(n)))
    && (p.hotel === undefined || ['Value','Comfort','Premium'].includes(p.hotel))
    && (p.startTime === undefined || clock(p.startTime) && p.startTime >= '06:00' && p.startTime <= '12:00')
    && [p.arrivalTime,p.departureTime].every(v => v === undefined || clock(v))
    && [p.arrivalPoint,p.departurePoint].every(v => v === undefined || typeof v === 'string' && v.length <= 80)
    && (p.flexible === undefined || typeof p.flexible === 'boolean')
    && (p.month === undefined || typeof p.month === 'string' && /^\d{4}-(?:0[1-9]|1[0-2])$/.test(p.month))
    && (p.defaults === undefined || Array.isArray(p.defaults) && p.defaults.every(key =>
      ['party','pace','budget','arrival','departure'].includes(key)));
}

// Match the access notes in the guide. Missing notes do not guarantee step-free access.
export function suitableStop(place: Place, pref: Preferences) {
  if (!pref.mobility) return true;
  return !/\b(?:stairs?|staircases?|steps|steep climb|hill climb)\b|台阶|阶梯|楼梯/i.test(
    [place.note, place.insiderTip, place.bestTime, place.bookingTip].join(' '));
}

export function suitableDishes(dishes: Dish[], needs: FoodNeed[] = []) {
  // Never infer ingredients, cross-contact or certification from a dish name.
  return dishes.filter(dish => needs.every(need => need === 'noSpice' ? dish.spice === 'None'
    : need !== 'allergies' && dish.tags?.includes(need)));
}

const minutes = (time: string) => Number(time.slice(0,2)) * 60 + Number(time.slice(3));
function startMinute(day: Day, pref: Preferences) {
  const usual = pref.startTime ? minutes(pref.startTime) : (pref.pace === 'Relaxed' ? 10 : 9) * 60;
  if (day.date === pref.start && pref.arrivalTime) return Math.max(usual, minutes(pref.arrivalTime) + 90);
  if (!pref.startTime && day.kind === 'arrival') return 15 * 60;
  if (!pref.startTime && day.kind === 'departure') return 8 * 60;
  return usual;
}

export function activityTime(day: Day, pref: Preferences) {
  if (day.rail || !(pref.startTime || day.date === pref.start && pref.arrivalTime)) return;
  const start = startMinute(day,pref);
  if (start >= 20 * 60) return;
  return [Math.floor(start/60),start%60].map(n => String(n).padStart(2,'0')).join(':');
}

export function visitWindow(day: Day, pref: Preferences) {
  if (!(pref.startTime || pref.arrivalTime || pref.departureTime) || day.rail) return Infinity;
  const departing = day.kind === 'departure' || pref.days === 1;
  const end = departing && pref.departureTime ? minutes(pref.departureTime) - 120 : 20 * 60;
  return Math.min(end, 20 * 60) - startMinute(day, pref);
}

export function shortDays(pref: TravelAnswers) {
  return !!(pref.seniors || pref.mobility || pref.childAges?.some(age => age !== null && age < 7));
}
