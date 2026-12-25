import assert from 'node:assert/strict';
import {test} from 'node:test';
import {makePlan,tripSpec} from '../src/agent.ts';
import {places} from '../src/catalog.ts';
import {helperTrip,cityPreferences} from '../src/helperTrip.ts';
import {localAgent} from '../src/localAgent.ts';
import {addNight,planningNotes} from '../src/planAdvice.ts';
import {buildTrip,defaultPreferences,itineraryDays} from '../src/planner.ts';
import {parseTripPrompt} from '../src/tripPrompt.ts';

test('Helper drafts and guided suggestions use the same city dates, sights and warnings',()=>{
  for(const [query,cities,days] of [
    ['Beijing and Xi’an','beijing xian',5],['Shanghai Hangzhou Suzhou','shanghai hangzhou suzhou',5],
    ['Hong Kong Macao','hongkong macao',3],['Hong Kong Shenzhen Guangzhou','hongkong shenzhen guangzhou',5],
    ['Chengdu Chongqing','chengdu chongqing',3],['Beijing Xi’an Chengdu Shanghai','beijing xian chengdu shanghai',10],
  ]){
    const reply=localAgent('Plan '+days+' days in '+query+' from 2030-05-08',undefined,places,'en');
    assert.ok(reply.draft,reply.content);
    const trip=makePlan(reply.draft);
    const manual=buildTrip({...defaultPreferences(days,cities.split(' '),'2030-05-08'),pace:trip.preferences.pace});
    const rows=t=>t.days.map(d=>[d.date,d.city,d.stops]);
    assert.deepEqual(rows(trip),rows(manual));
    for(const note of planningNotes(manual,places,'en'))assert.ok(reply.content.includes(note));
  }
  const zh=localAgent('2030年5月8日出发，北京西安5天',undefined,places,'zh');
  assert.ok(zh.draft,zh.content);
  assert.match(zh.content,/慕田峪长城排不下。增加一天。/);
});

test('an explicit day trip survives Helper edits, including an extra night at the base',()=>{
  for(const [lang,text] of [['en','Plan 4 days in Shanghai with a day trip to Suzhou'],['zh','上海4天，苏州一日游']]){
    const reply=localAgent(text,undefined,places,lang);
    assert.ok(reply.draft?.dayTrip,reply.content);
    assert.match(reply.content,lang==='zh'?/当天往返，不换酒店/:/Return the same day and keep your hotel/);
    const trip=makePlan(reply.draft);
    assert.deepEqual(trip.days.map(d=>d.city),['shanghai','shanghai','suzhou','shanghai']);
    assert.equal(makePlan(tripSpec(trip)).days[2].rail.sameDayReturn,true);
    const saved=helperTrip({kind:'city',item:{trip}});
    assert.equal(itineraryDays(cityPreferences(saved))[2].rail.sameDayReturn,true);
    const extended=makePlan(addNight(reply.draft,0,places));
    assert.deepEqual(extended.days.map(d=>d.city),['shanghai','shanghai','suzhou','shanghai','shanghai']);
    assert.equal(extended.days[2].rail.sameDayReturn,true);
  }
  assert.equal(parseTripPrompt('Plan a 3 day trip from Shanghai to Suzhou').preferences.dayTrip,undefined);
  assert.equal(parseTripPrompt('Plan a day trip to Beijing').preferences.days,1);
  assert.ok(parseTripPrompt('Plan a day trip from Shanghai to Suzhou').issue);
  assert.ok(parseTripPrompt('Plan 4 days in Shanghai with a day trip to Beijing').issue);
});
test('an outing moves off Monday without changing the stay, including after a Helper extension',()=>{
  const pref={...defaultPreferences(4,['wuhan','changsha'],'2030-05-04'),dayTrip:true,departure:'wuhan'};
  const trip=buildTrip(pref);
  assert.deepEqual(trip.days.map(d=>d.city),['wuhan','changsha','wuhan','wuhan']);
  assert.ok(trip.days[1].stops.includes('cs-museum'));
  assert.equal(trip.days[2].kind,'explore');
  const spec=tripSpec(trip);
  const extended=makePlan(addNight(spec,0,places));
  assert.equal(extended.days[1].date,'2030-05-05');
  assert.equal(extended.days[1].rail.sameDayReturn,true);
  assert.ok(extended.days[1].stops.includes('cs-museum'));
});
