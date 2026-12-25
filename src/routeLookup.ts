import {templates, type RouteTemplate} from './planner';
import ids from './routeIds.json';

// Links and bookmarks only need slugs. Keep the guide copy in the lazy pages.
// Old names are search aliases only. Bookmarks and shared links use the cover slug.
export const routeAliases=(template:RouteTemplate)=>template.cover==='palace'?['The first-timer’s classic','初访中国经典线']:[];
export function routeId(template: RouteTemplate) { return ids[template.cover as keyof typeof ids]; }
export function findRoute(slug: string) { return templates.find(item => routeId(item) === slug); }
