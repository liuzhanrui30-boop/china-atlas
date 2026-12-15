import { z } from 'zod';
import { sightsInText, splitRequests } from './sightNames';
import { cities, cityIds, type Place } from './catalog';
import { budgets, defaultPreferences, interests, maxCities, minimumTripDays, paces, preferencesError, tripRoute } from './planner';
import type { TripPromptResult } from './tripPrompt';

const intent = z.strictObject({
  cities: z.array(z.enum(cityIds)).min(1).max(maxCities), days: z.number().int().min(1).max(30),
  roundTrip: z.boolean(), budget: z.enum(budgets), pace: z.enum(paces),
  interests: z.array(z.enum(interests)).max(interests.length),
  mustSee: z.array(z.string().min(1).max(80)).max(8),
});

export function validateIntent(value: unknown, text: string, catalog: Place[]): TripPromptResult & { pins: string[] } {
  const data = intent.parse(value);
  if (data.mustSee.some(id => !catalog.some(place => place.id === id && data.cities.includes(place.city)))) {
    throw Error('Unknown sight');
  }
  const preferences = defaultPreferences(data.days, data.cities);
  const notes: string[] = [];
  if (data.roundTrip) preferences.departure = preferences.arrival;
  preferences.interests = [...new Set(data.interests)];
  preferences.budget = data.budget;
  preferences.pace = data.pace;
  const start = text.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  if (start) preferences.start = start;
  preferences.days = Math.max(data.days, minimumTripDays(preferences));
  if (preferencesError(preferences)) throw Error('Invalid trip');
  if (preferences.days !== data.days) notes.push('The duration was adjusted to fit this route and the 30-day limit.');
  return { preferences, summary: tripRoute(preferences).map(city => cities[city].name).join(' → '),
    pins: [...new Set(data.mustSee)], notes };
}

export function requestedSights(prompt: string, catalog: Place[]) {
  return sightsInText(splitRequests(prompt).positive, catalog);
}
