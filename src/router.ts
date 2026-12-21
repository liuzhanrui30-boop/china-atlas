export type PrimaryRoute = 'discover' | 'trips' | 'assistant' | 'toolkit';

export type AppRoute =
  | { name: PrimaryRoute | 'plan' }
  | { name: 'routes'; city?: string }
  | { name: 'region' | 'route' | 'place' | 'journey'; id: string }
  | { name: 'city'; key: string }
  | { name: 'journals'; city?: string };

export function encodeRoute(route: AppRoute): string {
  switch (route.name) {
    case 'discover': return '/';
    case 'city': return '/city/' + encodeURIComponent(route.key);
    case 'journey':
    case 'route':
    case 'region':
    case 'place': return '/' + route.name + '/' + encodeURIComponent(route.id);
    case 'routes':
    case 'journals': return '/' + route.name + (route.city ? '/' + encodeURIComponent(route.city) : '');
    default: return '/' + route.name;
  }
}

export function decodeRoute(pathname: string): AppRoute {
  const match = /^\/([^/]+)(?:\/([^/]+))?\/?$/.exec(pathname);
  if (!match) return { name: 'discover' };
  const [, name, segment] = match;
  if (!segment) {
    switch (name) {
      case 'trips': case 'assistant': case 'toolkit': case 'routes': case 'plan': case 'journals':
        return { name };
    }
  } else {
    try {
      const value = decodeURIComponent(segment);
      switch (name) {
        case 'region': case 'route': case 'place': case 'journey': return { name, id: value };
        case 'city': return { name, key: value };
        case 'routes': case 'journals': return { name, city: value };
      }
    } catch {
      return { name: 'discover' };
    }
  }
  return { name: 'discover' };
}

export function routeUrl(route: AppRoute, search = typeof location === 'undefined' ? '' : location.search): string {
  const invite = new URLSearchParams(search).get('invite');
  const query = invite === null ? '' : '?' + new URLSearchParams({ invite });
  return (process.env.EXPO_PUBLIC_PAGES_BASE ?? '') + encodeRoute(route) + query;
}
