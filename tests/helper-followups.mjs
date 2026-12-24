import assert from 'node:assert/strict';
import {cities} from '../src/catalog.ts';
import {interests} from '../src/planner.ts';
import {tripContext} from '../src/helperTrip.ts';
import {advice} from './booking-advice.mjs';
import {assistant,city,citySource} from './helper-fixture.mjs';
import {reviewEntry} from './helper-review.mjs';

// Keep these cases separate from the first 40 so the existing references
// remain stable. The fixtures provide function calls and text, never plans.
export async function followups(t,kind){
  const entries=[];
  const {ask}=await assistant(t,kind);
  async function run(q,trip,name,args,reply,read=false){
    const calls=[['read_trip',{}],[name,args]];
    const replay=await ask({q,trip,calls,reply});
    if(!read)assert.ok(replay.result.proposal,q+' '+replay.result.content);
    else assert.equal(replay.result.proposal,undefined);
    entries.push(reviewEntry(q,'Reviewer · saved trip',trip,replay));
  }
  for(const id of ['chengdu','hangzhou','beijing','shanghai','xian']){
    for(const interest of interests){
      const q='Replan my five days in '+cities[id].name+' around '+interest.toLowerCase()+'.';
      await run(q,city(id),'replan_trip',{interests:[interest]},'Check the stops and visit times before deciding.');
    }
  }
  const b=city();
  await run('Replan Beijing with less walking.',b,'replan_trip',{lessWalking:true},'Leave time to sit by the lake.');
  const booked=city();
  booked.lockedDates=['2032-04-11'];
  booked.times['2032-04-11']={'visit:great-wall':{minutes:150}};
  for(const [q,name,args] of [
    ['We booked the Great Wall. Slow down the other days.','change_pace',{pace:'Relaxed'}],
    ['Keep our Great Wall booking. We want nature, less walking and vegetarian food.','replan_trip',
      {interests:['Nature'],lessWalking:true,foodNeeds:['vegetarian']}]
  ])await run(q,booked,name,args,'Check the changes on the other days.');
  const closed=city('luoyang');
  closed.days[4].stops=['ly-museum'];
  await run('Skip White Horse Temple on day 3. The museum on day 5 is closed.',closed,'remove_stop',
    {day:3,id:'ly-white-horse'},'Day 3 is free.');
  const late=city();
  late.times['2032-04-13']={'visit:summer-palace':{at:1439}};
  await run('Replace the Great Wall on day 2 with 798. Leave day 4 alone.',late,'replace_stop',
    {day:2,id:'great-wall',with:'798'},'See the factory courtyards at 798.');
  await run('Take Beijing at a relaxed pace.',b,'change_pace',{pace:'Relaxed'},'Keep the Summer Palace for day 4.');
  await run('Stay one more night after the Great Wall visit.',b,'add_night',{day:2},'The extra night is in Beijing.');
  const pair=city();pair.plan.start='2032-04-14';
  await run('Swap Thursday and Friday',pair,'swap_days',{day:2,otherDay:3},'Check the two visit dates before deciding.');
  for(const [q,name,args,reply] of [
    ['Can we skip the Great Wall?','remove_stop',{day:2,id:'great-wall'},'You can keep day 2 free.'],
    ['Make it more relaxed','change_pace',{pace:'Relaxed'},'One park is enough for day 4.'],
    ['Move the Great Wall to Tuesday','move_stop',{day:2,id:'great-wall',toDay:4},'Allow most of Tuesday for Mutianyu.'],
    ['把长城换到周二','move_stop',{day:2,id:'great-wall',toDay:4},'周二留出大半天去慕田峪。'],
    ['帮我把节奏放慢一点','change_pace',{pace:'Relaxed'},'第四天只逛颐和园，留点时间休息。'],
    ['周三下雨怎么办','read_day',{day:5},'周三是离开北京的日子。故宫露天路段多，雨大时可以缩短游览，给去机场留足时间。'],
    ['行程太累了','change_pace',{pace:'Relaxed'},'第四天少去一个园子，下午可以早点回酒店。']
  ]){
    const row={...citySource(),key:'city/review',updated:1};
    if(name==='move_stop')row.item.trip.days[3].stops=[];
    const context=tripContext(row,{lines:[]},q);
    assert.ok(context?.trip,q);
    await run(q,context.trip,name,args,reply,name==='read_day');
  }
  assert.equal(entries.length,35);
  for(const [i,lang] of ['en','zh'].entries()){
    const {ask:question}=await assistant(t,kind);
    for(const pair of advice){
      const q=i?'预订或付款时要注意什么？':'What should I check when booking or paying?';
      const reply=pair[i];
      const replay=await question({q,language:lang,reply});
      assert.equal(replay.result.content,reply);
      entries.push(reviewEntry(q,'Recorded booking advice · '+lang,undefined,replay));
    }
  }
  return entries;
}
