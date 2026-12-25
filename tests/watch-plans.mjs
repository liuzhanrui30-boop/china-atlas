import {DatabaseSync} from 'node:sqlite';
import {after} from 'node:test';
import {assertPlan,explain} from './query-plans.mjs';

// Capture SQL at the native boundary, including statements prepared by a
// worker stub. Report after the suite even if an API turns an error into 503.
if(process.env.NODE_TEST_CONTEXT){
  const native=DatabaseSync.prototype.prepare,seen=new WeakMap(),issues=new Set();
  DatabaseSync.prototype.prepare=function(sql,...args){
    const statement=native.call(this,sql,...args);
    if(typeof sql!=='string'||/^\s*EXPLAIN/i.test(sql))return statement;
    let cache=seen.get(this);
    if(!cache){cache=new Set();seen.set(this,cache)}
    if(cache.has(sql))return statement;
    // Inspect call sites without formatting multi-megabyte data: module URLs.
    // A synthetic provider may query the test DB to assert intermediate state.
    const previous=Error.prepareStackTrace;
    let frames;
    try{Error.prepareStackTrace=(_,sites)=>sites;frames=new Error().stack.slice(1)}
    finally{Error.prepareStackTrace=previous}
    let server=false,maintenance=false;
    for(const frame of frames){
      const raw=frame.getFileName()??'';
      if(raw.startsWith('data:')||frame.isEval()){
        // The bundled scheduled entry has no deploy/ path in its call stack.
        maintenance=sql.includes('atlas_night_');
        server=true;break;
      }
      const file=raw.replaceAll('\\','/');
      if(/\/tests\/.*\.test\./.test(file)&&!/(?:prepare|bind)/i.test(frame.getFunctionName()??''))break;
      if(/\/deploy\/(?:nightly|atlas-data)|\/server\/export-source/.test(file)){maintenance=true;break}
      // The one-time Node schema upgrade must copy all legacy accounts.
      if(/\/server\/local-db\./.test(file)&&frame.getFunctionName()==='upgrade'){maintenance=true;break}
      // Skip generic adapter frames to identify the actual SQL caller.
      if(/\/server\/local-db\./.test(file)||(/\/server\/access\./.test(file)&&frame.getFunctionName()==='statement'))continue;
      if(/\/server\//.test(file)){server=true;break}
    }
    if(server||maintenance){
      cache.add(sql);
      try{(maintenance?explain:assertPlan)(native.bind(this),sql)}
      catch(error){issues.add(error.message)}
    }
    return statement;
  };
  after(()=>{
    DatabaseSync.prototype.prepare=native;
    if(issues.size)throw Error([...issues].join('\n'));
  });
}
