import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cities,cityIds} from '../src/catalog';
import {loadCityReading} from '../src/cityReading';
import {dishInfo} from '../src/dayDetails';
import {toChinese} from '../src/language';
import local from '../src/localDishes.json';
import {localMenu} from '../src/dayMeals';
import kinds from '../src/dayDishKinds.json';

test('Pingyao wantuo leaves the grain open and keeps the flour question and gluten warning',async()=>{
  const guide=(await loadCityReading('pingyao'))!.meals.find(m=>m[1].includes('碗托'))!;
  const description=cities.pingyao.dishes!.find(d=>d.chinese==='碗托')!.description;
  const dish=localMenu('pingyao').find(d=>d.chinese==='碗托')!;
  assert.equal(guide[0],'Look for wantuo, a savoury batter steamed in a shallow bowl and cut into strips.');
  assert.ok(dish.usual?.includes('gluten'));
  const en=dishInfo(dish,false)[0]!.value,zh=dishInfo(dish,true)[0]!.value;
  assert.match(en,/Usually contains gluten/);
  assert.match(zh,/通常含麸质/);
  for(const text of [description,en])assert.match(text,/ask which flour is used/i);
  for(const text of [toChinese(description),zh])assert.match(text,/问清用的是什么面/);
  assert.doesNotMatch([...guide,description,toChinese(description),en,zh].join(' '),/wheat|荞|小麦/i);
});

test('41 city menus link to shared, bilingual dishes and retain every catalogue choice',()=>{
  const {menus,dishes}=local;
  assert.equal(cityIds.length,41);
  assert.deepEqual(new Set(Object.keys(menus)),new Set(cityIds));
  assert.deepEqual(new Set(Object.keys(dishes)),new Set(Object.values(menus).flat()));
  const marks=new Set(['pork','beef','seafood','peanuts','gluten','verySpicy']);
  for(const city of cityIds){
    const names=menus[city];
    assert.ok(names.length>=8&&names.length<=10,city);
    assert.equal(names.length,new Set(names).size,city);
    const records=names.map(name=>dishes[name as keyof typeof dishes]);
    assert.equal(records[0]!.kind,'main',city);
    assert.ok(!('onRequest' in records[0]!),city);
    assert.equal(new Set(records.map(r=>r.name)).size,names.length,city);
    for(const d of cities[city].dishes!){
      assert.ok(names.includes(d.chinese),d.chinese);
      assert.equal(localMenu(city).find(r=>r.chinese===d.chinese)?.kind,(kinds[city] as Record<string,string>)[d.chinese]);
    }
    for(const [index,d] of records.entries()){
      assert.equal(d.chinese,names[index]);assert.match(d.chinese,/\p{Script=Han}/u);
      assert.match(d.name,/[A-Za-z]/);assert.match(d.pinyin,/[a-z]/i);
      assert.ok(['main','light','breakfast','dessert','snack'].includes(d.kind));
      assert.equal(d.note.length,2);
      assert.match(d.note[0]!,/[a-z]{3}/);assert.match(d.note[1]!,/\p{Script=Han}/u);
      assert.doesNotMatch(d.note.join(' '),/¥|\bCNY\b|\d+元|\n/);
      assert.ok(d.usual.every(m=>marks.has(m)),d.chinese);
      assert.equal(d.usual.length,new Set(d.usual).size);
      if('halalStyle' in d)assert.ok(!d.usual.some(m=>m==='pork'));
      if('vegetarian' in d)assert.ok(!d.usual.some(m=>['pork','beef','seafood'].includes(m)));
    }
  }
});
