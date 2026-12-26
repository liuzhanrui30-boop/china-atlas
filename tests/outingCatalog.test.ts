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
  }
  for(const [id,price] of [['chimelong-safari','¥300 or ¥350'],['tiananmen-square','Free · book ahead'],['universal-beijing','From ¥350']])
    assert.equal(shortAdmission(places.find(p=>p.id===id)!,undefined,false),price);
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
