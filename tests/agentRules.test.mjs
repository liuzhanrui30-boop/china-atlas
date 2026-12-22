import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runAgent} from '../server/ai-core.mjs';
import {makePlan} from '../src/agent.ts';
import {regionalDays,regionalStays} from '../src/regionPlan.ts';
import {windowMessages} from '../src/dateRequest.ts';

const base={start:'2032-10-16',cities:['beijing','shanghai'],days:6,pace:'Balanced',roundTrip:false,budget:'Comfort',
  interests:['Food'],mustSee:[],excluded:[],details:[],startHour:9};
const call=(name,args)=>({tool_calls:[{id:'mock',type:'function',function:{name,arguments:JSON.stringify(args)}}]});
async function ask(text,steps,state={}){
  let i=0;
  const result=await runAgent({language:'en',messages:[{role:'user',content:text}],...state},{key:'mock',request:async(_,options)=>{
    const messages=JSON.parse(options.body).messages;
    const message=steps[i++](messages);
    return {ok:true,json:async()=>({choices:[{finish_reason:message.tool_calls?'tool_calls':'stop',message}]})};
  }});
  assert.equal(i,steps.length);
  return result;
}
const done=()=>({content:'Here is your updated trip.'});
test('the server applies a booked window, nights and explicit group even if the model sends defaults',async()=>{
  const res=await ask('Plan 4 nights in Beijing and a night in Shanghai, March 1–6 2032 for two adults and a child',[
    ()=>call('build_itinerary',{...base,allocation:[2,4],people:1}),
    messages=>{
      const result=JSON.parse(messages.at(-1).content);
      assert.equal(result.days[0].date,'2032-03-01');
      assert.equal(result.days[5].date,'2032-03-06');
      assert.equal(result.people,3);
      return done();
    }]);
  assert.deepEqual(res.draft.allocation,[4,2]);
  assert.equal(res.draft.children,1);
  assert.match(res.content,/occupancy/);
});

test('wrong length, missed stops and ambiguous dates cannot produce a misleading success message',async()=>{
  for(const [q,plan,warning] of [
    ['Plan China May 1-7 2032',base,windowMessages.fit],
    ['Plan Beijing starting 05/06/2032',base,windowMessages.unclear],
    ['Two nights in Beijing then four nights in Shanghai',base,windowMessages.end],
    ['Plan 6 days in Beijing for 2 adults and kids',base,'How many people'],
    ['Plan Beijing for 6 days',{...base,mustSee:['not-a-sight']},'unchanged'],
  ]){
    const failed=await ask(q,[()=>call('build_itinerary',plan),done]);
    assert.equal(failed.draft,undefined);
    assert.ok(failed.content.includes(warning),q+' '+failed.content);
    assert.doesNotMatch(failed.content,/updated trip/);
  }
  const ok=await ask('Plan a week in China from May 1 through 7, 2032',[
    ()=>call('build_itinerary',base),messages=>{
      assert.ok(JSON.parse(messages.at(-1).content).error);
      return call('build_itinerary',{...base,days:7});
    },done]);
  assert.equal(makePlan(ok.draft).days.at(-1).date,'2032-05-07');
});

test('a date-only shift keeps hand-edited stops and an unrelated cost query is read-only',async()=>{
  const draft={...base,allocation:[3,3],people:3,children:1,excluded:['palace'],details:[{day:2,stops:[],note:'Rest'}]};
  const changed=await ask('Move the trip to 2 May 2032',[()=>call('build_itinerary',{...base,people:1}),done],{draft});
  assert.deepEqual(changed.draft,{...draft,start:'2032-05-02'});
  const keep=await ask('How much would it cost for two adults with one child?',[
    ()=>call('build_itinerary',base),()=>({content:'Price estimate'})],{draft});
  assert.equal(keep.content,'Price estimate');
  assert.equal(keep.draft,undefined);
  const partial=await ask('Plan Beijing, Shanghai May 1–6, 2032',[
    ()=>call('build_itinerary',base),()=>call('build_itinerary',{...base,days:8}),done]);
  assert.equal(partial.draft,undefined);
  assert.equal(partial.content,windowMessages.fit);
});

test('regional scheduling checks actual overnights and preserves them when dates move',async()=>{
  const regionalSupport=true;
  const res=await ask('Yunnan 2 nights in Kunming, 2 nights in Dali and 3 nights in Lijiang for 2 adults and one kid, July 1–8 2032',[
    ()=>call('read_region',{id:'yn'}),()=>call('build_region',{id:'yn',start:'2032-04-01',days:8}),done],{regionalSupport});
  assert.ok(res.regional,res.content);
  assert.equal(res.regional.start,'2032-07-01');
  assert.deepEqual(regionalStays(regionalDays(res.regional)).map(b=>b.nights),[2,2,3]);
  assert.equal(res.regional.people,3);
  assert.match(res.content,/adult rates/);
  const shifted=await ask('改到2032年9月1号',[()=>call('read_region',{id:'yn'}),
    ()=>call('build_region',{id:'yn',people:1,order:['yn0']}),done],{regional:res.regional,regionalSupport});
  assert.deepEqual(shifted.regional,{...res.regional,start:'2032-09-01'});
  const tooShort=await ask('Yunnan May 1-3 2032',[()=>call('read_region',{id:'yn'}),
    ()=>call('build_region',{id:'yn'}),done],{regionalSupport});
  assert.equal(tooShort.regional,undefined);
  assert.equal(tooShort.content,windowMessages.fit);
});
