import assert from 'node:assert/strict';
import {test} from 'node:test';
import {advance,begin,editLine,type Flow} from '../src/planFlow';
import {planHistory,planTrail} from '../src/planHistory';

const dates:Flow={step:2,answers:{...begin({city:'chengdu'}).answers,start:'2030-05-08',days:7}};
const summary:Flow={...dates,step:7};
const path='/china-atlas/plan';

// Model separate history entries, including the browser's structured clone.
// Traversals deliver popstate only after the initiating action returns.
function session(caller=true) {
  const entries=caller ? [{state:{chinaAtlas:{route:{name:'trips'},depth:0}},url:'/trips/'}] : [];
  entries.push({state:{chinaAtlas:{route:{name:'plan'},depth:Number(caller)}},url:path});
  let i=entries.length-1,delta=0;
  let shown:Flow|undefined;
  let exited=false;
  const history:Pick<History,'state'|'pushState'|'replaceState'|'go'>={
    get state(){return entries[i]!.state},
    pushState(state,_,url){entries.splice(++i,Infinity,{state:structuredClone(state),url:String(url)})},
    replaceState(state,_,url){entries[i]={state:structuredClone(state),url:String(url)}},
    go(by){assert.equal(delta,0);delta=by!},
  };
  function load() {
    shown=undefined;
    return planHistory(history,path,false,flow=>{shown=flow},()=>{exited=true});
  }
  let nav=load();
  function flush() {
    while(delta) {
      i+=delta;
      delta=0;
      assert.ok(entries[i],'out-of-bounds browser traversal');
      if(!nav.pop(history.state))exited=true;
    }
  }
  return {get nav(){return nav}, get shown(){return shown}, get exited(){return exited},
    get url(){return entries[i]!.url}, entries,history,flush,
    reload(){nav=load()},move(by:number){history.go(by);flush()}};
}

test('continuing on a new Trips entry reconstructs the earlier questions without storing answers in history',()=>{
  const s=session();
  s.nav.navigate(dates);
  assert.equal(s.entries.length,3);
  assert.equal(new Set(s.entries.map(e=>e.url)).size,3);
  assert.doesNotMatch(JSON.stringify(s.entries),/chengdu|2030|answers|pins/);
  s.move(-1);
  assert.equal(s.shown?.step,1);
  assert.deepEqual(s.shown?.answers.cities,['chengdu']);
  s.move(1);
  assert.deepEqual(s.shown,dates);
  s.move(-1);s.move(-1);
  assert.equal(s.exited,true);
  assert.equal(s.url,'/trips/');
});

test('reload reuses the current visit, repeated Back and Forward preserve the latest answers',()=>{
  const s=session();
  const party={...advance(dates),answers:{...dates.answers,people:2,childAges:[4]}};
  s.nav.navigate(party);
  s.reload();
  s.nav.navigate(party);
  assert.equal(s.entries.length,4);
  s.nav.back();s.flush();
  assert.equal(s.shown?.step,2);
  s.move(-1);
  assert.equal(s.shown?.step,1);
  s.move(1);s.move(1);
  assert.deepEqual(s.shown,party);
  s.move(-1);
  s.nav.navigate({...dates,answers:{...dates.answers,days:5}});
  s.move(1);
  assert.equal(s.shown?.answers.days,5);
  assert.equal(s.url,path+'#plan-1');
});

test('Back on resume leaves the old visit, restart removes the old Forward path',()=>{
  for (const viaBrowser of [true,false]) {
    const s=session();
    s.nav.navigate(summary);
    s.reload();
    if(viaBrowser)s.move(-1);
    else {s.nav.back();s.flush()}
    assert.ok(s.exited);
    assert.equal(s.url,path);
  }
  const s=session();
  s.nav.navigate(summary);s.reload();
  s.nav.navigate(begin());s.flush();
  assert.deepEqual(s.shown,begin());
  s.move(1);
  assert.deepEqual(s.shown,begin());
  assert.equal(s.url,path);
  s.move(-1);
  assert.equal(s.url,'/trips/');
});

test('quiz, route copy and summary edits use the same Back order as the in-app control',()=>{
  const quiz:Flow={...begin(),quiz:{question:3,choices:[0,1,1]}};
  assert.deepEqual(planTrail(quiz,false).map(f=>f.quiz?.question),[undefined,0,1,2,3]);
  const route=begin({routeId:'jiangnan-gardens',start:'2030-05-08'});
  assert.deepEqual(planTrail(advance(advance(route),true),false).map(f=>f.step),[2,3,7]);
  const line=editLine(summary,3);
  const edit={...line,answers:{...line.answers,people:5}};
  assert.deepEqual(planTrail(edit,true).map(f=>f.step),[7,3]);
  const s=session();
  s.nav.navigate(edit);
  s.move(-1);
  assert.equal(s.shown?.step,7);
  assert.equal(s.shown?.answers.people,undefined);
  s.move(1);
  s.nav.navigate(advance(edit));s.flush();
  assert.equal(s.shown?.answers.people,5);
  assert.equal(s.shown?.step,7);
  s.move(-1);
  assert.equal(s.shown?.step,6);
});

test('creating from a direct or in-app entry removes the whole planner branch before opening the trip',()=>{
  for (const caller of [false,true]) {
    const s=session(caller);
    s.nav.navigate(summary);
    s.nav.finish(caller,()=>{
      if(!caller)s.history.replaceState({chinaAtlas:{route:{name:'discover'},depth:0}},'','/');
      s.history.pushState({chinaAtlas:{route:{name:'trips'},tripId:'new',depth:1}},'','/trips');
    });
    s.flush();
    assert.deepEqual(s.entries.map(e=>e.url),[caller?'/trips/':'/','/trips']);
    assert.doesNotMatch(JSON.stringify(s.entries),/planCursor/);
  }
});
