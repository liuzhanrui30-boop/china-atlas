import {authenticate,day,digest,fail,quota,randomKey,statement,valid} from './access.mjs';
import {accountAction,deleteAccount} from './accounts.mjs';
import {answer,limitResponse,planStatus} from './questions.mjs';
import {photoInput,readSign} from './sign.mjs';
import {translationInput,translateOne} from './translate.mjs';
import {publicGuide} from './guide.mjs';
export {manageGuide} from './guide.mjs';
import {referenceRates} from './rates.mjs';
import {weather} from './weather.mjs';
import {feedback} from './support.mjs';
export {manageFeedback} from './support.mjs';
import {agentSettings} from './ai-core.mjs';
import {canonicalTeamCode} from '../src/teamRoute.ts';
import {places} from '../src/catalog.ts';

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
    case 'delete':return deleteAccount(db,home);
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
  return {...snapshot,owner:snapshot.room===home,...(action==='read'&&temporary?{temporary:true}:{})};
}

export async function overview(env) {
  const db=env.DB;
  const period=Math.floor(Date.now()/day)*day;
  const {enabled,cap,model}=agentSettings(env);
  const counts=await db.prepare(`SELECT (SELECT count(*) FROM atlas_travelers) AS accounts,
    (SELECT count(*) FROM atlas_travelers WHERE code IS NOT NULL) AS routes,
    (SELECT count(*) FROM atlas_travelers WHERE room<>home) AS companions,
    (SELECT count(*) FROM atlas_feedback WHERE answered IS NULL AND created>?) AS pending,
    (SELECT used FROM atlas_limits WHERE bucket='provider' AND period=?) AS calls,
    (SELECT used FROM atlas_limits WHERE bucket='translations' AND period=?) AS translations`)
    .bind(Date.now()-30*day,period,period).first();
  return {accounts:counts.accounts,routes:counts.routes,companions:counts.companions,pending:counts.pending,
    calls:counts.calls||0,translations:counts.translations||0,period,enabled,cap:enabled?cap:0,model:enabled?model:null};
}
export async function checkLoginRate(db,request){
  const key=await digest(Math.floor(Date.now()/day)+'|'+(request.headers.get('CF-Connecting-IP')||'shared'));
  return quota(db,'admin:'+key,600000,10);
}

export async function gateway(request,env,readBody,provider=fetch,extraRoutes) {
  const url=new URL(request.url);
  const origin=request.headers.get('Origin');
  const headers={'Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'};
  const json=(body,status=200)=>Response.json(body,{status,headers});
  if(origin&&origin!==url.origin&&origin!=='https://liuzhanrui30-boop.github.io')return json({},403);
  if(origin)headers['Access-Control-Allow-Origin']=origin;
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,
    'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization','Access-Control-Max-Age':'600'}});
  const {enabled,key,model,cap}=agentSettings(env);
  if(url.pathname==='/api/plan/status'){
    if(request.method!=='GET')return json({},405);
    if(url.search)return json({},400);
    try{return json(await planStatus(env,request.headers.get('Authorization')))}
    catch(error){return json({},error.status===401?401:503)}
  }
  if(url.pathname==='/api/guide'){
    if(request.method!=='GET')return json({},405);
    try{return json(await publicGuide(env.DB))}catch{return json({},503)}
  }
  if(url.pathname==='/api/rates'){
    if(request.method!=='GET')return json({},405);
    if(url.search)return json({},400);
    try{
      const table=await referenceRates(env.DB,provider);
      if(!table)return json({},503);
      return Response.json(table,{headers:{...headers,'Cache-Control':'public, max-age='+(table.stale?180:3600)}});
    }catch{return json({},503)}
  }
  if(url.pathname==='/api/weather'){
    if(request.method!=='GET')return json({},405);
    try{
      if([...url.searchParams.keys()].join()!=='city')return json({},400);
      const result=await weather(env.DB,url.searchParams.get('city'),provider);
      if(!result)return json({},result===null?503:400);
      return Response.json(result,{headers:{...headers,'Cache-Control':'public, max-age=300'}});
    }catch{return json({},503)}
  }
  if(request.method!=='POST')return json({},405);
  if(request.headers.get('content-type')?.split(';')[0]!=='application/json')return json({},415);
  let data;
  try{
    const db=env.DB;
    const plan=url.pathname==='/api/plan';
    const photo=url.pathname==='/api/sign';
    const bytes=await readBody(request,photo?605000:plan?96000:url.pathname==='/api/support'?32000:14000);
    if(!bytes)fail(413);
    try{data=JSON.parse(new TextDecoder().decode(bytes))}catch{fail(400)}
    if(!data||Array.isArray(data)||typeof data!=='object')fail(400);
    const client=await digest(Math.floor(Date.now()/day)+'|'+(request.headers.get('CF-Connecting-IP')||'shared'));
    if(!await quota(db,'api:'+client,60000,120))fail(429);
    const handler=extraRoutes?.get(url.pathname);
    if(handler)return await handler({env,data,client,request,provider,json,url});
    if(url.pathname==='/api/support')return json(await feedback(db,data,client,{randomKey,valid,digest,quota,fail}));
    if(photo){
      if(!enabled||model!=='deepseek-flash')fail(503);
      const parsed=photoInput.safeParse(data);
      if(!parsed.success)fail(400);
      const max=Number(env.ATLAS_DAILY_TRANSLATIONS??50);
      if(!Number.isSafeInteger(max)||max<1)fail(503);
      if(!await quota(db,'sign:'+client,day,3)||!await quota(db,'translations',day,max)||!await quota(db,'provider',day,cap))fail(429);
      try{return json(await readSign(parsed.data,{key,model,request:provider}))}
      catch(e){fail(e.message==='LIMIT'?429:502)}
    }
    if(url.pathname==='/api/language'){
      if(!enabled)fail(503);
      const parsed=translationInput.safeParse(data);
      if(!parsed.success)fail(400);
      const max=Number(env.ATLAS_DAILY_TRANSLATIONS??50);
      if(!Number.isSafeInteger(max)||max<1)fail(503);
      if(!await quota(db,'lang:'+client,day,8)||!await quota(db,'translations',day,max)||!await quota(db,'provider',day,cap))fail(429);
      try{return json(await translateOne(parsed.data,{key,model,request:provider}))}
      catch(e){fail(e.message==='LIMIT'?429:502)}
    }
    if(url.pathname==='/api/sync')return json(await sync(env,data,client,provider));
    if(plan)return json(await answer(env,data,provider,request.signal));
    fail(404);
  }catch(e){
    if(url.pathname==='/api/plan'&&(e.status===429||e.code==='sign_in_required'))
      return json(limitResponse(e.code,data?.language),e.status);
    return json({error:'Request refused'},[400,401,403,404,408,409,413,429,502,503].includes(e.status)?e.status:500);
  }
}
