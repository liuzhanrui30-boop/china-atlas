import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cities,cityIds} from '../src/catalog';
import local from '../src/localDishes.json';
import {localMenu} from '../src/dayMeals';
import kinds from '../src/dayDishKinds.json';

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
