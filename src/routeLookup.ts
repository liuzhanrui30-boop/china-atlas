import {templates, type RouteTemplate} from './planner';
import ids from './routeIds.json';

// Links and bookmarks only need slugs. Keep the guide copy in the lazy pages.
export function routeId(template: RouteTemplate) { return ids[template.cover as keyof typeof ids]; }
export function findRoute(slug: string) { return templates.find(item => routeId(item) === slug); }
