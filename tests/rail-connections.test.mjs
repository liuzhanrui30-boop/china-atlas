import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cityIds,places} from '../src/catalog.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {dayTimeline} from '../src/dayTimeline.ts';
import {connectionWeight,corridorHours,isShortRail,shortestConnection,train} from '../src/rail.ts';
import {toChinese} from '../src/language.ts';

test('Chengde to Tianjin includes both rail allowances and the change of Beijing stations',()=>{
  for(const [a,b] of [['chengde','tianjin'],['tianjin','chengde']]){
    const rail=train(a,b);
    assert.equal(corridorHours(a,b),4.2);
    assert.equal(connectionWeight(a,b),4.2);
    assert.equal(isShortRail(a,b),false);
    assert.equal(rail.long,false);
    assert.equal(rail.compareFlights,undefined);
    assert.equal(rail.estimate,'Est. 4 hr 12 min · via Beijing, one change');
    assert.match(toChinese(rail.estimate),/估算.*4 小时 12 分钟.*北京.*换乘一次/);
    assert.equal(rail.leaving,train(a,'beijing').leaving);
    assert.equal(rail.arriving,train('beijing',b).arriving);
  }
  assert.equal(corridorHours('chengde','shenyang'),6.5); // Both at Chaoyang.
  assert.equal(corridorHours('chengde','qingdao'),8);
  assert.equal(corridorHours('chengde','shanghai'),undefined);
  assert.equal(train('chengde','shanghai').estimate,'allow roughly 3–8 hours, including possible changes');
  assert.equal(train('guiyang','lijiang').compareFlights,true);
  assert.equal(train('urumqi','kashgar').estimate,'allow a full travel day and check connections');
  assert.equal(corridorHours('taipei','shanghai'),undefined);
});

test('the shortest listed path can use two changes but no third change or extra travel day',()=>{
  const edge=(to,minutes,leaving='main',arriving='main')=>({to,minutes,leaving,arriving});
  // Synthetic graph with no fares or real timetable claims.
  const graph=new Map([
    ['a',[edge('b',35,'origin'),edge('c',200)]],
    ['b',[edge('c',40,'other'),edge('d',380)]],
    ['c',[edge('d',45,'main','end')]],['d',[edge('e',20)]],
  ]);
  assert.deepEqual(shortestConnection(graph,'a','d'),{hubs:['b','c'],minutes:300,leaving:'origin',arriving:'end'});
  graph.get('a').pop();
  assert.equal(shortestConnection(graph,'a','e'),null);
  graph.get('b').shift();
  assert.equal(shortestConnection(graph,'a','d').minutes,475);
  graph.get('b')[0].minutes=386;
  assert.equal(shortestConnection(graph,'a','d'),null);
});

test('dated direct allowances use Hankou and win over inferred paths in either direction',()=>{
  for(const [other,hours,text,station] of [
    ['chongqing',6,'about 4–6 hours','Chongqing North · 重庆北站'],
    ['chengdu',7,'about 5¼–7 hours','Chengdu East · 成都东站'],
  ]){
    assert.equal(train('wuhan',other).estimate,text);
    assert.equal(train(other,'wuhan').estimate,text);
    assert.equal(corridorHours('wuhan',other),hours);
    assert.equal(train('wuhan',other).leaving,'Hankou · 汉口站');
    assert.equal(train(other,'wuhan').arriving,'Hankou · 汉口站');
    assert.equal(train(other,'wuhan').leaving,station);
    assert.equal(train('wuhan',other).arriving,station);
    assert.match(toChinese(text),/小时/);
  }
  assert.equal(corridorHours('wuhan','changsha'),2);
  assert.equal(corridorHours('beijing','chengde'),1.5);
  assert.equal(corridorHours('hongkong','zhangjiajie'),8);
  assert.equal(corridorHours('xining','dunhuang'),9);
  assert.equal(train('guilin','zhangjiajie').compareFlights,undefined);
  for(const a of cityIds)for(const b of cityIds)if(a!==b){
    const leg=train(a,b);
    assert.equal(corridorHours(a,b),corridorHours(b,a));
    if(leg.estimate.startsWith('Est.')){
      assert.ok(corridorHours(a,b)<=8);
      assert.equal(isShortRail(a,b),false);
      assert.doesNotMatch(toChinese(leg.estimate),/[a-z]/i,leg.estimate);
    }
  }
});

test('stored journey text survives while the timeline recalculates the current route',()=>{
  const trip=buildTrip(defaultPreferences(5,['chengde','tianjin'],'2027-04-10'));
  const index=trip.days.findIndex(d=>d.rail);
  Object.assign(trip.days[index].rail,{estimate:'allow roughly 3–8 hours, including possible changes',long:true});
  const original=structuredClone(trip);
  for(const lang of ['en','zh']){
    const t=dayTimeline({trip,catalog:places},index,lang);
    const travel=t.items.find(r=>r.kind==='journey');
    assert.equal(travel.end-travel.start,252);
    assert.match(t.day.leg.note,lang==='zh'?/北京.*换乘一次/:/via Beijing, one change/);
  }
  assert.deepEqual(trip,original);
});
