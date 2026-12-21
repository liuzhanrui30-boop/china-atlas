import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runAgent,input} from '../server/ai-core.mjs';
import {scheduleRegion,viewRegion} from '../server/region-tools.mjs';
import {regionalReply,regionalReview} from '../src/regionAgent.ts';
import {regionalIds,regionalDays,defaultRegionPlan,validRegionPreferences} from '../src/regionPlan.ts';

const ask={language:'en',messages:[{role:'user',content:'Please plan Yunnan for two adults.'}],regionalSupport:true};
const start='2034-04-12';
const route=defaultRegionPlan('yn',start);
const reply=message=>({ok:true,json:async()=>({choices:[{finish_reason:message.content?'stop':'tool_calls',message}]})});
const call=(name,args)=>reply({content:'',tool_calls:[{id:'tool',type:'function',function:{name,arguments:JSON.stringify(args)}}]});
const script=(data,steps)=>{
  let i=0;
  return runAgent(data,{key:'fake',request:async(url,options)=>{
    assert.equal(url,'https://api.deepseek.com/chat/completions');
    const payload=JSON.parse(options.body);
    const step=steps[i++];
    assert.ok(step);
    return step(payload);
  }});
};
test('regional agent reads authoritative stop keys before editing, and corrects infeasible duration',async()=>{
  const result=await script(ask,[
    body=>{assert.ok(body.tools.some(t=>t.function.name==='build_region'));return call('read_region',{id:'yn'})},
    body=>{const read=JSON.parse(body.messages.at(-1).content);assert.equal(read.options.length,4);
      assert.equal(read.schedule.length,6);return call('build_region',{id:'yn',start,people:2,days:2});},
    body=>{assert.match(body.messages.at(-1).content,/takes 6 days/);return call('build_region',{id:'yn',start,people:2,days:6})},
    body=>{const plan=JSON.parse(body.messages.at(-1).content);assert.equal(plan.transfers.length,2);
      assert.match(plan.estimatedGroup,/CNY/);return reply({content:'Check your arrival train station.'})},
  ]);
  assert.deepEqual(result.regional,{...route,people:2});
  assert.equal(result.draft,undefined);
});
test('price questions are read-only, tools reject incompatible edits and keep supported clients isolated',async()=>{
  const outcome=await script({...ask,regional:route},[
    ()=>call('read_region',{id:'yn'}),
    body=>{assert.equal(JSON.parse(body.messages.at(-1).content).start,start);return reply({content:'This is a planning estimate.'})}
  ]);
  assert.equal(outcome.regional,undefined);
  await script({...ask,regionalSupport:undefined},[
    body=>{assert.ok(!body.tools.some(t=>t.function.name==='build_region'));return reply({content:'Legacy response.'})}
  ]);
  for(const patch of [{people:40},{order:['yn0','js1']},{order:['yn0','yn0']},{id:'gx'},{freeAfter:['yn3']},{addDayAfter:3},{days:1},{addresses:{}}]){
    assert.throws(()=>scheduleRegion({id:'yn',...patch},route));
  }
  assert.equal(input.safeParse({...ask,regional:{...route,addresses:{}}}).success,false);
  assert.equal(input.safeParse({...ask,regional:route,regionalSupport:false}).success,false);
  assert.equal(input.safeParse({...ask,regional:route}).success,true);
});
test('all regional guides feed the agent and local changes keep hotel moves and privacy boundaries',()=>{
  for(const id of regionalIds){
    const p=defaultRegionPlan(id,start);
    const original=JSON.stringify(p);
    assert.equal(viewRegion({id},p,'zh').options.length,4);
    const after=regionalReply('Add a free day',p,'en').regional;
    assert.ok(validRegionPreferences(after),id);
    assert.equal(regionalDays(after).length,regionalDays(p).length+1);
    assert.deepEqual(after.order,p.order);
    assert.equal(JSON.stringify(p),original);
    assert.equal(regionalReply('What will the trip cost?',p,'en').regional,undefined);
    assert.equal(regionalReply('Do not add a day',p,'en').regional,undefined);
    assert.equal(regionalReply('改成两个人',p,'zh').regional.people,2);
    assert.equal(regionalReply('20 adults',p,'en').regional.people,20);
    assert.equal(regionalReply('21 adults',p,'en').regional,undefined);
    assert.doesNotMatch(JSON.stringify(regionalReview(p,'en')),/token|invite=|addresses|done\b|rooms-20|entry-20/);
  }
  for(const id of regionalIds){
    const permutations=(order,remaining)=>{
      if(order.length){
        const p=defaultRegionPlan(id,start,order);
        const days=regionalDays(p);
        for(const [index,d] of days.entries()){
          if(d.kind!=='visit')continue;
          const after=regionalReply('Add a free day after day '+(index+1),p,'en').regional;
          const updated=regionalDays(after);
          assert.equal(updated.length,days.length+1,id+order+' day '+(index+1));
          assert.equal(updated[index+1].kind,'free');
          assert.deepEqual(updated.filter(d=>d.kind!=='free').map(d=>d.kind),days.map(d=>d.kind));
        }
      }
      for(const k of remaining)permutations([...order,k],remaining.filter(x=>x!==k));
    };
    permutations([],[0,1,2,3]);
  }
  assert.equal(regionalReply('Start on 2033-02-29',route,'en').regional,undefined);
  assert.equal(regionalReply('第2天后加一天',route,'zh').regional.extra[0],2);
  assert.equal(scheduleRegion({id:'yn',addDayAfter:2},route).extra[0],2);
  assert.match(regionalReply('How much?',defaultRegionPlan('mo',start),'en').content,/MOP/);
  assert.match(regionalReply('How much?',defaultRegionPlan('xz',start),'en').content,/permission/);
});
