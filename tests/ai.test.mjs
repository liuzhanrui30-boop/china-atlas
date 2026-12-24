import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAgent, agentSettings, planRequest } from '../server/ai.mjs';
import {nodeRequest} from './service-fixture.mjs';
import {handleSync} from '../server/sync.mjs';
import { DatabaseSync } from 'node:sqlite';
const plan={cities:['chengdu'],days:4,start:'2030-09-17',roundTrip:false,pace:'Relaxed',budget:'Value',
  interests:['Nature','Food'],mustSee:['panda-base'],excluded:[],startHour:10,details:[{day:2,note:'Lunch near the park'}]};
const ask={language:'en',messages:[{role:'user',content:'Plan Chengdu'}]};
const reply=(content,tool_calls)=>({ok:true,json:async()=>({choices:[{finish_reason:tool_calls?'tool_calls':'stop',message:{content,tool_calls}}]})});
const call=(name,args)=>reply('',[{type:'function',id:'tool1',function:{name,arguments:JSON.stringify(args)}}]);
test('the assistant can read itemized costs without changing a draft and extend a specific stay with validation',async()=>{
  const pref={...plan,allocation:[4],people:2};
  let i=0;
  const {draft,content}=await runAgent({...ask,draft:pref},{key:'fake',request:async(_url,options)=>{
    const body=JSON.parse(options.body);
    if(i++===0)return call('inspect_trip',{topic:'budget'});
    assert.match(body.messages.at(-1).content,/CNY/);
    assert.match(body.messages.at(-1).content,/Lodging/);
    return reply('Check actual fares.');
  }});
  assert.equal(content,'Check actual fares.');
  assert.equal(draft,undefined);
  i=0;
  const result=await runAgent({...ask,draft:pref},{key:'fake',request:async(_url,options)=>{
    const body=JSON.parse(options.body);
    if(i++===0)return call('add_night',{block:1});
    const outcome=JSON.parse(body.messages.at(-1).content);
    assert.equal(outcome.days.length,5);
    return reply('I added a night.');
  }});
  assert.deepEqual(result.draft.allocation,[5]);
  assert.equal(result.draft.people,2);
  assert.deepEqual(pref.allocation,[4]);
});
test('DeepSeek question uses official endpoint and tool results with bounded history and no draft change',async()=>{
  let i=0;
  const result=await runAgent(ask,{key:'fake',request:async(url,options)=>{
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    const body=JSON.parse(options.body);
    assert.equal(body.model,'deepseek-flash');
    assert.equal(options.headers.Authorization,'Bearer fake');
    if(i++===0) return call('lookup_guide',{topic:'Payments'});
    assert.equal(body.messages.at(-1).role,'tool');
    assert.match(body.messages.at(-1).content,/Alipay/);
    return reply('Try Alipay.');
  }});
  assert.deepEqual(result,{content:'Try Alipay.',topics:['Payments']});
  assert.equal(agentSettings({}).enabled,false);
  assert.equal(agentSettings({DEEPSEEK_API_KEY:'key',ATLAS_DAILY_REQUEST_LIMIT:'0'}).enabled,false);
});
test('agent corrects unknown attractions after tool feedback and returns only a verified itinerary',async()=>{
  let n=0;
  const result=await runAgent(ask,{key:'test',request:async(url,options)=>{
    const last=JSON.parse(options.body).messages.at(-1);
    if(n++===0)return call('build_itinerary',{...plan,mustSee:['unknown']});
    if(n===2){
      assert.match(last.content,/error/);
      return call('build_itinerary',plan);
    }
    assert.match(last.content,/panda-base/);
    return reply('Check your plan.');
  }});
  assert.deepEqual(result.draft,plan);
});
test('a one-day revision leaves the other days intact and rejects an impossible stop',async()=>{
  let calls=0;
  const out=await runAgent({...ask,draft:plan},{key:'fake',request:async()=>{
    if(++calls===1) return call('revise_day',{day:3,stops:['great-wall']});
    if(calls===2) return call('revise_day',{day:3,stops:[],note:'Rest day'});
    return reply('Day 3 free.');
  }});
  assert.deepEqual(out.draft.details[2].stops,[]);
  assert.ok(out.draft.details[1].stops.includes('panda-base'));
  assert.equal(out.draft.details[1].note,'Lunch near the park');
});
test('no secrets, invalid roles or hidden fields accepted; truncation, quota and endless loops fail closed',async()=>{
  const unexpected=async()=>{throw Error('unreachable')};
  for(const invalid of [{...ask,stays:{}},{...ask,messages:[{role:'system',content:'bad'}]},{...ask,draft:{...plan,hotel:'private'}}])
    await assert.rejects(runAgent(invalid,{request:unexpected}),{name:'ZodError'});
  await assert.rejects(runAgent(ask,{consume:()=>false,request:unexpected}),/LIMIT/);
  await assert.rejects(runAgent(ask,{request:async()=>({ok:true,json:async()=>({choices:[{finish_reason:'length'}]})})}),/INCOMPLETE/);
  let count=0;
  await assert.rejects(runAgent(ask,{request:async()=>{count++;return call('unsupported',{})}}),/INCOMPLETE/);
  assert.equal(count,5);
});

test('HTTP gateway rejects invalid body and counts actual model requests, including tool rounds',async()=>{
  const db = new DatabaseSync(':memory:');
  let calls=0;
  const provider=async()=>++calls===1?call('build_itinerary',plan):reply('Check the dates.');
  const settings=agentSettings({DEEPSEEK_API_KEY:'fake',ATLAS_DAILY_REQUEST_LIMIT:'2'});
  try{
    const {token,room}=await handleSync(db,{action:'create'});
    db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(crypto.randomUUID(),room,'email');
    const post=data=>nodeRequest(planRequest,db,settings,provider,'/api/plan',{token,...data});
    assert.equal((await post({...ask,token:undefined})).status,401);
    assert.equal((await post({...ask,hotel:'private'})).status,400);
    assert.equal((await post({...ask,raw:'a'.repeat(100000)})).status,413);
    assert.equal(calls,0);
    const result=await post(ask);
    assert.equal(result.status,200);
    assert.deepEqual((await result.json()).draft,plan);
    assert.equal((await post(ask)).status,429);
    assert.equal(calls,2);
  }finally{db.close();}
});

test('injected local planner settings enforce the monthly ceiling before the provider',async t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  const {token,room}=await handleSync(db,{action:'create'});
  db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(crypto.randomUUID(),room,'email');
  const settings=agentSettings({DEEPSEEK_API_KEY:'fixture',ATLAS_MONTHLY_USD:'0',
    ATLAS_INPUT_USD_PER_MILLION:'1',ATLAS_OUTPUT_USD_PER_MILLION:'1'});
  let sent=0;
  const response=await nodeRequest(planRequest,db,settings,()=>{sent++},'/api/plan',{token,...ask});
  assert.equal(response.status,429);
  assert.equal((await response.json()).code,'monthly_limit');
  assert.equal(sent,0);
});

test('the gateway keeps a named must-see and filters accidental itinerary edits on price questions',async()=>{
  const missing={...plan,mustSee:[]};
  let round=0;
  const generated=await runAgent({...ask,messages:[{role:'user',content:'Plan four days in Chengdu for two adults. Include the Giant Panda Base.'}]},{
    key:'mock',request:async(_url,opts)=>{
      const body=JSON.parse(opts.body);
      if(!round++)return call('build_itinerary',missing);
      const draft=JSON.parse(body.messages.at(-1).content);
      assert.deepEqual(draft.mustSee,['panda-base']);
      assert.ok(draft.days.some(day=>day.stops.includes('panda-base')));
      return reply('Look at your four-day draft.');
    }
  });
  assert.deepEqual(generated.draft.mustSee,['panda-base']);
  assert.equal(generated.draft.people,2);
  round=0;
  const advice=await runAgent({language:'en',draft:generated.draft,regionalSupport:true,
    messages:[{role:'user',content:'How much would it cost to add one night?'}]},{
    key:'mock',request:async(_url,opts)=>{
      const body=JSON.parse(opts.body);
      assert.ok(!body.tools.some(t=>['add_night','revise_day','build_region','build_itinerary'].includes(t.function.name)));
      assert.match(body.messages[0].content,/one more night in Chengdu/);
      if(!round++)return call('add_night',{block:1});
      assert.match(body.messages.at(-1).content,/Read-only/);
      return reply('Here is the estimate.');
    }
  });
  assert.equal(advice.draft,undefined);
  assert.equal(advice.regional,undefined);
});
