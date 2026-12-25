import {fixtureNow} from './browser-clock.mjs';
import {choices,country,grants,recorded,secondary} from './provider-fixture.mjs';
import assert from 'node:assert/strict';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {helperTrip} from '../src/helperTrip.ts';
import {service} from './service-fixture.mjs';

export const start='2032-04-10';
export function citySource(id='beijing',days=5){
  const trip=buildTrip({...defaultPreferences(days,[id],start),people:3});
  return {kind:'city',item:{name:'Private name',id:'private-local-id',updatedAt:start,trip}};
}
export function regionSource(id='yn',order){
  const plan={...defaultRegionPlan(id,start,order),people:3};
  return {kind:'region',item:{plan,done:[],updated:1}};
}
export const city=(...args)=>helperTrip(citySource(...args));
export const region=(...args)=>helperTrip(regionSource(...args));

export async function assistant(t,backend,member=true){
  const {kind,compatible}=typeof backend==='string'?{kind:backend}:backend;
  const app=service(t,kind,{DEEPSEEK_API_KEY:'recorded',ATLAS_DAILY_REQUEST_LIMIT:500,
    ...compatible?{...secondary,ATLAS_AI_SECOND_COUNTRIES:'ZZ'}:{}});
  const headers=compatible?{...country,...grants((await choices(app,country)).helper)}:{};
  const {db,send,sync}=app;
  const {token,room}=await (await sync('create',{device:crypto.randomUUID()})).json();
  db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(crypto.randomUUID(),room,'google');
  if(member)db.prepare('INSERT INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at) VALUES(?,?,?,?,?,?,?)')
    .run('play','recorded','member',room,'active',fixtureNow()+86400000,fixtureNow());
  const post=(body,provider)=>send('/api/plan',{...body,token},{provider,headers});
  const usage=()=>db.prepare('SELECT free_used,answered_today FROM atlas_travelers WHERE home=?').get(room);
  // Recorded function arguments and final words only. Tool replies, schedules,
  // validation, accounting and all HTTP responses run through the real gateway.
  async function ask({q,language='en',calls=[],reply,history=[],...state}){
    const rounds=[];
    const provider=async(url,options)=>{
      assert.equal(url,compatible?secondary.ATLAS_SECOND_URL:'https://api.deepseek.com/chat/completions');
      const step=calls[rounds.length];
      rounds.push(JSON.parse(options.body));
      assert.equal('thinking' in rounds.at(-1),!compatible);
      return recorded(step?{finish_reason:'tool_calls',message:{content:'',tool_calls:[
        {type:'function',id:'call'+rounds.length,function:{name:step[0],arguments:JSON.stringify(step[1])}}
      ]}}:{finish_reason:'stop',message:{content:typeof reply==='function'?
        reply(JSON.parse(rounds.at(-1).messages.at(-1).content)):reply}},compatible);
    };
    const response=await post({language,messages:[...history,{role:'user',content:q}],...state},provider);
    const result=await response.json();
    assert.equal(response.status,200,q+' '+JSON.stringify(result));
    assert.equal(rounds.length,calls.length+1,q);
    for(const round of rounds)assert.ok(!JSON.stringify(round).includes(token));
    return {result,rounds,outputs:rounds.slice(1).map(r=>JSON.parse(r.messages.at(-1).content))};
  }
  return {ask,usage,post};
}
