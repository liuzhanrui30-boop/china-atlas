import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places} from '../src/catalog';
import {searchAtlas} from '../src/discovery';
import {admissionText,shortAdmission} from '../src/notices';
import {toChinese} from '../src/language';
import {outingArt} from '../src/outingArt';

test('generic Wall searches have the three sections in order, with specific results preserved',()=>{
  for(const query of ['great wall','Great Wall of China','travel to great wall','长城','万里长城','中国长城'])
    assert.deepEqual(searchAtlas(query,[...places].reverse()).places.map(p=>p.id),['great-wall','badaling','cd-jinshanling']);
  for(const query of ['Badaling Great Wall','八达岭长城'])assert.equal(searchAtlas(query,places).places[0]!.id,'badaling');
});
test('all 283 sight headers use brief bilingual prices and keep the tariff in booking details',()=>{
  assert.equal(places.length,283);
  for(const p of places)for(const zh of [false,true]){
    const short=shortAdmission(p,undefined,zh);
    assert.equal(short,p.price);
    assert.equal(admissionText(p,undefined,zh),p.ticketCny??p.price);
    const label=zh?toChinese(short):short;
    assert.ok(label.length&&label.length<=32,p.id+' '+label);
    if(zh&&/[a-z]/i.test(short))assert.notEqual(label,short);
    assert.match(label,zh?/¥|免费|低价|费用|票价|计价/:/¥|free|cost|fee|price|fare/i,p.id+' '+label);
  }
  for(const [id,price] of [['chimelong-safari','¥300 or ¥350'],['tiananmen-square','Free · book ahead'],['universal-beijing','From ¥350']])
    assert.equal(shortAdmission(places.find(p=>p.id===id)!,undefined,false),price);
});
test('short prices name the charge or the free admission without losing dated exceptions',()=>{
  for(const [id,en,zh] of [
    ['shanghai-disneyland','Price depends on the date','票价按日期而定'],
    ['xingping','Check admission price','请核对入场费用'],
    ['great-wall','Check ticket and transfer fees','请核对门票及接驳费用'],
    ['jiuzhaigou','Check ticket and bus prices','请核对门票和观光车票价'],
    ['ocean-park','Check prices with the park','请向园方查询票价'],
    ['shaanxi-museum','Free general admission','普通参观免费'],
    ['small-pagoda','Free Xi’an Museum and grounds','西安博物院及园区免费'],
    ['sh-museum','Check exhibition prices','核对展览票价'],
  ] as const){
    const place=places.find(p=>p.id===id)!;
    assert.equal(shortAdmission(place,undefined,false),en);
    assert.equal(toChinese(shortAdmission(place,undefined,true)),zh);
  }
  const museum=places.find(p=>p.id==='sh-museum')!;
  assert.equal(shortAdmission(museum,'2027-05-06',false),'Paid entry unless exempt');
  assert.equal(shortAdmission(museum,'2027-05-06',true),'需购票，符合条件者免票');
});

test('all nineteen illustrations use different valid outlines for the native and web covers',()=>{
  const shapes=places.filter(p=>p.outing).map(p=>outingArt(p.id));
  assert.equal(new Set(shapes.map(art=>JSON.stringify(art))).size,19);
  for(const art of shapes)for(const shape of art){
    assert.match(shape.fill,/^#[0-9a-f]{6}$/i);
    assert.ok(shape.points.length>=6&&shape.points.length%2===0&&shape.points.every(Number.isFinite));
  }
  assert.throws(()=>outingArt('unknown'),/Missing illustration/);
});
