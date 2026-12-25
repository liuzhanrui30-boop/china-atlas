import {outputCaps,pricesFor,primaryInputCap,regionalProvider,reported,routedChat,spendingLimits} from './providers.mjs';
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

function policy(env) {
  const prices=pricesFor(env);
  const priced=!!prices||!!regionalProvider(env);
  return {prices,priced,...spendingLimits(env)};
}
const share=(amount,percent)=>Number(BigInt(amount)*BigInt(percent)/100n);
const token=n=>Number.isSafeInteger(n)&&n>=0;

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
function maximum(profile,prices,feature,options) {
  if(!prices)return null;
  const cap=positive(profile.inputCap);
  // The second service may use a different tokenizer and framing.
  const input=feature==='photo'||profile.id!=='primary'?cap:Math.min(cap,utf8.encode(options.body).byteLength+frameTokens);
  const output=JSON.parse(options.body).max_tokens;
  const amount=input*Math.max(prices.input,prices.cached)+output*prices.output;
  if(!token(amount))fail(503);
  return amount;
}

// An unpriced call has no stored dollar reserve or retained request body.
// Use the full input cap and the output cap of the original function.
function fallback(env,prices,feature) {
  if(!prices)return null;
  const input=positive(primaryInputCap(env));
  const amount=input*Math.max(prices.input,prices.cached)+outputCaps[feature]*prices.output;
  return token(amount)&&amount>0?amount:null;
}

// The first tariff state of a day keeps the original feature key. A change
// between priced and unpriced writes goes into a separate daily row below.
// Both the dashboard and the conditional INSERT use this same valuation.
// A pre-S4c row can mix priced and unpriced usage. Credit its recorded cost
// against the combined token estimate. If there is a stored reserve we know
// at least one missing report was covered, but 0011 didn't save how many.
const valued=`WITH rates(input,hit,output) AS (
    VALUES(CAST(? AS INTEGER),CAST(? AS INTEGER),CAST(? AS INTEGER))
  ), usage_rows AS (
    SELECT *,substr(feature,1,instr(feature||':',':')-1) AS service,
      CASE WHEN uncertain_nano=0 THEN unreported
           ELSE MIN(unpriced,MAX(0,unreported-1)) END AS missing
    FROM atlas_usage WHERE period>=? AND period<?
  ), valued AS (
    SELECT usage_rows.*,
      CASE WHEN unpriced>0 AND (unpriced>unreported OR uncertain_nano>0)
           THEN MAX(0,(prompt-cached)*input+cached*hit+completion*output-cost_nano)
           ELSE 0 END AS estimate
    FROM usage_rows CROSS JOIN rates
  )`;
const rateArgs=prices=>[prices?.input??null,prices?.cached??null,prices?.output??null];

const monthly=`${valued}, exposure AS (
    SELECT service,cost_nano,estimate,unreported,uncertain_nano AS held,missing,0 AS pending FROM valued
    UNION ALL
    SELECT feature,0,0,0,COALESCE(reserved_nano,0),COALESCE(reserved_nano,0)=0,1
      FROM atlas_spend_holds WHERE period>=? AND period<?
  ), amounts AS (
    SELECT *,CASE service WHEN 'helper' THEN CAST(? AS INTEGER)
      WHEN 'text' THEN CAST(? AS INTEGER) WHEN 'photo' THEN CAST(? AS INTEGER) END AS maximum
    FROM exposure
  )
  SELECT COALESCE(SUM(cost_nano+COALESCE(estimate,0)),0) AS cost,
    SUM(estimate) AS estimate,COALESCE(SUM(unreported),0) AS unreported,
    COALESCE(SUM(pending),0) AS pending,COALESCE(SUM(held),0) AS reserved,
    COALESCE(SUM(missing*maximum),0) AS fallback,
    COALESCE(SUM(estimate IS NULL OR (missing>0 AND maximum IS NULL)),0) AS unknown
    FROM amounts`;
const monthArgs=(env,prices,{start,end})=>[...rateArgs(prices),start,end,start,end,
  ...features.map(feature=>fallback(env,prices,feature))];

async function reserve(env,feature,member,profile,options) {
  const db=env.DB,now=Date.now(),today=period(now),month=monthOf(now);
  const rules=policy(env),{ceiling}=rules,{prices}=profile;
  if(rules.invalid||(rules.configured&&!prices))fail(429,'monthly_limit');
  const amount=maximum(profile,prices,feature,options);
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
        WHERE unknown=0 AND cost+reserved+fallback<? AND cost+reserved+fallback+?<=?))`,
      id,today,profile.id==='primary'?feature:feature+':second',amount,key,today,today,cap,limit,...monthArgs(env,rules.prices,month),limit,amount,limit),
    sql(`INSERT INTO atlas_limits(bucket,period,used)
      SELECT ?,period,1 FROM atlas_spend_holds WHERE id=?
      ON CONFLICT(bucket) DO UPDATE SET period=excluded.period,
        used=CASE WHEN period=excluded.period THEN used+1 ELSE 1 END`,key,id)
  ]);
  if(!held.meta.changes){
    const full=await sql('SELECT 1 FROM atlas_limits WHERE bucket=? AND period=? AND used>=?',key,today,cap).first();
    fail(429,full||limit===null?'service_limit':'monthly_limit');
  }
  return {id,month,rules,amount,prices};
}

async function settle(env,hold,usage) {
  const {id,month,rules,amount,prices}=hold;
  const measured=reported(usage),cost=charge(prices,measured);
  const unpriced=Number(!prices||!!measured&&cost===null);
  const sql=(query,...args)=>statement(env.DB,query,...args);
  // An incomplete answer can still be billable. Never replace an unknown
  // charge with zero or return it to the available monthly budget.
  const [saved]=await env.DB.batch([
    sql(`INSERT INTO atlas_usage(period,feature,calls,prompt,cached,completion,cost_nano,unpriced,unreported,uncertain_nano)
      SELECT h.period,CASE
        WHEN u.unpriced>0 AND ?=0 THEN h.feature||':priced'
        WHEN u.calls>u.unpriced AND ?=1 THEN h.feature||':unpriced'
        ELSE h.feature END,1,?,?,?,?,?,?,?
      FROM atlas_spend_holds h LEFT JOIN atlas_usage u ON u.period=h.period AND u.feature=h.feature
      WHERE h.id=?
      ON CONFLICT(period,feature) DO UPDATE SET calls=calls+1,
        prompt=prompt+excluded.prompt,cached=cached+excluded.cached,completion=completion+excluded.completion,
        cost_nano=cost_nano+excluded.cost_nano,unpriced=unpriced+excluded.unpriced,
        unreported=unreported+excluded.unreported,uncertain_nano=uncertain_nano+excluded.uncertain_nano`,
      unpriced,unpriced,measured?.prompt??0,measured?.cached??0,measured?.completion??0,cost??0,
      unpriced,Number(!measured),measured?0:amount??0,id),
    sql('DELETE FROM atlas_spend_holds WHERE id=?',id)
  ]);
  if(!saved.meta.changes)fail(503);
  if(rules.ceiling&&env.ATLAS_MAILER?.sendBudgetWarning)
    await monthlyStatus(env,month,rules).catch(()=>{}); // Retry on the next settlement or admin read.
}

// Per-call spend is reserved and settled inside the one personal hold.
export function meteredProvider(env,feature,member,request,clientSignal) {
  return routedChat(env.aiRoute,feature,request,clientSignal,
    (profile,options)=>reserve(env,feature,member,profile,options),
    (hold,usage)=>settle(env,hold,usage));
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
  const totals=await statement(env.DB,monthly,...monthArgs(env,rules.prices,month)).first();
  const {prices,priced,ceiling,invalid}=rules;
  const warnings=[50,80,100].filter(level=>ceiling>0&&BigInt(totals.cost)*100n>=BigInt(ceiling)*BigInt(level));
  for(const level of warnings)await notify(env,month.name,level);
  const unknown=!priced||totals.unknown>0||totals.unreported>0||totals.pending>0||!token(totals.cost);
  return {month:month.name,ceilingNano:ceiling,costNano:unknown?null:totals.cost,
    estimatedNano:prices&&totals.estimate>0?totals.estimate:null,
    pending:totals.pending,reservedNano:totals.unknown?null:totals.reserved+totals.fallback,
    estimatedReserveNano:totals.fallback||null,
    unreported:totals.unreported,blocked:invalid||ceiling===0||rules.configured&&(!priced||totals.unknown>0),
    warnings};
}

export async function usageOverview(env,now=Date.now()) {
  const today=period(now);
  const rules=policy(env);
  const {results}=await statement(env.DB,`${valued}
    SELECT service AS feature,SUM(calls) AS calls,SUM(prompt) AS prompt,SUM(cached) AS cached,
      SUM(completion) AS completion,SUM(cost_nano+estimate) AS cost_nano,SUM(estimate) AS estimate,
      SUM(unreported) AS unreported,SUM(estimate IS NULL) AS unknown FROM valued GROUP BY service`,
    ...rateArgs(rules.prices),today,today+day).all();
  const counts=await statement(env.DB,`SELECT bucket,used FROM atlas_limits WHERE period=?
    AND bucket IN ('provider','provider:text','provider:photo')`,today).all();
  const daily=features.map(feature=>{
    const row=results.find(item=>item.feature===feature);
    const calls=counts.results.find(item=>item.bucket===bucket[feature])?.used??0;
    return {feature,calls,limit:dailyCalls(env,feature),prompt:row?.prompt??0,cached:row?.cached??0,
      completion:row?.completion??0,estimatedNano:rules.prices&&row?.estimate>0?row.estimate:null,
      costNano:rules.priced&&!row?.unknown&&calls===(row?.calls??0)&&!row?.unreported?row?.cost_nano??0:null};
  });
  return {daily,monthly:await monthlyStatus(env,monthOf(now),rules)};
}
