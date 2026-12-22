import assert from 'node:assert/strict';
import {test} from 'node:test';
import words from '../src/conversation.json';
import labels from '../src/talkLabels.json';
import {languages} from '../src/quickTranslate';
import {answerNumber,categories,offlineMatch,questions,replyChoices,say,savePhrases,starredPhrases,phraseKey} from '../src/conversation';

test('all conversation phrases, pinyin and relevant tap replies agree in every offered language',()=>{
  const ids=categories.flatMap(c=>[...c.ids]).sort((a,b)=>a-b);
  assert.deepEqual(ids,Array.from({length:32},(_,i)=>i));
  for(const item of Object.values(labels)){
    assert.deepEqual(Object.keys(item),['zh',...Object.keys(languages)]);
    assert.ok(Object.values(item).every(v=>v.trim()===v&&v.length>0));
  }
  for(const item of Object.values(words)){
    assert.deepEqual(Object.keys(item),['zh','py',...Object.keys(languages)]);
    assert.ok(Object.values(item).every(v=>v.trim()===v&&v.length>0));
  }
  for(const lang of Object.keys(languages)){
    const list=questions(lang);
    assert.equal(list.length,32);
    for(const q of list){
      assert.ok(q.py);
      assert.deepEqual(offlineMatch(lang,false,q.visitor),q);
      assert.deepEqual(offlineMatch(lang,true,q.chinese),q);
      const {options,numbers}=replyChoices(q.id);
      for(const key of options)assert.equal(offlineMatch(lang,true,say(key,'zh'))?.visitor,say(key,lang));
      assert.ok(numbers.every(field=>say(field,lang).length));
    }
    assert.equal(offlineMatch(lang,true,'测试 11589'),undefined);
  }
  assert.deepEqual(replyChoices(2).numbers,['platform','gate']);
  assert.deepEqual(replyChoices(21).numbers,['clock']);
  assert.ok(replyChoices(13).options.includes('unpaid'));
  assert.equal(offlineMatch('es',true,'还没收到付款')?.visitor,'Aún no hemos recibido el pago.');
  assert.equal(offlineMatch('en',false,'please USE the meter')?.chinese,'请打表。');
});

test('typed amounts and times cannot become different amounts or arbitrary text',()=>{
  assert.equal(answerNumber('clock','９：０３'),'09:03');
  assert.equal(answerNumber('clock','0000'),'00:00');
  assert.equal(answerNumber('clock','۱۴:۲۳'),'14:23');
  assert.equal(answerNumber('minutes','१५'),'15');
  assert.equal(answerNumber('amount','٥٫٨٠'),'CNY 5.80');
  assert.equal(answerNumber('platform','๑๘'),'18');
  for(const invalid of ['24:00','12:60','24','11.45'])assert.equal(answerNumber('clock',invalid),undefined);
  assert.equal(answerNumber('gate','B8'),'B8');
  assert.equal(answerNumber('platform','１０a'),'10A');
  assert.equal(answerNumber('floor','b1'),'B1');
  assert.equal(answerNumber('amount','20,75','TWD'),'TWD 20.75');
  assert.equal(answerNumber('amount','12.50','MOP'),'MOP 12.50');
  assert.equal(answerNumber('amount','12,000'),undefined);
  assert.equal(answerNumber('amount','12.50','ZZZ'),undefined);
  assert.equal(answerNumber('minutes','25'),'25');
  for(const invalid of ['8123912345','-451','1e2.34','', '?.','4,567.89']){
    assert.equal(answerNumber('amount',invalid),undefined);
    assert.equal(answerNumber('minutes',invalid),undefined);
    assert.equal(answerNumber('gate',invalid),undefined);
  }
});

test('favorites write only distinct built-in IDs and reject tampered or unavailable storage',()=>{
  let saved='';
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:()=>saved,setItem:(key:string,value:string)=>{assert.equal(key,'china-atlas:'+phraseKey);saved=value},
  }});
  assert.ok(savePhrases([3,3,31,50,32,-1,1.5,-5]));
  assert.equal(saved,'[3,31]');
  saved='[7,7,{"visitor":"private"},"my address",5]';
  assert.deepEqual(starredPhrases(),[7,5]);
  saved='bad';
  assert.deepEqual(starredPhrases(),[]);
  Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('unavailable')}});
  assert.deepEqual(starredPhrases(),[]);
  assert.ok(!savePhrases([2]));
});
