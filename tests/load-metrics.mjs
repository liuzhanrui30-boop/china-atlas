import {AsyncLocalStorage} from 'node:async_hooks';
import {assertPlan,explain,description} from './query-plans.mjs';

// Node's SQLite binding does not expose sqlite3_stmt_scanstatus. Estimate the
// request work from index probes and materialized rows, never label it D1 usage.
// Time includes prepare and execution, but excludes plan inspection itself.
export function monitor(db){
  const context=new AsyncLocalStorage(),native=db.prepare.bind(db),cache=new Map(),violations=new Set();
  db.prepare=function(sql){
    const sample=context.getStore();
    if(!sample||sql.startsWith('EXPLAIN QUERY PLAN '))return native(sql);
    const verification=sql.startsWith('/* independent check */');
    const key=(sample.export?'export':'request')+sql;
    let entry=cache.get(key);
    if(!entry){
      let plan;
      try{plan=(sample.export||verification?explain:assertPlan)(native,sql)}
      catch(error){violations.add(error.message);throw error}
      const probes=plan.filter(p=>/^SEARCH /.test(p.detail)).length;
      entry={sql:description(sql),probes,calls:0,elapsed:0,worst:0,export:!!sample.export||verification};
      cache.set(key,entry);
    }
    const start=performance.now(),query=native(sql),prepared=performance.now()-start;
    for(const method of ['get','all','run']){
      const execute=query[method].bind(query);
      query[method]=(...params)=>{
        const t=performance.now(),result=execute(...params),elapsed=performance.now()-t+prepared;
        entry.calls++;entry.elapsed+=elapsed;entry.worst=Math.max(elapsed,entry.worst);
        const returned=method==='all'?result.length:method==='get'?Number(!!result):0;
        if(sample.export&&sql.includes(' AS cursor,'))sample.pageRows+=returned;
        sample.reads+=Math.max(entry.probes,returned);
        // The member range covers all currently active fixture entitlements.
        // An aggregate returns one row, regardless of its input cardinality.
        if(sql.includes('COUNT(DISTINCT e.home)'))sample.reads+=sample.members??0;
        if(sql.includes('WITH ranked AS'))sample.reads+=sample.bins??0;
        sample.statements++;
        return result;
      };
    }
    return query;
  };
  return {
    async measure(name,fn){
      const sample={reads:0,statements:0,pageRows:0,export:name==='nightly'};
      if(name==='admin'||sample.export){
        sample.members=native('SELECT COUNT(*) n FROM atlas_entitlements WHERE member_until>?').get(Date.now()).n;
        sample.bins=native('SELECT COUNT(*) n FROM atlas_latency').get().n;
      }
      const value=await context.run(sample,fn);
      if(violations.size)throw Error([...violations].join('\n'));
      return {value,...sample};
    },
    worst(){
      const longest=entries=>{
        const row=entries.sort((a,b)=>b.worst-a.worst)[0];
        return row?{statement:row.sql,ms:round(row.worst)}:null;
      };
      const all=[...cache.values()];
      return {traffic:longest(all.filter(q=>!q.export)),copy:longest(all.filter(q=>q.export))};
    },
    summary(){
      const queries=[...cache.values()].filter(q=>!q.export);
      return {plans:cache.size,slowest:queries.sort((a,b)=>b.elapsed/b.calls-a.elapsed/a.calls).slice(0,5)
        .map(q=>({statement:q.sql,calls:q.calls,meanMs:round(q.elapsed/q.calls),maxMs:round(q.worst)}))};
    }
  };
}
export const round=n=>Math.round(n*1000)/1000;
export function p95(times){
  const sorted=[...times].sort((a,b)=>a-b);
  return round(sorted[Math.ceil(sorted.length*.95)-1]);
}
