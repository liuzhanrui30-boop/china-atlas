import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {makePlan} from '../src/agent.ts';
import {proposalSchema} from '../src/helperTrip.ts';
import {regionalDays,validRegionPreferences,visitIssues} from '../src/regionPlan.ts';
import {daysOf} from '../server/trip-view.mjs';
import {assistant,city,region,start} from './helper-fixture.mjs';
import {reviewEntry,writeReview} from './helper-review.mjs';
import {fullDayRequests,lastRequests,repairRequests} from './helper-replan-cases.mjs';
import {reviewRoundTwo} from './helper-round-two.mjs';
import {followups} from './helper-followups.mjs';

const base={cities:['beijing','shanghai'],start:'2032-05-01',days:6,roundTrip:false,pace:'Balanced',budget:'Comfort',
  interests:['History','Food'],mustSee:[],excluded:[],startHour:9,details:[]};
const chengdu={...base,cities:['chengdu'],start,days:4,people:2};
const yunnan={...region().plan,people:1};
const itinerary=spec=>[['build_itinerary',spec]];
const route=spec=>[['read_region',{id:'yn'}],['build_region',{id:'yn',start,...spec}]];
const rules='agentRules.test.mjs',ai='ai.test.mjs',regional='regionAgent.test.mjs',travel='travelRequests.test.ts';
const old=[
  [rules,'Plan 4 nights in Beijing and a night in Shanghai, March 1–6 2032 for two adults and a child',
    itinerary(base),'Four nights in Beijing, then one in Shanghai.',r=>assert.deepEqual(r.draft.allocation,[4,2])],
  [rules,'Plan China May 1-7 2032',[],'Which cities would you like to visit in those seven days?',/cities/],
  [rules,'Plan Beijing starting 05/06/2032',[],'Do you mean 5 June or 6 May?',/June.*May/],
  [rules,'Two nights in Beijing then four nights in Shanghai',[],'What date will you arrive in Beijing?',/date.*Beijing/],
  [rules,'Plan 6 days in Beijing for 2 adults and kids',[],'How many children will be traveling?',/children/],
  [rules,'Plan Beijing for 6 days',itinerary({...base,cities:['beijing']}),'Six days in Beijing, starting May 1. Does that date suit you?',r=>assert.equal(r.draft.days,6)],
  [rules,'Plan a week in China from May 1 through 7, 2032',itinerary({...base,days:7}),'Beijing and Shanghai fit the week.',r=>assert.equal(makePlan(r.draft).days.at(-1).date,'2032-05-07')],
  [rules,'Move the trip to 2 May 2032',itinerary({...base,start:'2032-05-02'}),'The proposed start is May 2.',r=>assert.equal(r.draft.start,'2032-05-02'),{draft:base}],
  [rules,'Plan Beijing, Shanghai May 1–6, 2032',itinerary(base),'The two cities fit six days.',r=>assert.deepEqual(r.draft.cities,base.cities)],
  [rules,'Yunnan 2 nights in Kunming, 2 nights in Dali and 3 nights in Lijiang for 2 adults and one kid, July 1–8 2032',
    route({days:8}),'The route starts in Kunming on July 1.',r=>assert.equal(regionalDays(r.regional).length,8)],
  [ai,'Plan Chengdu',[],'How many days do you have in Chengdu?',/days.*Chengdu/],
  [ai,'Plan four days in Chengdu for two adults. Include the Giant Panda Base.',itinerary(chengdu),'The panda visit is in the four-day plan.',r=>assert.deepEqual(r.draft.mustSee,['panda-base'])],
  [ai,'How much would it cost to add one night?',[],'Which city should get the extra night?',/city.*night/,{draft:base}],
  [regional,'Please plan Yunnan for two adults.',route({people:2}),'Six days from Kunming to Lijiang.',r=>assert.equal(r.regional.people,2)],
  [regional,'Add a free day',route({addDayAfter:2}),'A free day follows the Stone Forest visit.',r=>assert.deepEqual(r.regional.extra,[2]),{regional:yunnan}],
  [regional,'改成两个人',route({people:2}),'建议两人同行，保留原有路线。',r=>assert.equal(r.regional.people,2),{regional:yunnan}],
  [travel,'Change the group to 3 adults',itinerary({...chengdu,people:3}),'The draft is for three adults.',r=>assert.equal(r.draft.people,3),{draft:chengdu}],
  [travel,'Plan Chengdu for two adults. Include the Giant Panda Base and skip Wuhou Shrine.',itinerary(chengdu),'The panda visit stays in. Wuhou Shrine is left out.',
    r=>{assert.deepEqual(r.draft.mustSee,['panda-base']);assert.deepEqual(r.draft.excluded,['wuhou'])}],
  [travel,'Can we slow down?',itinerary({...chengdu,pace:'Relaxed'}),'A relaxed pace leaves time for breaks.',r=>assert.equal(r.draft.pace,'Relaxed'),{draft:chengdu}],
  [travel,'Skip the Panda Base. Include pandas.',[],'Do you want to skip the Panda Base or visit it?',/skip.*visit/]
];

const b=city(),yn=region(),single=city(),multi=city(),extra=region();
single.days[2].stops=['temple-heaven'];
multi.days.push({city:'shanghai',stops:[]},{city:'shanghai',stops:[]});
extra.plan.extra=[2];
const edits=[
  ['Put Qianmen before the Temple of Heaven on day 3.',b,'move_stop',{day:3,id:'qianmen',position:1},t=>t.days[2].stops[0]==='qianmen'],
  ['Add Qianmen after the temple on day 3.',single,'add_stop',{day:3,id:'qianmen'},t=>t.days[2].stops.at(-1)==='qianmen'],
  ['第三天去掉前门。',b,'remove_stop',{day:3,id:'qianmen'},t=>!t.days[2].stops.includes('qianmen')],
  ['Replace the Great Wall with 798 on day two.',b,'replace_stop',{day:2,id:'great-wall',with:'798'},t=>t.days[1].stops[0]==='798'],
  ['Start the Temple of Heaven at 09:45 on day 3.',b,'change_time',{day:3,id:'temple-heaven',time:'09:45'},t=>t.times['2032-04-12']['visit:temple-heaven'].at===585],
  ['Allow two and a half hours for the Great Wall on day two.',b,'change_length',{day:2,id:'great-wall',minutes:150},t=>t.times['2032-04-11']['visit:great-wall'].minutes===150],
  ['北京这几天节奏调轻松些。',b,'change_pace',{pace:'Relaxed'},t=>t.plan.pace==='Relaxed'],
  ['Move our Beijing trip back by one week.',b,'change_dates',{start:'2032-04-17'},t=>t.plan.start==='2032-04-17'],
  ['Add one night after the Great Wall day.',b,'add_night',{day:2},t=>t.days.length===6&&t.days[2].stops.length>0&&
    t.days[2].stops.every(id=>!b.days.some(d=>d.stops.includes(id)))],
  ['Shorten Beijing by a night and drop day four.',b,'remove_night',{day:4},t=>t.days.length===4&&!t.days.flatMap(d=>d.stops).includes('summer-palace')],
  ['Finish our trip with three days in Shanghai.',b,'add_city',{city:'shanghai',days:3},t=>t.days.slice(5).filter(d=>d.city==='shanghai').length===3],
  ['去掉最后一站上海。',multi,'remove_city',{city:'shanghai'},t=>t.days.every(d=>d.city==='beijing')],
  ['Suggest Dongcheng as our hotel area in Beijing.',b,'change_hotel_area',{day:1,area:'Dongcheng'},t=>t.areas[start]==='Dongcheng'],
  ['Plan day 3 again around parks and nature.',b,'replan_day',{day:3,interests:['Nature']},t=>t.days[2].stops.includes('jingshan')],
  ['Replan for a child and less walking. We prefer nature, vegetarian meals and a lower budget.',b,'replan_trip',
    {children:1,lessWalking:true,foodNeeds:['vegetarian'],interests:['Nature'],budget:'Value'},t=>t.plan.budget==='Value'&&t.needs.children===1&&t.needs.lessWalking&&t.needs.foodNeeds[0]==='vegetarian'],
  ['昆明第二天下雨，把石林换成室内景点。',yn,'replan_day',{day:2,rain:true},t=>t.plan.order[0]===3],
  ['Move the Erhai visit to 10 am on day four.',yn,'change_time',{day:4,id:'yn1',time:'10:00'},t=>t.times['2032-04-13']['visit:yn1'].at===600],
  ['Remove the spare day in Kunming.',extra,'remove_night',{day:3},t=>!t.plan.extra.length],
  ['Add Lijiang after Dali.',region('yn',[2,1]),'add_city',{city:'yn:2'},t=>t.plan.order.join()==='2,1,0'],
  ['大理改住喜洲一带。',yn,'change_hotel_area',{day:4,area:'Xizhou'},t=>t.areas['2032-04-13']==='Xizhou']
];

const reviews=new Map();
for(const compatible of [false,true])for(const backend of ['local','worker']){
 const kind={kind:backend,compatible};
 test(backend+(compatible?' compatible':' default')+' replays 282 travel requests with recorded model calls and replies',async t=>{
  const {ask,usage}=await assistant(t,kind);
  const entries=[];
  assert.equal(old.length,20);assert.equal(edits.length,20);
  assert.equal(new Set([...old.map(r=>r[1]),...edits.map(r=>r[0])]).size,40);
  for(const [file,q,calls,reply,check,state] of old){
    assert.ok(readFileSync(new URL(file,import.meta.url),'utf8').includes(q),q);
    const replay=await ask({q,calls,reply,regionalSupport:true,...state});
    const {result,outputs}=replay;
    if(check instanceof RegExp){
      assert.match(result.content,check);
      assert.match(result.content,/[?？]$/);
      assert.ok(!result.draft&&!result.regional&&!result.proposal);
    }else{
      assert.ok(result.draft||result.regional,q+' '+JSON.stringify(outputs.at(-1)?.error??result));
      if(result.draft)assert.equal(makePlan(result.draft).days.length,result.draft.days);
      else{assert.ok(validRegionPreferences(result.regional));assert.deepEqual(visitIssues(result.regional),[])}
      check(result);
    }
    entries.push(reviewEntry(q,'`tests/'+file+'`',state,replay));
  }
  for(const [q,trip,name,args,check] of edits){
    const before=structuredClone(trip);
    const reply=/\p{Script=Han}/u.test(q)?'这是建议的调整，原行程仍保留。':'The proposed change leaves your saved trip intact.';
    const replay=await ask({q,trip,reply,calls:[['read_trip',{}],[name,args]]});
    const {result,outputs}=replay;
    assert.equal(outputs[0].days.length,daysOf(trip).length);
    assert.ok(result.proposal,q+' '+JSON.stringify(result));
    const proposal=proposalSchema.parse(result.proposal);
    assert.ok(check(proposal.trip),q);
    assert.deepEqual(outputs[1].changes,proposal.changes);
    assert.notDeepEqual(proposal.trip,trip);
    assert.deepEqual(trip,before);
    entries.push(reviewEntry(q,'Saved '+trip.kind+' trip',before,replay));
  }
  assert.equal(usage().answered_today,40);
  assert.equal(usage().free_used,0);
  entries.push(...await followups(t,kind));
  assert.equal(entries.length,135);
  const second=await reviewRoundTwo(t,kind);
  assert.equal(second.length,126);
  entries.push(...second);
  assert.equal(entries.length,261);
  const latest=await assistant(t,kind);
  const cases=lastRequests();
  assert.equal(cases.length,10);
  for(const [q,trip,name,args] of cases){
    const zh=/\p{Script=Han}/u.test(q);
    const replay=await latest.ask({trip,q,language:zh?'zh':'en',calls:name?[[name,args]]:[],
      reply:q===cases[4][0]?tool=>tool.changes.find(line=>line.startsWith('Day 6 ·')):
        name?(zh?'请核对调整后的时间。':'Check the proposed times.'):'请在酒店的预订页面确认房型和日期。'});
    if(name)assert.ok(replay.result.proposal,q+' '+replay.result.content);
    else assert.ok(replay.result.content.endsWith('China Atlas 不代订，也不代付款。\n行程没有改动。'));
    entries.push(reviewEntry(q,'R6i · Saved trip',trip,replay));
  }
  assert.equal(entries.length,271);
  for(const [q,trip,name,args] of fullDayRequests()){
    const zh=/\p{Script=Han}/u.test(q);
    const replay=await latest.ask({trip,q,language:zh?'zh':'en',calls:[[name,args]],
      reply:zh?'请核对调整后的时间。':'Check the proposed times.'});
    assert.ok(replay.result.proposal,q+' '+replay.result.content);
    entries.push(reviewEntry(q,'R6j · Saved trip',trip,replay));
  }
  assert.equal(entries.length,277);
  for(const [q,trip,name,args] of repairRequests()){
    const zh=/\p{Script=Han}/u.test(q);
    const replay=await latest.ask({trip,q,language:zh?'zh':'en',calls:[[name,args]],
      reply:zh?'请核对调整后的时间。':'Check the proposed times.'});
    assert.ok(replay.result.proposal,q+' '+replay.result.content);
    entries.push(reviewEntry(q,'R6k · Saved trip',trip,replay));
  }
  assert.equal(entries.length,282);
  if(compatible){
    assert.deepEqual(entries,reviews.get(backend));
    return;
  }
  reviews.set(backend,entries);
  if(reviews.size===2){
    assert.deepEqual(reviews.get('local'),reviews.get('worker'));
    await writeReview(entries);
  }
});
}
