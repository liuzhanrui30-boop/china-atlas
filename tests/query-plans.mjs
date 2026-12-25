// This module has no hooks in the production service. Test and load adapters
// pass the native prepare function so EXPLAIN never explains itself.
const data=/^(?:atlas_\w+|media|inbox|translation_limit)$/i;
const clean=sql=>sql.replace(/\s+/g,' ').trim();
export function explain(prepare,sql){
  const rows=prepare('EXPLAIN QUERY PLAN '+sql).all();
  const refs=new Map();
  for(const match of sql.matchAll(/\b(?:FROM|JOIN|UPDATE|INTO)\s+["\x60]?(\w+)["\x60]?(?:\s+(?:AS\s+)?(\w+))?/gi)){
    if(data.test(match[1])&&match[2])refs.set(match[2],match[1]);
  }
  return rows.map(({detail})=>{
    const name=/^(?:SCAN|SEARCH) (?:main\.)?(\w+)/.exec(detail)?.[1];
    return {detail,table:refs.get(name)??name};
  });
}

// Only bounded work belongs here. CTEs, constant rows and sqlite_master
// aren't traveller tables. A covering index scan still counts as a scan.
export function forbidden(sql,plan){
  return plan.filter(({table,detail})=>{
    if(!detail.startsWith('SCAN ')||!data.test(table))return false;
    if(table==='atlas_daily'&&/SELECT day FROM atlas_daily LIMIT 1/i.test(sql))return false; // health probe
    if(/^(atlas_identities|atlas_free_history|atlas_challenges|atlas_sessions)$/.test(table)&&
      sql.includes('EXISTS (SELECT 1 FROM '+table+')'))return false; // first enrollment stops after one row
    // Newest-first pages are bounded only when SQLite can stop in order.
    if(!plan.some(p=>p.detail.includes('TEMP B-TREE FOR ORDER BY'))){
      if(table==='inbox'&&/ORDER BY (?:submitted|rowid) DESC LIMIT 500$/i.test(clean(sql))&&!/\bWHERE\b/i.test(sql))return false;
      if(table==='media'&&/ORDER BY (?:created|rowid) DESC LIMIT 1000$/i.test(clean(sql))&&!/\bWHERE\b/i.test(sql))return false;
      if(table==='media'&&detail.includes('atlas_gallery_recent')&&/WHERE public_tag>'' ORDER BY created DESC LIMIT 500$/i.test(clean(sql)))return false;
    }
    return true;
  });
}

export function description(sql){
  return clean(sql).replace(/'[^']*'/g,"'…'").slice(0,125);
}
export function assertPlan(prepare,sql){
  const plan=explain(prepare,sql);
  const scans=forbidden(sql,plan);
  if(scans.length)throw Error('Unbounded request plan: '+scans.map(x=>x.detail).join(', ')+' in '+description(sql));
  return plan;
}
