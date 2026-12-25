// node node_modules/tsx/dist/cli.mjs tests/load.mjs [--short [--worker|--node]] [--in-process|--loopback|--staging]
import {pathToFileURL} from 'node:url';
import {randomBytes} from 'node:crypto';
import assert from 'node:assert/strict';
import {attachedService} from './service-fixture.mjs';
import {monitor,round} from './load-metrics.mjs';
import {seedDatabase,usingCopy,fixtureSecret} from './load-database.mjs';
import {fixturePolicy,simulatedAI,day} from './load-model.mjs';
import {play,reconcile} from './load-traffic.mjs';
import {races} from './load-checks.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {scheduledCopy} from '../deploy/nightly-copy.mjs';
import {schema} from '../deploy/atlas-data.mjs';
import {hostingFor} from '../src/hosting.js';

export function options(args){
  const flags=new Set(args),modes=['--in-process','--loopback','--staging','--prepare-staging'].filter(m=>flags.has(m));
  const only=['--worker','--node'].filter(m=>flags.has(m)),short=flags.has('--short');
  const mode=modes[0]??'--in-process';
  if(flags.size!==args.length||modes.length>1||only.length>1||flags.size!==modes.length+only.length+Number(short)||
    (only.length&&(!short||mode.includes('staging')))||(short&&mode==='--prepare-staging'))
    throw Error('Use a named test mode. Only local --short accepts --worker or --node. Addresses are forbidden.');
  return {seconds:short?60:600,mode,backends:only.length?[only[0]==='--worker'?'worker':'local']:['worker','local']};
}
export function stagingOrigin(host=hostingFor('staging'),live=hostingFor('production')){
  const url=new URL(host.cloud);
  const protectedHosts=[live.cloud,live.web,host.oldCloud,host.oldWeb].map(s=>new URL(s).hostname);
  if(host.target!=='staging'||url.origin!==host.cloud||url.protocol!=='https:'||url.hostname.endsWith('.invalid')||
    protectedHosts.includes(url.hostname)||url.port||url.hostname.endsWith('.'))throw Error('A separate configured staging origin is required.');
  return url.origin;
}
export function loadService(db,kind){
  if(kind==='local')localDatabase(db);
  return attachedService(db,kind,{...fixturePolicy,ATLAS_IDENTITY_SECRET:fixtureSecret,
    ATLAS_ADMIN_KEY:randomBytes(32).toString('hex'),...(kind==='worker'?{ASSETS:{}}:{})});
}
export async function simulate(api,metrics,task,index){
  const ip='192.0.2.'+(index%240+1);
  const {value,reads,statements}=await metrics.measure(task.name,()=>api.send(task.path,task.data,
    {headers:task.headers,ip,provider:simulatedAI}));
  return {status:value.status,body:await value.json(),reads,statements};
}
async function loopback(send){
  const {createServer}=await import('node:http');
  const {visit}=await import('./load-model.mjs');
  const server=createServer(async(req,res)=>{
    try{
      const index=Number(req.headers['x-s6-slot']);
      if(!Number.isInteger(index)||index<0||index>=32000)throw Error();
      const task=visit(index);
      if(req.url!==task.path||req.method!==(task.data?'POST':'GET'))throw Error();
      const chunks=[];
      let length=0;
      for await(const chunk of req){
        if((length+=chunk.length)>96000)throw Error();
        chunks.push(chunk);
      }
      const data=length?JSON.parse(Buffer.concat(chunks)):undefined;
      if(JSON.stringify(data)!==JSON.stringify(task.data)||req.headers.authorization!==task.headers.authorization)throw Error();
      const result=await send({...task,data},index);
      res.writeHead(result.status,{'Content-Type':'application/json','Cache-Control':'no-store',
        'X-S6-Reads':String(result.reads),'X-S6-SQL':String(result.statements)});
      res.end(JSON.stringify(result.body));
    }catch{res.writeHead(500);res.end()}
  });
  await new Promise((resolve,reject)=>server.once('error',reject).listen(0,'127.0.0.1',resolve));
  const base='http://127.0.0.1:'+server.address().port;
  return {send:async(task,index)=>{
    const response=await fetch(base+task.path,{method:task.data?'POST':'GET',redirect:'error',
      headers:{...task.headers,'Content-Type':'application/json','X-S6-Slot':String(index)},
      body:JSON.stringify(task.data),signal:AbortSignal.timeout(30000)});
    if(!response.headers.has('X-S6-Reads'))throw Error('Local adapter failed.');
    return {status:response.status,body:await response.json(),reads:Number(response.headers.get('X-S6-Reads')),
      statements:Number(response.headers.get('X-S6-SQL'))};
  },close:()=>new Promise(resolve=>server.close(resolve))};
}
export async function exportWork(api,metrics){
  let puts=0;
  const env={...api.env,DB:api.env.DB??localDatabase(api.db),ATLAS_ARCHIVE_KEY:randomBytes(32).toString('hex'),
    ARCHIVES:{get:async()=>null,put:async()=>{puts++},list:async()=>({objects:[]}),delete:async()=>{}}};
  const changes=()=>api.db.prepare('SELECT total_changes() n').get().n;
  const columns=await schema(),before=changes(),start=performance.now();
  const {value,pageRows,statements}=await metrics.measure('nightly',()=>scheduledCopy(env,columns));
  const rows=Object.values(value.report).reduce((sum,t)=>sum+t.count,0);
  assert.equal(puts,value.parts+1);assert.ok(pageRows>=rows*2);assert.equal(value.rowsWritten,1);
  return {archivedRows:rows,sourcePageRows:pageRows,snapshotRowsWritten:value.rowsWritten,
    sqliteChanges:changes()-before,statements,
    seconds:round((performance.now()-start)/1000)};
}

export async function localRun(db,kind,seconds,mode,withExport=true){
  const api=loadService(db,kind),metrics=monitor(db);
  // Complete the daily member sample before starting the timed interval.
  await metrics.measure('admin',()=>api.admin());
  const send=(task,index)=>simulate(api,metrics,task,index);
  const socket=mode==='--loopback'?await loopback(send):null;
  try{
    const {report,expected}=await play(seconds,socket?.send??send);
    console.log(kind,JSON.stringify({...report,rowSource:'local estimate'}));
    assert.deepEqual(report.failures,{});
    const admin=await metrics.measure('admin',()=>api.admin());
    reconcile(db,expected,admin.value);
    const checks=await metrics.measure('races',()=>races(api,kind,expected.byName));
    const result={kind,mode,...report,admin:{rows:admin.reads,statements:admin.statements},
      checks:checks.value,...metrics.summary()};
    console.log(kind,'audit',JSON.stringify({admin:result.admin,checks:result.checks,plans:result.plans,slowest:result.slowest}));
    if(withExport){
      result.nightly=await exportWork(api,metrics);
      console.log(kind,'nightly',JSON.stringify(result.nightly));
    }
    return result;
  }finally{await socket?.close()}
}

export async function main(args){
  const {seconds,mode,backends}=options(args);
  if(mode==='--prepare-staging'||mode==='--staging'){
    const origin=stagingOrigin();
    return (await import('./load-staging.mjs')).stage(mode,origin,seconds);
  }
  const seed=seedDatabase();
  console.log('Synthetic seed',JSON.stringify({bytes:seed.bytes,reused:seed.reused,elapsedMs:seed.elapsedMs}));
  let missed=false;
  for(const kind of backends){
    if(Date.now()%day>day-(seconds+60)*1000)throw Error('Start outside the UTC day boundary.');
    const result=await usingCopy(seed,db=>localRun(db,kind,seconds,mode,backends.length===2));
    missed||=result.p95Ms>=500;
  }
  if(missed)throw Error('Local p95 target missed.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{await main(process.argv.slice(2))}
  catch(error){console.error(error.message);process.exitCode=1}
}
