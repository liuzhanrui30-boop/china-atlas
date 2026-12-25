import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {milestones} from './home-profile.mjs';

test('the profile records a non-bubbling deferred script load separately from React commits',()=>{
  const document=new EventTarget(), shell=new EventTarget(), root={};
  let time=100, commit, live=false;
  document.getElementById=id=>id==='atlas-shell'?shell:id==='root'?root:live?null:{};
  document.body={};
  root.querySelector=()=>live?{}:null;
  const window=new EventTarget();
  runInNewContext('('+milestones.toString()+')(false)',{
    document,window,performance:{now:()=>time},
    PerformanceObserver:class{observe(){}},
    MutationObserver:class{constructor(fn){commit=fn}observe(){} disconnect(){}},
  });
  document.readyState='interactive';
  document.dispatchEvent(new Event('readystatechange'));
  time=200;
  shell.dispatchEvent(new Event('load'));
  time=250;
  root.firstElementChild={};
  commit();
  time=300;
  live=true;
  commit();
  const result=window.atlasProfile;
  assert.deepEqual([result.parsed,result.scriptLoad,result.firstCommit,result.readyCommit,result.mapCommit,result.bootRemoved],
    [100,200,250,300,300,300]);
});
