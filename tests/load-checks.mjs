import assert from 'node:assert/strict';
import {playFixture,path} from './play-fixture.mjs';
import {bearer,home,question,translation,simulatedAI,write} from './load-model.mjs';

const repeat=(n,fn)=>Promise.all(Array.from({length:n},(_,i)=>fn(i)));
const count=(responses,status)=>responses.filter(r=>r.status===status).length;
const id=()=>crypto.randomUUID().replaceAll('-','');

// Mutate only the disposable copy. Values expected below come from the
// workload ledger and fixed race sizes, never from the counters being tested.
export async function races(api,kind,ledger){
  const {db,env,send}=api,account=5000,token=bearer(account),owner=home(account);
  const seen={helper:0,text:0},release=Promise.withResolvers();
  const provider=async(url,opts)=>{
    const type=JSON.parse(opts.body).max_tokens===768?'text':'helper';
    seen[type]++;
    if(type==='helper'&&seen.helper===1)await release.promise;
    return simulatedAI(url,opts);
  };
  const one=(sql,...args)=>db.prepare('/* independent check */ '+sql).get(...args).n;
  const retry=question(token,id());
  const ask=body=>send('/api/plan',body,{provider});
  // Keep the winner live until all seven competing requests have returned.
  // A settled receipt has a different contract from an in-flight request.
  let finished=0;
  const copies=await repeat(8,()=>ask(retry).finally(()=>{if(++finished===7)release.resolve()}));
  assert.equal(count(copies,200),1);
  assert.equal(count(copies,409),7);
  for(const r of copies)if(r.status===409)assert.equal((await r.json()).code,'in_progress');
  const recovered=await ask(retry);
  assert.equal(recovered.status,200);
  assert.deepEqual(await recovered.json(),await copies.find(r=>r.status===200).json());
  env.ATLAS_DAILY_QUESTION_LIMIT='4';
  const group=await repeat(8,()=>ask(question(token,id())));
  assert.equal(count(group,200),3);
  assert.equal(count(group,429),5);
  assert.equal(one('SELECT answered_today n FROM atlas_travelers WHERE home=?',owner),4);
  assert.equal(one('SELECT free_used n FROM atlas_travelers WHERE home=?',owner),4);
  assert.equal(seen.helper,4);

  const headers={authorization:'Bearer '+token};
  const text=body=>send('/api/language',body,{headers,provider});
  const previous=ledger.translation??0;
  env.ATLAS_DAILY_TEXT_CALLS=String(previous+3);
  const again=translation(id());
  const sent=await text(again);
  assert.equal(sent.status,200);
  const repeated=await text(again);
  assert.equal(repeated.status,200);
  assert.deepEqual(await repeated.json(),await sent.json());
  const limit=await repeat(8,()=>text(translation(id())));
  assert.equal(count(limit,200),2);assert.equal(count(limit,429),6);
  assert.equal(seen.text,3);
  assert.equal(one("SELECT used n FROM atlas_limits WHERE bucket='provider:text'"),previous+3);

  const before=((ledger.question??0)+previous+7)*24;
  const total=before+2*(16+768);
  env.ATLAS_DAILY_TEXT_CALLS='10000';
  env.ATLAS_PROVIDER_MAX_INPUT_TOKENS='16';
  env.ATLAS_MONTHLY_USD=(total/1e9).toFixed(9);
  let billed=0;
  const bill=async()=>{billed++;return Response.json({usage:{prompt_tokens:16,completion_tokens:768,total_tokens:784},
    choices:[{finish_reason:'stop',message:{content:'你好'}}]})};
  const budget=await repeat(10,()=>send('/api/language',translation(id()),{
    headers:{authorization:'Bearer '+bearer(4093)},provider:bill}));
  assert.equal(count(budget,200),2);assert.equal(count(budget,429),8);
  assert.equal(billed,2);
  for(const r of budget)if(r.status===429)assert.equal((await r.json()).code,'monthly_limit');
  const admin=await api.admin();
  assert.equal(admin.monthly.costNano,total);
  assert.equal(admin.monthly.ceilingNano,total);
  assert.equal(admin.monthly.reservedNano,0);
  assert.equal(admin.operations.days[0].questions,(ledger.question??0)+4);
  assert.equal(admin.daily.find(d=>d.feature==='helper').calls,(ledger.question??0)+4);
  assert.equal(admin.daily.find(d=>d.feature==='text').calls,previous+5);
  assert.equal(admin.operations.days[0].limits,19);
  assert.equal(one('SELECT count(*) n FROM atlas_spend_holds'),0);

  const save=()=>send('/api/backup',write(token));
  for(const response of await repeat(8,save))assert.equal(response.status,200);
  assert.equal((await save()).status,200);
  const conflict=await Promise.all(['zh','en'].map(language=>send('/api/backup',write(token,2,language))));
  assert.equal(count(conflict,200),1);assert.equal(count(conflict,409),1);
  assert.equal(one('SELECT version n FROM atlas_backup_state WHERE account=?',owner),3);
  assert.equal(one("SELECT revision n FROM atlas_backup_items WHERE account=? AND kind='settings'",owner),3);

  // Verify the same Play record through the real lease, acknowledgement
  // and restore path with the repository's offline publisher fixture.
  const after=[];
  const play=playFixture({after:fn=>after.push(fn)},kind,(_t,_k,settings)=>{
    const original=env.ATLAS_IDENTITY_SECRET;
    Object.assign(env,settings,{ATLAS_IDENTITY_SECRET:original});
    return api;
  });
  const product='fixture.trip';
  env.ATLAS_PLAY_PASS_DAYS=JSON.stringify({[product]:9});
  const accountResponse=await send(path,{action:'account',token});
  assert.equal(accountResponse.status,200);
  const {obfuscatedAccountId}=await accountResponse.json();
  const completed=Date.now()-1000;
  play.state.custom={productLineItem:[{productId:product,productOfferDetails:{quantity:1,
    consumptionState:'CONSUMPTION_STATE_YET_TO_BE_CONSUMED'}}],purchaseStateContext:{purchaseState:'PURCHASED'},
    acknowledgementState:'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',obfuscatedExternalAccountId:obfuscatedAccountId,
    orderId:'GPA.1111-2222-3333-44444',purchaseCompletionTime:new Date(completed).toISOString()};
  const buy=action=>play.purchase(token,{type:'pass',action});
  const attempts=await repeat(5,()=>buy('verify'));
  assert.ok(count(attempts,200)>0);
  for(const r of attempts)if(r.status!==200){
    assert.equal(r.status,503);
    assert.equal((await r.json()).code,'store_retry');
  }
  assert.equal((await buy('restore')).status,200);
  assert.equal(one("SELECT COUNT(*) n FROM atlas_entitlements WHERE home=? AND product_id=?",owner,product),1);
  assert.equal(one('SELECT COUNT(*) n FROM atlas_play_passes'),1);
  assert.equal(one('SELECT member_until n FROM atlas_entitlements WHERE home=? AND product_id=?',owner,product),completed+9*86400000);
  for(const check of after)check();
  return {questions:4,translations:5,limitHits:19,passes:1,backupVersion:3,ceilingExact:true};
}
