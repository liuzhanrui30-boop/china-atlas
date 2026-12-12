const root = "/china-atlas/";
const prefix = "china-atlas-pages-china-atlas-";
const key = prefix + "83384f81967183d0";
const assets = new Set(["/china-atlas/_expo/static/js/web/index-befbd78eea3050786142b4a44fe93057.js","/china-atlas/assets/assets/beijing.12737202a812ac4c10a749d8e7987811.jpg","/china-atlas/assets/assets/cities/chengdu.b04db75aef86aff76b82f949771e37c1.jpg","/china-atlas/assets/assets/cities/chongqing.42e139ca2dbb2e6690049fe5093b9a5e.jpg","/china-atlas/assets/assets/cities/dunhuang.3abc520438495b6b92aafef36feb337c.jpg","/china-atlas/assets/assets/cities/guangzhou.527fd60511849a7787fa76fe51b83331.jpg","/china-atlas/assets/assets/cities/guilin.f3bdc83b605b68ca7edf3269ce7fb3b0.jpg","/china-atlas/assets/assets/cities/harbin.27ab84a35f9ba6c8d01cfbeea7326834.jpg","/china-atlas/assets/assets/cities/hongkong.75eaca3823be2155bfd9d54bfe8d114b.jpg","/china-atlas/assets/assets/cities/lijiang.d040167998580b5a04d8cdc1166b3a0e.jpg","/china-atlas/assets/assets/cities/nanjing.72257a7914d34f3a88af16e29d3e8a17.jpg","/china-atlas/assets/assets/cities/shenzhen.5f4df0c8634a0c827671d6538aca9388.jpg","/china-atlas/assets/assets/cities/suzhou.943b08d7fd668e39162466f4429f2b77.jpg","/china-atlas/assets/assets/cities/urumqi.31218c2b8875ae0aae0c0ba5c14f850c.jpg","/china-atlas/assets/assets/cities/xiamen.7f24f05372e4709ca626b40c6d7cfa64.jpg","/china-atlas/assets/assets/cities/zhangjiajie.2037d6d24247bc6f4e64b9eaad5fec25.jpg","/china-atlas/assets/assets/hangzhou-lake.b141cb0ba7689e8acf83157c54fb8a45.jpg","/china-atlas/assets/assets/shanghai.2ffed19611801d7cc62930ac10d8be4f.jpg","/china-atlas/assets/assets/temple-still.ef541363cfb0a47c302403e55ee08b75.jpg","/china-atlas/assets/assets/xian.68cbfc55e99af4bffe6040cb8fa51e1e.jpg","/china-atlas/favicon.ico"]);
self.addEventListener('install', event => event.waitUntil(caches.open(key).then(cache => cache.addAll([root, ...assets])).then(() => self.skipWaiting())));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(names => Promise.all(names.filter(name => name.startsWith(prefix) && name !== key).map(name => caches.delete(name)))).then(() => self.clients.claim())));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || event.request.method !== 'GET') return;
  if (event.request.mode === 'navigate' && url.pathname.startsWith(root)) {
    event.respondWith(fetch(event.request).catch(() => caches.open(key).then(cache => cache.match(root))));
  } else if (assets.has(url.pathname)) {
    event.respondWith(caches.open(key).then(async cache => (await cache.match(event.request)) ?? fetch(event.request)));
  }
});