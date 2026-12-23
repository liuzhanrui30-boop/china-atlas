import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places} from '../src/catalog';
import {regionalIds,regionalGuide,regionalDays,validRegionPreferences,routeBases} from '../src/regionPlan';
import {localAgent} from '../src/localAgent';
import {regionalReply} from '../src/regionAgent';
import {regionRequest} from '../src/regionPrompt';
import {regionFragment} from '../src/regionStore';

const ask=(q:string)=>localAgent(q,undefined,places,'en');

test('blank offline chat opens a valid regional draft in both languages for all 34 areas',()=>{
  for(const id of regionalIds){
    const {region}=regionalGuide(id);
    for(const prompt of ['Plan a regional trip to '+region.name+' for two adults',region.chinese+'地区路线，两个人']){
      const {regional,draft}=ask(prompt);
      assert.ok(validRegionPreferences(regional),prompt);
      assert.equal(regional.id,id);assert.equal(regional.people,2);assert.equal(draft,undefined);
      assert.ok(regionalDays(regional).length);
    }
  }
});

test('offline constraints preserve endpoints, explicit arrival, night counts and direction',()=>{
  for(const text of ['6 days in Yunnan. Start in Kunming, visit Dali and end in Lijiang.','云南六天，两人，昆明进丽江出']){
    const p=ask(text).regional!;
    assert.deepEqual(routeBases(regionalDays(p)),[0,1,2]);
    assert.equal(regionalDays(p).length,6);
  }
  const reverse=ask('6 days in Yunnan from Lijiang to Kunming').regional!;
  assert.equal(regionalDays(reverse)[0]!.base,2);assert.equal(regionalDays(reverse).at(-1)!.end,0);
  const dated=ask('Yunnan from 2032-02-01 to 2032-02-06').regional!;
  assert.equal(dated.start,'2032-02-01');
  assert.equal(regionalDays(dated).at(-1)?.date,'2032-02-06');
  const cruise=ask('5 days in Guangxi with Longji and Li River').regional!;
  assert.ok(cruise.order.includes(2)&&cruise.order.indexOf(2)<cruise.order.indexOf(0));
  assert.equal(regionalDays(cruise).at(-1)?.end,1);
});

test('uncertain dates, exclusions, conflicting length and unsupported combinations never silently swap a place',()=>{
  const wuhan=ask('Three days in Wuhan excluding Yellow Crane Tower').draft!;
  assert.deepEqual(wuhan.cities,['wuhan']);assert.deepEqual(wuhan.excluded,['wh-crane']);
  const hubei=ask('Three days in Hubei excluding Yellow Crane Tower').regional!;
  assert.equal(hubei.id,'hb');assert.ok(!hubei.order.includes(1));
  const js=ask('Plan a trip to Jiangsu without Suzhou Museum').regional!;
  assert.ok(js.order.includes(0)&&!js.order.includes(3));
  for(const prompt of ['Plan 4 days in Yunnan from Kunming to Lijiang via Dali',
    'Plan 4 days in Yunnan 2032-04-01 to 2032-04-10','Plan Yunnan starting 2032-02-30',
    'Harbin Ice Festival in Heilongjiang 2032-07-02 for 4 days',
    'Plan Yunnan for 22 people','Plan six days in Yunnan for two adults and children']){
    const res=ask(prompt);assert.ok(res.content,prompt);assert.equal(res.regional,undefined,prompt);assert.equal(res.draft,undefined,prompt);
  }
  // Two separate borders still make one city trip, with a note for each crossing.
  assert.deepEqual(ask('Plan Hong Kong and Macau').draft?.cities,['hongkong','macao']);
  for(const q of ['4 days in Chengdu for pandas and food','7 days in Beijing, Xi’an and Shanghai','Plan 3 days in Hong Kong']){
    assert.equal(regionRequest(q),undefined);
    assert.ok(ask(q).draft,q);
  }
});

test('one more night can be quoted without editing, then added at the requested base only',()=>{
  const p=ask('Yunnan for 6 days, 2 travelers').regional!;
  const before=regionFragment(p);
  const quote=regionalReply('How much for an extra night in Dali?',p,'en');
  assert.equal(quote.regional,undefined);assert.match(quote.content,/night in Dali/);
  assert.equal(regionalReply('Do not add a night in Dali',p,'en').regional,undefined);
  assert.equal(regionalReply('Add a night in Kunshan',p,'en').regional,undefined);
  const updated=regionalReply('Add a night in Dali',p,'en').regional!;
  assert.equal(regionalDays(updated).find(d=>d.kind==='free')?.end,1);
  assert.equal(regionalDays(updated).length,7);
  assert.equal(regionFragment(p),before);
});
