import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {bundle} from '../deploy/bundle.mjs';
import {fixtureSecret,workspace,seed,references} from './load-database.mjs';
import {play,reconcile} from './load-traffic.mjs';
import {hostingFor} from '../src/hosting.js';
import {count} from './load-model.mjs';

export function stagingOrigin(host=hostingFor('staging'),live=hostingFor('production')){
  const url=new URL(host.cloud);
  const protectedHosts=[live.cloud,live.web,host.oldCloud,host.oldWeb].map(s=>new URL(s).hostname);
  if(host.target!=='staging'||url.origin!==host.cloud||url.protocol!=='https:'||url.hostname.endsWith('.invalid')||
    protectedHosts.includes(url.hostname)||url.port||url.hostname.endsWith('.'))throw Error('A separate configured staging origin is required.');
  return url.origin;
}

// No release entry point, production credentials or real provider bindings.
// Import the real Worker routing, with only its upstream transport replaced.
export async function testBundle(origin){
  const source=readFileSync('sites/china-atlas-cloud/worker.mjs','utf8');
  const entry=`import * as api from './server/api.mjs';
    import {stagingHandler,stagedGateway} from './tests/load-stage-worker.mjs';
    const AtlasGateway={...api,gateway:stagedGateway},MEDIA_TAGS={},ADMIN_HTML='';
    ${source.replace('export default {','const app={')}
    export default stagingHandler(${JSON.stringify(origin)},${JSON.stringify(fixtureSecret)},app);`;
  return bundle(entry,{format:'esm',external:['node:crypto'],define:{
    'process.env.NODE_ENV':'"production"','process.env.EXPO_PUBLIC_ATLAS_HOST':'"staging"',FILES:'undefined'}});
}

export async function stage(mode,origin,seconds){
  if(origin!==stagingOrigin())throw Error('Refusing an unapproved destination.');
  if(mode==='--prepare-staging'){
    const dir=workspace(),name='china-atlas-s6-synthetic';
    const config={name,main:'./s6-worker.mjs',compatibility_date:'2025-10-01',compatibility_flags:['nodejs_compat'],
      workers_dev:false,preview_urls:false,no_bundle:true,
      routes:[{pattern:new URL(origin).hostname+'/__s6',zone_name:'REPLACE_WITH_STAGING_ZONE'}],
      vars:{ATLAS_TEST_ONLY:'synthetic-s6'},d1_databases:[{binding:'TEST_DB',database_name:name,
        database_id:'REPLACE_WITH_EMPTY_S6_DATABASE_ID',migrations_dir:'../../sites/china-atlas-cloud/drizzle'}]};
    writeFileSync(resolve(dir,'s6-worker.mjs'),await testBundle(origin));
    writeFileSync(resolve(dir,'wrangler.json'),JSON.stringify(config,null,2)+'\n');
    // A failed or accidental second import fails at the first CREATE.
    const sql=['CREATE TABLE s6_fixture(id INTEGER PRIMARY KEY,ready TEXT NOT NULL);',...seed(),...references(),
      "INSERT INTO s6_fixture VALUES(1,'synthetic-s6');"];
    writeFileSync(resolve(dir,'seed.sql'),sql.join('\n')+'\n');
    console.log('Prepared isolated staging files under dist/s6. Nothing deployed.');
    return;
  }
  if(mode!=='--staging')throw Error('Unknown load mode.');
  const token=process.env.ATLAS_LOAD_TOKEN;
  if(!/^[a-f0-9]{64}$/.test(token??''))throw Error('Set an independent staging load token.');
  const send=async(_,index)=>{
    const r=await fetch(origin+'/__s6',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
      body:JSON.stringify({index}),redirect:'error',referrerPolicy:'no-referrer',credentials:'omit',signal:AbortSignal.timeout(30000)});
    if(!r.ok||r.url!==origin+'/__s6')throw Error('Staging fixture refused the request.');
    return r.json();
  };
  const check=await send(null,'check');
  if(check.fixture!=='synthetic-s6'||check.admin.accounts!==count||check.admin.operations.days.some(d=>d.latency.length)||
    check.admin.monthly.costNano!==0)throw Error('A fresh, isolated staging fixture is required.');
  const {report,expected}=await play(seconds,send);
  const {admin,reads,statements}=await send(null,'overview');
  console.log(JSON.stringify({...report,d1:true,admin:{rows:reads,statements}}));
  reconcile(null,expected,admin);
  if(report.p95Ms>=500||Object.keys(report.failures).length)throw Error('Staging acceptance failed.');
}
