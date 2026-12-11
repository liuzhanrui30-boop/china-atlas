const root = "/china-atlas/";
const prefix = "china-atlas-pages-china-atlas-";
const key = prefix + "02be3180444ca7ce";
const assets = new Set(["/china-atlas/_expo/static/js/web/index-1183dc206b49f7013a245194c37a5597.js","/china-atlas/assets/assets/beijing.12737202a812ac4c10a749d8e7987811.jpg","/china-atlas/assets/assets/hangzhou-lake.b141cb0ba7689e8acf83157c54fb8a45.jpg","/china-atlas/assets/assets/shanghai.2ffed19611801d7cc62930ac10d8be4f.jpg","/china-atlas/assets/assets/temple-still.ef541363cfb0a47c302403e55ee08b75.jpg","/china-atlas/assets/assets/xian.68cbfc55e99af4bffe6040cb8fa51e1e.jpg","/china-atlas/favicon.ico"]);
self.addEventListener('install', event => event.waitUntil(caches.open(key).then(cache => cache.addAll([root, ...assets])).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => name.startsWith(prefix) && name !== key).map(name => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && url.pathname === root) {
    event.respondWith(fetch(event.request).catch(() => caches.open(key).then(cache => cache.match(root))));
  } else if (assets.has(url.pathname)) {
    event.respondWith(caches.open(key).then(async cache => (await cache.match(event.request)) ?? fetch(event.request)));
  }
});