// Run after the first covers. Safari signals a Home Screen install on the
// first standalone launch. Chrome also signals it from the installing tab.
if ('serviceWorker' in navigator) {
  const url = new URL('offline-worker.js', document.currentScript.src);
  const worker = Promise.resolve(window.atlasPhotos)
    .then(() => navigator.serviceWorker.register(url, {updateViaCache:'none'}))
    .then(() => navigator.serviceWorker.ready)
    .catch(() => undefined);
  const prepare = () => worker.then(registration => registration?.active?.postMessage({type:'atlas:languages'}));
  window.addEventListener('appinstalled', prepare);
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches ||
      document.documentElement.lang === 'zh-CN') {
    void prepare();
    navigator.serviceWorker.addEventListener('controllerchange', prepare);
  }
}
