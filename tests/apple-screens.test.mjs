import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkFrame,checkPng,duo,screenProblems,screenSets} from '../tools/apple-screens.mjs';

test('every store frame rejects a visible warning even if the wording or the container changes',()=>{
  for(const text of ["Mutianyu Great Wall doesn't fit. Add a day","Mutianyu Great Wall doesn’t fit.","慕田峪长城排不下。增加一天"]){
    assert.throws(()=>checkFrame('02-trip',[{text,warning:false}]),/visible warning/);
  }
  assert.throws(()=>checkFrame('06-yunnan',[{text:'New wording',warning:true}]),/06-yunnan.*visible warning/);
  checkFrame('02-trip',[{text:'Classic China · 8 days',warning:false}]);
});

test('six distinct views per language at both iPhone sizes, with Duo kept separate',()=>{
  for (const [sets,expected] of [[screenSets(),[[1320,2868],[1206,2622]]],
    [screenSets(duo),[[1398,2034],[2007,2853]]]]) {
    assert.equal(sets.length,4);
    assert.equal(new Set(sets.flatMap(s=>s.files)).size,24);
    for (const [width,height] of expected) for (const lang of ['en','zh']) {
      const set=sets.find(s=>s.lang===lang && s.width===width && s.height===height);
      assert.deepEqual(set.viewport,{width:width/3,height:height/3});
      assert.equal(set.files.length,6);
      for (const file of set.files) {
        assert.ok(file.startsWith(width+'x'+height+'/'+lang+'-'));
        assert.match(file,/\.png$/);
      }
    }
  }
  const missing=screenProblems(()=>undefined);
  assert.equal(missing.length,4);
  assert.ok(missing.every(line=>line.startsWith('Missing 6 ')));
});

test('the screenshot check rejects a wrong size, truncation, alpha, transparency and repeated frames',()=>{
  // Exercise the container checks on an existing RGB asset, never a mock store screenshot.
  const png=readFileSync('assets/icon.png');
  assert.ok(checkPng(png,1024,1024));
  assert.ok(!checkPng(png,1320,2868));
  assert.ok(!checkPng(png.subarray(0,-1),1024,1024));
  const alpha=Buffer.from(png);alpha[25]=6;
  assert.ok(!checkPng(alpha,1024,1024));
  const transparent=Buffer.concat([png.subarray(0,33),Buffer.from('0000000674524e5300000000000000000000','hex'),png.subarray(33)]);
  assert.ok(!checkPng(transparent,1024,1024));
  const duplicates=screenProblems(()=>png,[[1024,1024]]);
  assert.equal(duplicates.length,11);
  assert.ok(duplicates.every(line=>line.startsWith('Duplicate screenshot')));
});
