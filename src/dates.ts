import { nextDate } from './planner';

export const lastArrival = '2100-12-01';

export function shiftMonth(value: string, step: number): string {
  const date = new Date(value.slice(0, 7) + '-01T00:00:00Z');
  date.setUTCMonth(date.getUTCMonth() + step);
  return date.toISOString().slice(0, 10);
}
export function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000);
}

export function monthGrid(value: string) {
  const first = shiftMonth(value, 0);
  const start = nextDate(first, -new Date(first+'T00:00:00Z').getUTCDay());
  return Array.from({length:42}, (_,i) => nextDate(start,i));
}

export {displayDate,tripRange} from './dateText';
