import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places} from '../src/catalog';
import {adviceOnly,groupSize,groupEdit,explicitSights,protectSelections} from '../src/requestRules';
import {makePlan,type PlanSpec} from '../src/agent';
import {parseTripPrompt} from '../src/tripPrompt';
import {localAgent} from '../src/localAgent';
import {defaultRegionPlan} from '../src/regionPlan';
import {regionalReply} from '../src/regionAgent';
import {money,regionEstimate} from '../src/regionBudget';

const base:PlanSpec={
  cities:['chengdu'],days:4,start:'2032-04-10',roundTrip:false,pace:'Balanced',budget:'Comfort',
  interests:['Nature','Food'],mustSee:[],excluded:[],startHour:9,details:[],
};

test('group sizes are distinct from day counts, prices, age groups and room sizes',()=>{
  for(const [text,n] of [['4 days for three adults',3],['10-day trip for 12 travellers',12],['a party of four',4],
    ['Change the group to 3 adults',3],['改成两个人',2],['成都四天，十二位成人',12],['we are a family of five',5]] as const){
    assert.equal(groupSize(text),n,text);
  }
  for(const text of ['2 days','two adults and a child','每间2个人','3–5 people','2 or 3 adults','CNY 10人民币',
    '2 adults and 2 children','One extra night','plus three travelers','2 people per room','add one adult']){
    assert.equal(groupSize(text),undefined,text);
  }
  assert.equal(groupEdit('Please make it three people.'),3);
  assert.equal(groupEdit('How much for three adults?'),undefined);
  assert.equal(groupEdit('Do not change to 3 adults'),undefined);
  const {preferences}=parseTripPrompt('Four days in Chengdu, for three adults');
  assert.equal(preferences.people,3);
  assert.equal(preferences.days,4);
  assert.match(parseTripPrompt('Beijing for 30 people').issue!,/20/);
});

test('explicit stops survive replanning without pinning a nearby hotel landmark or reversing a negative',()=>{
  const first=protectSelections(undefined,base,'Plan Chengdu for two adults. Include the Giant Panda Base and skip Wuhou Shrine.',places);
  assert.deepEqual(first.mustSee,['panda-base']);
  assert.deepEqual(first.excluded,['wuhou']);
  assert.equal(first.people,2);
  const update=protectSelections(first,{...base,pace:'Relaxed'},'Can we slow down?',places);
  assert.deepEqual(update.mustSee,first.mustSee);
  assert.deepEqual(update.excluded,first.excluded);
  assert.equal(update.people,2);
  const stops=makePlan(update).days.flatMap(d=>d.stops);
  assert.ok(stops.includes('panda-base')&&!stops.includes('wuhou'));
  const skip=protectSelections(update,update,'Remove the Panda Base. Include Wuhou Shrine.',places);
  assert.deepEqual(skip.mustSee,['wuhou']);
  assert.deepEqual(skip.excluded,['panda-base']);
  assert.deepEqual(explicitSights('Stay near the Bund. Avoid crowds at the Panda Base.',places),{require:[],skip:[]});
  assert.deepEqual(explicitSights('不要错过大熊猫基地。',places).require,['panda-base']);
  assert.deepEqual(explicitSights('请保留外滩，不去故宫',places),{require:['bund'],skip:['palace']});
  assert.throws(()=>protectSelections(undefined,base,'Skip the Panda Base. Include pandas.',places),/Conflicting/);
});

test('quote-only prompts and explicit changes have different effects in both planners',()=>{
  const trip={...base,mustSee:['panda-base'],people:2};
  const original=JSON.stringify(trip);
  for(const q of ['What would it cost to add a night in Chengdu?', 'How much for three adults?',
    '成都市多住一晚多少钱？','三个人需要多少钱？']){
    const answer=localAgent(q,trip,places,'en');
    assert.equal(adviceOnly(q),true,q);
    assert.equal(answer.draft,undefined);
    assert.equal(answer.content.match(/CNY/g)?.length,2,q);
  }
  for(const q of ['What if I skip the Panda Base?', 'Do not change my itinerary. Add one night?', 'Should I add one night?', '如果加一晚呢？']){
    assert.equal(adviceOnly(q),true,q);
    assert.equal(localAgent(q,trip,places,'en').draft,undefined,q);
  }
  for(const q of ['Please add one night.', 'Make a plan for two adults. How much will that cost?', '帮我规划一个行程'])assert.equal(adviceOnly(q),false);
  const changed=localAgent('Change to five people.',trip,places,'en').draft!;
  assert.deepEqual(changed,{...trip,people:5});
  assert.equal(JSON.stringify(trip),original);
  const p=defaultRegionPlan('yn','2032-04-10');
  assert.match(regionalReply('Where should we stay?',p,'en').content,/Apr 10\s*–\s*\d+, 2032/);
  assert.match(regionalReply('住哪？',p,'zh').content,/2032年4月10日至\d+日/);
  const price=regionalReply('How much for 3 adults?',p,'en');
  assert.equal(price.regional,undefined);
  assert.ok(price.content.includes(money('CNY',regionEstimate({...p,people:3}).total)));
  assert.match(regionalReply('How much for an extra night in Dali?',p,'en').content,/one more night in Dali/);
  assert.match(regionalReply('How much for another night?',p,'en').content,/Which visit day/);
  assert.equal(regionalReply('Change to five travellers.',p,'en').regional?.people,5);
  assert.equal(regionalReply('请改成五个人',p,'zh').regional?.people,5);
  assert.equal(regionalReply('安排轻松一点',p,'zh').regional?.relaxed,true);
  assert.equal(regionalReply('Make it more relaxed',p,'en').regional?.relaxed,true);
  assert.deepEqual(p,defaultRegionPlan('yn','2032-04-10'));
});
