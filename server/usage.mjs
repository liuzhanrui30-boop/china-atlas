import {day,fail,positive,statement} from './access.mjs';

const features=['helper','text','photo'];
const bucket={helper:'provider',text:'provider:text',photo:'provider:photo'};
export const helperCallLimit=env=>Number(env.ATLAS_DAILY_REQUEST_LIMIT??500);
function dailyCalls(env,feature) {
  if(feature==='helper')return positive(helperCallLimit(env));
  const value=feature==='text'?env.ATLAS_DAILY_TEXT_CALLS:env.ATLAS_DAILY_PHOTO_CALLS;
  return positive(value??env.ATLAS_DAILY_TRANSLATIONS,feature==='text'?500:100);
}

const period=now=>Math.floor(now/day)*day;
function monthOf(now) {
  const d=new Date(now),year=d.getUTCFullYear(),month=d.getUTCMonth();
  return {name:d.toISOString().slice(0,7),start:Date.UTC(year,month),end:Date.UTC(year,month+1)};
}

// Parse decimal text directly. USD per million with three fractional digits
// is exactly an integer number of nanodollars per token.
function decimal(value,digits) {
  if(value==null||value==='')return null;
  const match=/^(\d+)(?:\.(\d+))?$/.exec(String(value).trim());
  if(!match||(match[2]?.length??0)>digits)return null;
  const n=Number(match[1]+(match[2]??'').padEnd(digits,'0'));
  return Number.isSafeInteger(n)?n:null;
}
function policy(env) {
  const input=decimal(env.ATLAS_INPUT_USD_PER_MILLION,3);
  const output=decimal(env.ATLAS_OUTPUT_USD_PER_MILLION,3);
  const cached=env.ATLAS_CACHED_INPUT_USD_PER_MILLION==null||env.ATLAS_CACHED_INPUT_USD_PER_MILLION===''
    ?input:decimal(env.ATLAS_CACHED_INPUT_USD_PER_MILLION,3);
  const prices=input!==null&&output!==null&&cached!==null?{input,output,cached}:null;
  const raw=env.ATLAS_MONTHLY_USD;
  const ceiling=decimal(raw,9);
  const free=Number(env.ATLAS_FREE_STOP_PERCENT??80),all=Number(env.ATLAS_ALL_STOP_PERCENT??100);
  const configured=raw!=null&&raw!=='';
  const invalid=configured&&(ceiling===null||!Number.isInteger(free)||!Number.isInteger(all)||free<1||free>=all||all>100);
  return {prices,ceiling,configured,invalid,free,all};
}
const share=(amount,percent)=>Number(BigInt(amount)*BigInt(percent)/100n);
const token=n=>Number.isSafeInteger(n)&&n>=0;

function reported(usage) {
  const prompt=usage?.prompt_tokens,completion=usage?.completion_tokens;
  const miss=usage?.prompt_cache_miss_tokens;
  const cached=usage?.prompt_cache_hit_tokens??usage?.prompt_tokens_details?.cached_tokens??(token(miss)?prompt-miss:0);
  if(!token(prompt)||!token(completion)||!token(cached)||cached>prompt||
    (usage.total_tokens!==undefined&&usage.total_tokens!==prompt+completion)||
    (miss!==undefined&&(!token(miss)||miss!==prompt-cached)))return null;
  // Reasoning tokens are included in completion_tokens.
  return {prompt,cached,completion};
}

function charge(prices,usage) {
  if(!prices||!usage)return null;
  const {prompt,cached,completion}=usage;
  const total=(prompt-cached)*prices.input+cached*prices.cached+completion*prices.output;
  return token(total)?total:null;
}

// Count the actual serialized upstream body on each round, including system
// instructions, tool definitions and tool results. Text needs at most one
// token per UTF-8 byte, plus a small allowance for the provider's framing.
// Image tokens have no such relation to the size of a JPEG.
const utf8=new TextEncoder(),frameTokens=64;
function maximum(env,prices,feature,options) {
  if(!prices)return null;
  const cap=positive(env.ATLAS_PROVIDER_MAX_INPUT_TOKENS,1048576);
  const input=feature==='photo'?cap:Math.min(cap,utf8.encode(options.body).byteLength+frameTokens);
  const output=JSON.parse(options.body).max_tokens;
  const amount=input*Math.max(prices.input,prices.cached)+output*prices.output;
  if(!token(amount))fail(503);
  return amount;
}

const monthly=`SELECT
  COALESCE(SUM(cost_nano),0) AS cost,
  COALESCE(SUM(unpriced),0) AS unpriced,
  COALESCE(SUM(unreported),0) AS unreported,
  COALESCE(SUM(uncertain_nano),0) AS uncertain,
  (SELECT COUNT(*) FROM atlas_spend_holds WHERE period>=? AND period<?) AS pending,
  (SELECT COUNT(*) FROM atlas_spend_holds WHERE period>=? AND period<? AND reserved_nano IS NULL) AS unknown,
  (SELECT COALESCE(SUM(reserved_nano),0) FROM atlas_spend_holds WHERE period>=? AND period<?) AS reserved
  FROM atlas_usage WHERE period>=? AND period<?`;
const monthArgs=({start,end})=>[start,end,start,end,start,end,start,end];

async function reserve(env,feature,member,options) {
  const db=env.DB,now=Date.now(),today=period(now),month=monthOf(now);
  const rules=policy(env),{ceiling,prices}=rules;
  if(rules.invalid||(rules.configured&&!prices))fail(429,'monthly_limit');
  const amount=maximum(env,prices,feature,options);
  const limit=ceiling===null?null:share(ceiling,member?rules.all:rules.free);
  const id=crypto.randomUUID(),key=bucket[feature],cap=dailyCalls(env,feature);
  const sql=(query,...args)=>statement(db,query,...args);
  // No read/modify/write in JS. The first write checks settled spend plus
  // every outstanding hold, including those on other workers and functions.
  const [held]=await db.batch([
    sql(`INSERT INTO atlas_spend_holds(id,period,feature,reserved_nano)
      SELECT ?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM atlas_limits WHERE bucket=?
        AND (period>? OR (period=? AND used>=?)))
      AND (? IS NULL OR EXISTS(SELECT 1 FROM (${monthly})
        WHERE unpriced=0 AND unknown=0 AND cost+uncertain+reserved<? AND cost+uncertain+reserved+?<=?))`,
      id,today,feature,amount,key,today,today,cap,limit,...monthArgs(month),limit,amount,limit),
    sql(`INSERT INTO atlas_limits(bucket,period,used)
      SELECT ?,period,1 FROM atlas_spend_holds WHERE id=?
      ON CONFLICT(bucket) DO UPDATE SET period=excluded.period,
        used=CASE WHEN period=excluded.period THEN used+1 ELSE 1 END`,key,id)
  ]);
  if(!held.meta.changes){
    const full=await sql('SELECT 1 FROM atlas_limits WHERE bucket=? AND period=? AND used>=?',key,today,cap).first();
    fail(429,full||limit===null?'service_limit':'monthly_limit');
  }
  return {id,month,rules,amount};
}

async function settle(env,hold,usage) {
  const {id,month,rules,amount}=hold;
  const measured=reported(usage),cost=charge(rules.prices,measured);
  const sql=(query,...args)=>statement(env.DB,query,...args);
  // An incomplete answer can still be billable. Never replace an unknown
  // charge with zero or return it to the available monthly budget.
  const [saved]=await env.DB.batch([
    sql(`INSERT INTO atlas_usage(period,feature,calls,prompt,cached,completion,cost_nano,unpriced,unreported,uncertain_nano)
      SELECT period,feature,1,?,?,?,?,?,?,? FROM atlas_spend_holds WHERE id=?
      ON CONFLICT(period,feature) DO UPDATE SET calls=calls+1,
        prompt=prompt+excluded.prompt,cached=cached+excluded.cached,completion=completion+excluded.completion,
        cost_nano=cost_nano+excluded.cost_nano,unpriced=unpriced+excluded.unpriced,
        unreported=unreported+excluded.unreported,uncertain_nano=uncertain_nano+excluded.uncertain_nano`,
      measured?.prompt??0,measured?.cached??0,measured?.completion??0,cost??0,
      Number(!rules.prices||!!measured&&cost===null),Number(!measured),measured?0:amount??0,id),
    sql('DELETE FROM atlas_spend_holds WHERE id=?',id)
  ]);
  if(!saved.meta.changes)fail(503);
  if(rules.ceiling&&env.ATLAS_MAILER?.sendBudgetWarning)
    await monthlyStatus(env,month,rules).catch(()=>{}); // Retry on the next settlement or admin read.
}

// The existing model clients consume only ok, status and json(). Read once,
// before answer validation, even on HTTP errors. Never persist the body.
export function meteredProvider(env,feature,member,request,clientSignal) {
  return async(url,options)=>{
    if(clientSignal)options={...options,signal:AbortSignal.any([options.signal,clientSignal])};
    options.signal.throwIfAborted();
    const hold=await reserve(env,feature,member,options);
    let body,dispatched=false;
    try{
      options.signal.throwIfAborted();
      dispatched=true;
      const response=await request(url,options);
      try{body=await response.json()}catch(error){if(response.ok)throw error}
      return {ok:response.ok,status:response.status,json:async()=>body};
    }finally{
      await settle(env,hold,dispatched?body?.usage:{prompt_tokens:0,completion_tokens:0});
    }
  };
}

// A binding without idempotency must own the month/level permanently before
// dispatch. Retrying a lost acknowledgement could otherwise send a second copy.
async function notify(env,month,level) {
  const mailer=env.ATLAS_MAILER;
  if(typeof mailer?.sendBudgetWarning!=='function')return;
  const now=Date.now(),minute=60000,windowMs=mailer.budgetRetryWindowMs;
  const lease=windowMs===0?0:now+minute;
  // For a finite idempotency window, recover an abandoned send only once.
  // The first lease expires a minute after dispatch. Leave another minute
  // for recovery so a late read cannot replay a key the provider has forgotten.
  const cutoff=windowMs?now-windowMs+2*minute:0;
  const recovery=windowMs===undefined?lease:0;
  const claim=await statement(env.DB,`INSERT INTO atlas_budget_alerts(month,level,lease) VALUES(?,?,?)
    ON CONFLICT(month,level) DO UPDATE SET lease=?
    WHERE excluded.lease>0 AND lease>0 AND lease>? AND lease<=?`,month,level,lease,recovery,cutoff,now).run();
  if(!claim.meta.changes)return;
  const args=[month,level,lease];
  try{
    await mailer.sendBudgetWarning({month,level,idempotencyKey:'atlas-budget-'+month+'-'+level});
  }catch(error){
    if(!lease||error?.delivery==='unknown')return;
    // A body conflict means the key was already used. Keep that claim.
    if(error?.delivery!=='conflict'){
      await statement(env.DB,'DELETE FROM atlas_budget_alerts WHERE month=? AND level=? AND lease=?',...args).run();
      return;
    }
  }
  if(lease)await statement(env.DB,'UPDATE atlas_budget_alerts SET lease=0 WHERE month=? AND level=? AND lease=?',...args).run();
}

async function monthlyStatus(env,month,rules) {
  const totals=await statement(env.DB,monthly,...monthArgs(month)).first();
  const {prices,ceiling,invalid}=rules;
  const warnings=[50,80,100].filter(level=>ceiling>0&&BigInt(totals.cost)*100n>=BigInt(ceiling)*BigInt(level));
  for(const level of warnings)await notify(env,month.name,level);
  const unknown=!prices||totals.unpriced>0||totals.unreported>0||totals.pending>0||!token(totals.cost);
  return {month:month.name,ceilingNano:ceiling,costNano:unknown?null:totals.cost,
    pending:totals.pending,reservedNano:totals.unknown?null:totals.reserved+totals.uncertain,
    unreported:totals.unreported,blocked:invalid||ceiling===0||rules.configured&&(!prices||totals.unpriced>0||totals.unknown>0),
    warnings};
}

export async function usageOverview(env,now=Date.now()) {
  const today=period(now);
  const {results}=await statement(env.DB,`SELECT feature,calls,prompt,cached,completion,cost_nano,unpriced,unreported
    FROM atlas_usage WHERE period=?`,today).all();
  const counts=await statement(env.DB,`SELECT bucket,used FROM atlas_limits WHERE period=?
    AND bucket IN ('provider','provider:text','provider:photo')`,today).all();
  const rules=policy(env);
  const daily=features.map(feature=>{
    const row=results.find(item=>item.feature===feature);
    const calls=counts.results.find(item=>item.bucket===bucket[feature])?.used??0;
    return {feature,calls,limit:dailyCalls(env,feature),prompt:row?.prompt??0,cached:row?.cached??0,
      completion:row?.completion??0,costNano:rules.prices&&calls===(row?.calls??0)&&!row?.unpriced&&!row?.unreported?row?.cost_nano??0:null};
  });
  return {daily,monthly:await monthlyStatus(env,monthOf(now),rules)};
}
