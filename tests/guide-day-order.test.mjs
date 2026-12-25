import assert from 'node:assert/strict';
import {test} from 'node:test';
import {publicGuides} from '../deploy/guide-data.mjs';

test('public guides put sights after arrival or an incoming transfer and before departure',t=>{
  // The three-day Beijing example starts in two weeks. Fix its departure
  // on Sunday 10 January so the exact palace assertion always tests an open day.
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-25T04:00:00Z')});
  const guides=publicGuides();
  for(const [lang,arrival,transfer,departure,palace] of [
    ['en','Arrival','Transfer','Departure','Forbidden City'],['zh','抵达','换城','离开','故宫'],
  ]){
    const days=guides.filter(g=>!g.region).flatMap(g=>g[lang].days.map(([,plan])=>plan));
    assert.equal(guides.find(g=>g.path==='city/beijing')[lang].days.at(-1)[1],palace+' · '+departure);
    for(const stage of [arrival,transfer,departure]){
      const withSights=days.filter(plan=>plan.includes(' · ')&&plan.split(' · ').includes(stage));
      assert.ok(withSights.length,stage);
      for(const plan of withSights)assert.equal(plan.split(' · ').at(stage===departure?-1:0),stage,plan);
    }
  }
});

test('the Monday Beijing alternative still appears before departure in both languages',t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-26T04:00:00Z')});
  const beijing=publicGuides().find(g=>g.path==='city/beijing');
  assert.equal(beijing.en.days.at(-1)[1],'Qianmen and Dashilar · Departure');
  assert.equal(beijing.zh.days.at(-1)[1],'前门与大栅栏 · 离开');
});
