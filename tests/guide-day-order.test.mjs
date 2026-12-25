import assert from 'node:assert/strict';
import {test} from 'node:test';
import {publicGuides} from '../deploy/guide-data.mjs';

test('public guides put sights after arrival or an incoming transfer and before departure',t=>{
  const guides=publicGuides();
  // The planner starts two weeks from today. Keep the live guide sweep and
  // check both sides of the Forbidden City's Monday closure deterministically.
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-25T04:00:00Z')});
  const beijing=()=>publicGuides().find(g=>g.path==='city/beijing');
  const sunday=beijing();
  t.mock.timers.setTime(Date.parse('2026-12-26T04:00:00Z'));
  const monday=beijing();
  for(const [lang,arrival,transfer,departure,palace] of [
    ['en','Arrival','Transfer','Departure','Forbidden City'],['zh','抵达','换城','离开','故宫'],
  ]){
    const days=guides.filter(g=>!g.region).flatMap(g=>g[lang].days.map(([,plan])=>plan));
    assert.equal(sunday[lang].days.at(-1)[1],palace+' · '+departure);
    assert.equal(monday[lang].days.at(-2)[1].split(' · ')[0],palace);
    assert.equal(monday[lang].days.at(-1)[1],(lang==='en'?'Qianmen and Dashilar':'前门与大栅栏')+' · '+departure);
    for(const stage of [arrival,transfer,departure]){
      const withSights=days.filter(plan=>plan.includes(' · ')&&plan.split(' · ').includes(stage));
      assert.ok(withSights.length,stage);
      for(const plan of withSights)assert.equal(plan.split(' · ').at(stage===departure?-1:0),stage,plan);
    }
  }
});
