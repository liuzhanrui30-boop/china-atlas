import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog.ts';
import {buildTrip,templatePreferences,templates} from '../src/planner.ts';
import {planningNotes} from '../src/planAdvice.ts';
import {seasonalWarning} from '../src/routeGuide.ts';
import {gapText,signatureAdvice} from '../src/signatureAdvice.ts';
import {guidePlans} from '../deploy/guide-data.mjs';

const winter=templates.find(t=>t.cover==='saint-sophia');
test('Harbin in April explains the winter season with its source and no impossible action',()=>{
  const april=buildTrip(templatePreferences(winter,'2027-04-10'));
  const [gap]=signatureAdvice(april);
  assert.equal(gap.place.id,'ice-snow-world');
  assert.match(gap.place.url,/^https:\/\/www\.cice\.org\.cn\//);
  assert.equal(gap.plan,undefined);
  for(const lang of ['en','zh']){
    const zh=lang==='zh';
    const {message,action}=gapText(gap,zh,s=>s);
    assert.equal(action,undefined);
    assert.match(message,zh?/冬季.*12 月底.*2 月/:/winter.*late December to February/);
    assert.doesNotMatch(message,/doesn’t fit|排不下|Review dates|查看日期/);
    assert.equal(seasonalWarning(winter,april,zh),message);
    assert.deepEqual(planningNotes(april,places,lang),[message]);
    assert.deepEqual(guidePlans().advice(april,zh),[message]);
  }
  const january=buildTrip(templatePreferences(winter,'2027-01-13'));
  assert.deepEqual(signatureAdvice(january),[]);
  assert.ok(january.days.some(d=>d.stops.includes('ice-snow-world')));
  assert.equal(seasonalWarning(winter,january,false),undefined);
});
