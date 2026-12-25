// Build locally. No Wrangler, account credentials, network access or deployment here.
import {firstScriptLimit} from './home-budget.mjs';
import {bundle} from './bundle.mjs';
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gzipSync} from 'node:zlib';
import {hostingFor} from '../src/hosting.js';
import {assetRules,prepareAssets} from './cloudflare-assets.mjs';
import template from '../sites/china-atlas-cloud/wrangler.template.json' with {type:'json'};

const read=path=>readFileSync(path,'utf8');
const site='sites/china-atlas-cloud/';
const targets=['staging','production'];
export function checkTarget(target) {
  if(!targets.includes(target))throw Error('Choose staging or production explicitly.');
  return target;
}
export function databaseId(target,env=process.env) {
  const setting='ATLAS_'+checkTarget(target).toUpperCase()+'_D1_ID';
  const id=env[setting];
  if(!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(id)||/^0[-0]+$/.test(id))
    throw Error('Replace the D1 placeholder. Set '+setting+' to the database UUID outside the repository.');
  if(env.ATLAS_STAGING_D1_ID?.toLowerCase()===env.ATLAS_PRODUCTION_D1_ID?.toLowerCase())
    throw Error('Staging and production must use separate databases.');
  return id;
}

export function deploymentConfig(target,env=process.env,source,open=false) {
  const host=hostingFor(checkTarget(target),source);
  const {web,cloud,allowedOrigins}=host;
  const address=new URL(web);
  if(!/^\/[a-z0-9_-]+$/i.test(address.pathname)||address.origin+address.pathname!==web)
    throw Error('Set web to the HTTPS site and its single Pages base path.');
  for(const origin of [address.origin,cloud,...allowedOrigins]){
    const url=new URL(origin);
    if(origin!==url.origin||url.protocol!=='https:'||url.port||!url.hostname.includes('.')||
       /(?:^|\.)(?:invalid|localhost|test|example)$/i.test(url.hostname))
      throw Error('Replace the '+target+' host placeholders in src/publicConfig.json with HTTPS origins.');
  }
  const domains=new Set([address.origin,cloud]);
  const other=hostingFor(target==='staging'?'production':'staging',source);
  if([host.oldWeb,other.web,other.cloud].some(url=>domains.has(new URL(url).origin)))
    throw Error('Choose distinct domains for the old site, staging and production.');
  const config=structuredClone(template), profile=config.env[target];
  profile.d1_databases[0].database_id=databaseId(target,env);
  profile.d1_databases[0].migrations_dir='../../../'+site+'drizzle';
  profile.vars.ATLAS_ALLOWED_ORIGINS=allowedOrigins.join(',');
  profile.vars.ATLAS_MAINTENANCE=open?'0':'1';
  config.assets.run_worker_first=open?assetRules(address.pathname):true;
  if(Object.keys(profile.vars).length>128||Object.values(profile.vars).some(value=>Buffer.byteLength(value)>5000))
    throw Error('Check the Workers Paid variable count and size limits, including separately configured secrets.');
  profile.routes=[...domains].map(origin=>({pattern:new URL(origin).hostname,custom_domain:true}));
  config.env={[target]:profile};
  return config;
}

export async function workerBytes(target) {
  checkTarget(target);
  // Bundle the API and the protected editor only. The public site, including
  // standalone transfer pages and videos, is served by the ASSETS binding.
  const {schema}=await import('./atlas-data.mjs');
  const columns=await schema();
  const contents=`import {scheduledCopy} from './deploy/nightly-copy.mjs';
    import * as AtlasGateway from './server/api.mjs';
    import MEDIA_TAGS from './server/mediaTags.json';
    const ADMIN_HTML=${JSON.stringify(read('server/admin.html'))};
    ${read(site+'worker.mjs').replace('export default {',
      'export default {async scheduled(event,env){if(env.ATLAS_MAINTENANCE!==\'1\')await scheduledCopy(env,'+JSON.stringify(columns)+')},')}`;
  const worker=await bundle(contents,{format:'esm',external:['node:crypto'],
    define:{'process.env.NODE_ENV':'"production"','process.env.EXPO_PUBLIC_ATLAS_HOST':JSON.stringify(target),FILES:'undefined'},
  });
  if(worker.length>64*1024*1024)throw Error('Worker exceeds 64 MiB uncompressed.');
  return worker;
}

function assemble(target,worker,open) {
  const config=deploymentConfig(target,process.env,undefined,open),host=hostingFor(target);
  const source=resolve('dist/github-pages'),html=read(resolve(source,'index.html'));
  const base=new URL(host.web).pathname;
  if(!html.includes(`name="atlas-host" content="${target}"`)||!html.includes(`src="${base}/_expo/`)||
     !read(resolve(source,'delete-account/index.html')).includes(`data-api="${host.cloud}/api/sync"`)||
     !read(resolve(source,'move/index.html')).includes(host.web))
    throw Error('Rebuild dist/github-pages with the selected target and matching web base.');
  const entry=html.match(/id="atlas-shell" src="([^"]+\.js)"/)?.[1];
  if(!entry?.startsWith(base+'/_expo/'))throw Error('Missing first script.');
  const size=gzipSync(readFileSync(resolve(source,entry.slice(base.length+1)))).length;
  if(size > firstScriptLimit)throw Error('First script exceeds '+firstScriptLimit+' gzip bytes');
  console.log('First script gzip bytes',size);
  const dir=resolve('dist/cloudflare',target);
  mkdirSync(dir,{recursive:true});
  const build=mkdtempSync(resolve(dir,'build-')),name=build.slice(dir.length+1);
  const stats=prepareAssets(source,resolve(build,'assets'),base,host);
  console.log('Asset files',stats.count,'largest bytes',stats.largest);
  writeFileSync(resolve(build,'worker.mjs'),worker);
  config.main='./'+name+'/worker.mjs';
  config.assets.directory='./'+name+'/assets';
  writeFileSync(resolve(dir,'wrangler.json'),JSON.stringify(config,null,2)+'\n');
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const [, ,command,target,mode,...extra]=process.argv;
    if(extra.length||(mode&&mode!=='--open'))throw Error('Use --open only after verification.');
    if(!['measure','prepare'].includes(command))throw Error('Use measure or prepare, then staging or production.');
    if(command==='prepare')deploymentConfig(target);
    const worker=await workerBytes(target);
    console.log(target,'Worker bytes',worker.length,'gzip bytes',gzipSync(worker,{level:9}).length);
    if(command==='prepare')assemble(target,worker,mode==='--open');
  }catch(error){console.error(error.message);process.exitCode=1}
}
