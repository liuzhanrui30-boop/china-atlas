import assert from 'node:assert/strict';

// Count requests at the HTTP server, including worker requests and failed
// downloads. A cache hit alone cannot prove which files crossed the network.
export function dictionaryProbe(languages){
  const requested=new Set();
  return {
    record(pathname){
      if(languages.includes(pathname))requested.add(pathname);
    },
    checkEnglish(cached){
      assert.equal(requested.size,0,'Ordinary English visits do not request Chinese, even from the worker');
      assert.deepEqual(cached,[false,false],'Neither dictionary should already be cached');
    },
    checkInstalled(){
      assert.equal(requested.size,2,'An installed app keeps both dictionaries');
      assert.deepEqual(requested,new Set(languages));
    },
  };
}

// Playwright tests the predicate synchronously. Return false while the cache
// reads are in flight, and retry incomplete batches on a later frame.
export function dictionariesCached(probe){
  if(probe.error)throw probe.error;
  if(probe.ready)return true;
  if(!probe.pending){
    probe.pending=true;
    Promise.all(probe.paths.map(path=>caches.match(path))).then(matches=>{
      probe.ready=matches.every(Boolean);
      probe.pending=false;
    },error=>{probe.error=error});
  }
  return false;
}
