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
