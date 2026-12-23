import { places } from './catalog';
import { buildTrip, itineraryPlace, templatePreferences, tripRoute, type RouteTemplate } from './planner';

export function routeSummary(template: RouteTemplate, catalog = places, start?: string) {
  const preferences = templatePreferences(template);
  if (start) preferences.start = start;
  const { days } = buildTrip(preferences, catalog);
  const byId = new Map(catalog.map(place => [place.id, place]));
  const visits = days.flatMap(day => day.stops.map(id => itineraryPlace(byId.get(id)!)));
  const legs = days.flatMap(day => day.rail ? [day.rail] : []);
  return {
    visits,
    legs,
    start: preferences.start,
    route: tripRoute(preferences),
    pace: preferences.pace,
    transfers: legs.length,
    longTransfers: legs.filter(leg => leg.long).length,
    fullDays: days.filter(day => day.kind === 'explore').length,
    reservations: visits.filter(place => place.reservation).length,
    hours: Math.round(visits.reduce((sum, place) => sum + place.minutes, 0) / 60),
  };
}
