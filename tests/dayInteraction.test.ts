import assert from 'node:assert/strict';
import {test} from 'node:test';
import {dismissLayer,horizontalDrag,swipeDay} from '../src/dayInteraction';

test('a repeated or stale close cannot dismiss the parent or a second instance',()=>{
  const notes={kind:'notes'},card={kind:'card'},stack=[notes,card];
  assert.equal(dismissLayer(stack,notes),stack);
  const parent=dismissLayer(stack,card);
  assert.deepEqual(parent,[notes]);
  assert.equal(dismissLayer(parent,card),parent);
  const reopened=[...parent,{kind:'card'}];
  assert.equal(dismissLayer(reopened,card),reopened);
  assert.deepEqual(dismissLayer(parent,notes),[]);
});

test('day swipes leave vertical and diagonal scrolling to the list',()=>{
  for(const [dx,dy] of [[0,180],[20,-100],[-75,65],[90,180],[10,2]] as const){
    assert.equal(horizontalDrag(dx,dy),false);
    assert.equal(swipeDay(dx,dy),0);
  }
  assert.ok(horizontalDrag(20,3));
  assert.equal(swipeDay(50,3),0);
  assert.equal(swipeDay(-90,18),1);
  assert.equal(swipeDay(90,-18),-1);
});
