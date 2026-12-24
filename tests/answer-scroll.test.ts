import assert from 'node:assert/strict';
import {test} from 'node:test';
import {answerScroll} from '../src/answerScroll';

test('a short request stays below the fixed header even when the answer exceeds the viewport',()=>{
  // Message positions are relative to the scrolling body, below the header.
  assert.equal(answerScroll(598,678,76,16),4);
  assert.equal(answerScroll(598,1400,796,736),724);
  assert.equal(answerScroll(598,640,240,168),42);
  assert.equal(answerScroll(598,420,96,16),0);
});

test('a long request cannot push a reply away, and pending messages still reach the bottom',()=>{
  assert.equal(answerScroll(240,1000,500,120),488);
  assert.equal(answerScroll(240,1000,500),488);
  assert.equal(answerScroll(240,1000,500,520),488);
  assert.equal(answerScroll(240,1000,500,440,true),760);
});

test('a proposal fits above the composer with room below even when its schedule arrives later',()=>{
  const card={top:670,height:350};
  assert.equal(answerScroll(505,1036,555,491,false,card),531);
  // Do not scroll unrelated links below the card into view at its expense.
  assert.equal(answerScroll(505,1300,555,491,false,card),531);
  assert.equal(answerScroll(700,1300,555,491,false,card),479);
  assert.equal(answerScroll(360,1036,555,491,false,card),670);
  assert.equal(answerScroll(350,1036,555,491,false,card),670);
});

test('a long proposal opens at its title, but does not block a pending message',()=>{
  const card={top:600,height:980};
  assert.equal(answerScroll(325,1596,475,411,false,card),588);
  assert.equal(answerScroll(325,1660,475,411,true,card),1335);
  assert.equal(answerScroll(325,989,0,undefined,false,{top:8,height:965}),0);
});
