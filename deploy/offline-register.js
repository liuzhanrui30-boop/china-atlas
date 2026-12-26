// The current screen gets the line first. Register only after its actual
// content has mounted, the covers have settled and screen imports are quiet.
if ('serviceWorker' in navigator) {
  const url = new URL('offline-worker.js', document.currentScript.src);
  let loading=0, registration, quiet;
  function signal(){
    try{registration?.installing?.postMessage({type:'atlas:foreground',active:loading>0})}
    catch{/* The worker may have finished or failed during handoff. */}
  }
  window.atlasLoading=active=>{
    loading+=active?1:-1;
    if(loading===0||active&&loading===1){
      signal();
      quiet?.();
    }
  };
  function usable(){
    return new Promise(done=>{
      let timer;
      const ready=()=>document.querySelector('[data-testid="atlas-ready"]')&&
        !document.querySelector('#boot,[data-testid="atlas-page-loading"],[data-testid="pending-guide-photo"]');
      const observer=new MutationObserver(()=>{if(ready())arm()});
      function arm(){
        observer.disconnect();
        clearTimeout(timer);
        if(loading)return;
        if(!ready()){
          observer.observe(document.getElementById('root'),{childList:true,subtree:true});
          return;
        }
        timer=setTimeout(()=>{
          if(loading||!ready())return arm();
          quiet=undefined;
          done();
        },800);
      }
      quiet=arm;
      arm();
    });
  }
  const worker = Promise.all([window.atlasPhotos,window.atlasHomePaint])
    .then(usable)
    .then(() => navigator.serviceWorker.register(url, {updateViaCache:'none'}))
    .then(value => {
      registration=value;
      if(loading)signal();
      return navigator.serviceWorker.ready;
    })
    .catch(() => undefined);
  const prepare = () => worker.then(registration => registration?.active?.postMessage({type:'atlas:languages'}));
  window.addEventListener('appinstalled', prepare);
  if (navigator.standalone || matchMedia('(display-mode: standalone)').matches ||
      document.documentElement.lang === 'zh-CN') {
    void prepare();
    navigator.serviceWorker.addEventListener('controllerchange', prepare);
  }
}
