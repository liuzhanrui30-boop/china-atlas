import {recoverySummary} from './archive-protection.mjs';
import {health,operations} from './operations.mjs';
import {withMailer} from './mailer.mjs';
import {addressBucket,authenticate,day,digest,fail,positive,quota,randomKey,statement,valid} from './access.mjs';
import {accountAction,deleteAccount} from './accounts.mjs';
import {identityPaused} from './identity-guard.mjs';
import {deletionMethods,iosGoogle} from './identity.mjs';
import {answer,limitResponse,planStatus} from './questions.mjs';
import {dailyQuestionLimit} from './ai-core.mjs';
import {translate} from './translations.mjs';
import {usageOverview} from './usage.mjs';
import {publicAnswer} from './public-cache.mjs';
import {publicGuide} from './guide.mjs';
export {manageGuide} from './guide.mjs';
import {referenceRates} from './rates.mjs';
import {weather} from './weather.mjs';
import {feedback} from './support.mjs';
import {configuredAgency} from './agency.mjs';
import {cutoffs,liveFeedback} from './support-retention.mjs';
export {manageFeedback} from './support.mjs';
import {providerSettings,providerRoutes,publicProviders,regionalProvider,withConsent} from './providers.mjs';
import {canonicalTeamCode} from '../src/teamRoute.ts';
import {places} from '../src/catalog.ts';
import {config,allowedOrigin} from '../src/hosting.js';
export {allowedOrigin} from '../src/hosting.js';

export const webAddress=config.web;

export async function sync(env,data,client,provider) {
  const db=env.DB;
  const {action,token,invite,revision,code}=data;
  const sql=(query,...params)=>statement(db,query,...params);
  if(['create','challenge','signIn','link','unlink'].includes(action))return accountAction(env,data,client,provider);
  const {home,room,temporary}=await authenticate(db,token);
  switch(action){
    case 'read': break;
    case 'invite': {
      const fresh=randomKey();
      const result=await sql('UPDATE atlas_travelers SET invitation=?,expires=? WHERE home=? AND room=home',await digest(fresh),Date.now()+day,home).run();
      if(!result.meta.changes)fail(403);
      return {invite:fresh};
    }
    case 'join': {
      if(!valid(invite))fail(400);
      const hash=await digest(invite);
      // Both statements run in one D1 transaction. Only the winning member consumes the invitation.
      const [joined]=await db.batch([
        sql(`UPDATE atlas_travelers SET room=(SELECT home FROM atlas_travelers WHERE invitation=?),
             invitation=NULL,expires=NULL WHERE home=? AND room=home AND EXISTS
             (SELECT 1 FROM atlas_travelers WHERE invitation=? AND expires>? AND room=home AND home<>?)`,
             hash,home,hash,Date.now(),home),
        sql('UPDATE atlas_travelers SET invitation=NULL,expires=NULL WHERE invitation=? AND home=(SELECT room FROM atlas_travelers WHERE home=?) AND home<>?',hash,home,home)
      ]);
      if(!joined.meta.changes)fail(400);
      break;
    }
    case 'leave':
      await sql('UPDATE atlas_travelers SET room=home WHERE home=?',home).run();
      break;
    case 'delete':return deleteAccount(db,home,env,provider);
    case 'revoke':
      if(home!==room)fail(403);
      await db.batch([
        sql('UPDATE atlas_travelers SET room=home WHERE room=?',home),
        sql('UPDATE atlas_travelers SET invitation=NULL,expires=NULL WHERE home=?',home)
      ]);
      break;
    case 'push': {
      const payload=canonicalTeamCode(code,places);
      if(!payload||!Number.isSafeInteger(revision)||revision<0)fail(400);
      if(data.room!==room)fail(409,'conflict');
      const updated=await sql(`UPDATE atlas_travelers SET code=?,revision=revision+1 WHERE home=? AND revision=?
        AND EXISTS(SELECT 1 FROM atlas_travelers WHERE home=? AND room=?)`,payload,room,revision,home,room).run();
      if(!updated.meta.changes)fail(409,'conflict');
      break;
    }
    default:fail(400);
  }
  const snapshot=await sql(`SELECT t.home AS room,t.code,t.revision,
    (SELECT COUNT(*) FROM atlas_travelers p WHERE p.room=t.home) AS members FROM atlas_travelers m
    JOIN atlas_travelers t ON t.home=m.room WHERE m.home=?`,home).first();
  if(!snapshot)fail(401);
  return {...snapshot,owner:snapshot.room===home,...(action==='read'&&temporary?{temporary:true}:{}),
    ...(data.backup===true?{backupAccount:home}:{})};
}

export async function overview(env,local=false,provider=fetch) {
  env=withMailer(env,provider);
  const db=env.DB,now=Date.now();
  const first=providerSettings(env);
  const {enabled,model}=first.enabled?first:regionalProvider(env)??first;
  const pending=(local?'inbox_count+':'')+'(SELECT count(*) FROM atlas_feedback WHERE answered IS NULL AND '+liveFeedback+')';
  const counts=await statement(db,`SELECT accounts,routes,companions,${pending} AS pending
    FROM atlas_overview WHERE id=1`,...cutoffs(now)).first();
  const usage=await usageOverview(env,now);
  // An inconclusive check cannot establish a mismatch. This is display-only.
  const paused=await identityPaused(env).catch(()=>undefined);
  return {...counts,...usage,...await recoverySummary(env,now),operations:await operations(db,now).catch(()=>null),...(paused?{signInPaused:true}:{}),period:Math.floor(now/day)*day,enabled,model:enabled?model:null};
}
export async function checkLoginRate(db,request,env={}){
  const key=await addressBucket(env,request);
  return quota(db,'admin:'+key,600000,10);
}

export async function gateway(request,env,readBody,provider=fetch,extraRoutes) {
  env=withMailer(env,provider);
  const url=new URL(request.url);
  const origin=request.headers.get('Origin');
  const headers={'Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
  const json=(body,status=200)=>Response.json(body,{status,headers});
  if(!allowedOrigin(origin,url,env))return json({},403);
  if(origin)headers['Access-Control-Allow-Origin']=origin;
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,
    'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization, X-Atlas-Device, X-Atlas-Play-Country, X-Atlas-Providers, Accept, Accept-Language','Access-Control-Max-Age':'600'}});
  const ui=request.headers.get('Accept-Language')?.toLowerCase().startsWith('zh')?'zh':'en';
  const backup=url.pathname==='/api/backup';
  let client;
  if(url.pathname==='/api/health'){
    if(request.method!=='GET'||url.search)return json({ok:false},request.method==='GET'?400:405);
    try{return await health(env,await addressBucket(env,request),json)}catch{return json({ok:false},503)}
  }
  if(env.DB){
    try{
      client=await addressBucket(env,request);
      if(!await quota(env.DB,(backup?'backup:':'api:')+client,60000,backup?
        positive(env.ATLAS_BACKUP_PER_ADDRESS_MINUTE,120):positive(env.ATLAS_REQUESTS_PER_ADDRESS_MINUTE,600)))
        return json(limitResponse('busy',ui),429);
    }catch{return json({},503)}
  }
  if(url.pathname==='/api/support/agency'){
    if(request.method!=='GET'||url.search)return json({},request.method==='GET'?400:405);
    return json({agency:env.DB?configuredAgency(env)??null:null});
  }
  if(url.pathname==='/api/plan/status'){
    if(request.method!=='GET')return json({},405);
    if(url.search)return json({},400);
    try{
      const routes=await providerRoutes(env,request.headers);
      const publicInfo=()=>({providers:publicProviders(routes),dailyQuestionLimit:dailyQuestionLimit(env)||undefined});
      if(request.headers.get('Accept')==='application/vnd.atlas.providers+json')
        return json(publicInfo());
      const active=routes.helper.length?Object.assign(Object.create(env),{aiRoute:routes.helper}):env;
      const detailed=request.headers.get('Accept')==='application/vnd.atlas.status+json';
      const status=await planStatus(active,request.headers.get('Authorization'),detailed);
      if(!routes.helper.length)status.enabled=false;
      if(detailed)Object.assign(status,publicInfo());
      // A native Google audience alone cannot open Helper for web guests.
      if(detailed&&status.signIn.google&&!deletionMethods(env).googleClientId)status.googleWeb=false;
      if(detailed&&status.signIn?.apple&&status.signIn.google&&iosGoogle(env))status.googleIOS=true;
      return json(status);
    }
    catch(error){return json(error.code==='sign_in_retry'?{code:error.code}:{},error.status===401?401:503)}
  }
  if(['/api/guide','/api/rates','/api/weather'].includes(url.pathname)){
    if(request.method!=='GET')return json({},405);
    try{
      return await publicAnswer(request,env,headers,async()=>{
        const send=(data,seconds)=>Response.json(data,{headers:{...headers,'Cache-Control':'public, max-age='+seconds}});
        if(url.pathname==='/api/guide')return send(await publicGuide(env.DB),60);
        if(url.pathname==='/api/rates'){
          if(url.search)return json({},400);
          const table=await referenceRates(env.DB,provider);
          return table?send(table,table.stale?180:3600):json({},503);
        }
        if([...url.searchParams.keys()].join()!=='city')return json({},400);
        const result=await weather(env.DB,url.searchParams.get('city'),provider);
        return result?send(result,300):json({},result===null?503:400);
      });
    }catch{return json({},503)}
  }
  if(url.pathname.startsWith('/manage/'))return json({},404);
  if(request.method!=='POST')return json({},405);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return json({},415);
  let data;
  try{
    const db=env.DB;
    const plan=url.pathname==='/api/plan';
    const photo=url.pathname==='/api/sign';
    const bytes=await readBody(request,url.pathname==='/api/membership/apple/notifications'?96000:url.pathname==='/api/membership/apple'?36000:url.pathname==='/api/diagnostics'?2048:backup?2100000:photo?605000:plan?96000:url.pathname==='/api/support'?32000:14000);
    if(!bytes)fail(413);
    try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{fail(400)}
    if(!data||Array.isArray(data)||typeof data!=='object')fail(400);
    const handler=extraRoutes?.get(url.pathname);
    if(handler)return await handler({env,data,client,request,provider,json,url});
    if(url.pathname==='/api/support'){
      if(url.search)fail(400);
      return json(await feedback(db,data,client,{randomKey,valid,digest,quota,fail,env}));
    }
    if(plan||photo||url.pathname==='/api/language'){
      const routes=await providerRoutes(env,request.headers);
      env=withConsent(env,routes[plan?'helper':photo?'photo':'text'],request.headers);
    }
    if(photo||url.pathname==='/api/language')
      return json(await translate(env,photo?'photo':'text',request,client,data,provider,providerSettings(env)));
    if(url.pathname==='/api/sync')return json(await sync(env,data,client,provider));
    if(plan)return json(await answer(env,data,provider,request.signal));
    fail(404);
  }catch(e){
    if(e.status===409&&(e.code==='in_progress'||e.code==='reply_lost')){
      const question=url.pathname==='/api/plan';
      return json(limitResponse(e.code,question?data?.language:ui,question?'question':'translation'),409);
    }
    if(e.code==='sign_in_paused'||e.code==='sign_in_retry')return json({code:e.code},503);
    if(url.pathname==='/api/plan'&&(e.status===429||e.code==='sign_in_required'))
      return json(limitResponse(e.code,data?.language),e.status);
    if((url.pathname==='/api/language'||url.pathname==='/api/sign')&&e.status===429)
      return json(limitResponse(e.code,ui),429);
    if(e.code==='provider_changed')return json({code:e.code},403);
    return json({error:'Request refused'},[400,401,403,404,408,409,413,429,502,503].includes(e.status)?e.status:500);
  }
}
