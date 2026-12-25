import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {compareGeometry,describeLayers,layerTable,paintChunks,rendererWork,watchWrites} from './layer-analysis.mjs';

const event = (name,ts,args={},extra={})=>({name,ts,pid:1,tid:5,ph:'X',args,...extra});
const input = (type,ts)=>event('EventDispatch',ts,{data:{type}});
const windowEvents = [
  event('Layerize',0),input('pointerdown',1),event('FireAnimationFrame',2),event('Layerize',3),
  event('PaintArtifactCompositor::Update',4,{num_paint_chunks:105}),
  event('Layerize',5,{data:{paintChunks:[{},{}]}},{ph:'B'}),
  event('Layerize',6,{}, {ph:'E'}),event('Commit',7),input('pointerup',8),input('touchend',9),
  event('Layerize',10,{paintChunkCount:555}),
  event('PaintArtifactCompositor::Update',4,{num_paint_chunks:444},{tid:2}),
].sort((a,b)=>a.ts-b.ts);

test('only explicit paint chunk evidence in the renderer input window is counted',()=>{
  const {counts,chunks} = rendererWork(windowEvents);
  assert.equal(counts.FireAnimationFrame,1);
  assert.equal(counts.Layerize,2);
  assert.equal(counts.Commit,1);
  assert.deepEqual(chunks.readings,[
    {source:'PaintArtifactCompositor::Update.num_paint_chunks',range:[105,105],samples:1},
    {source:'Layerize.data.paintChunks',range:[2,2],samples:1},
  ]);
  assert.deepEqual(paintChunks([
    event('Paint',1,{data:{nodeId:23}}),event('Layerize',2,{data:{paintOrder:14}}),
    event('PaintController::Commit',3,{cached_paint_chunks:12}),
    event('PaintArtifactCompositor::PendingLayer',4,{num_paint_chunks:1}),
  ]).readings,[]);
  assert.throws(()=>rendererWork([input('pointerdown',1)]),/lift/);
});

const snapshot = {strings:['data-detents','','data-rail'], documents:[{
  nodes:{backendNodeId:[1,2,3,4],parentIndex:[-1,0,1,2],attributes:[[],[0,1],[2,1],[]]},
  layout:{nodeIndex:[0,1,2,3],paintOrders:[0,6,7,7]},
}]};
test('a peak tree counts nested owners once and keeps unowned layers and DOM paint order separate',()=>{
  const sheet = {backendNodeId:2,drawsContent:true}, card = {backendNodeId:4,drawsContent:true};
  const tree = describeLayers(snapshot,[[sheet],[sheet,card,{}]]);
  assert.deepEqual(tree,{total:[1,3],drawing:[1,2],layoutNodes:4,paintOrders:3,
    byOwner:{detents:1,rail:1,unattributed:1}});
  assert.throws(()=>describeLayers(snapshot,[]),/No compositor/);
  const capture = {tree,styles:{inputClips:1},...rendererWork(windowEvents)};
  const before = {app:capture,label:'before'}, now = {label:'after',errors:[],app:{...capture,styles:{inputClips:0}}};
  const table = layerTable(now,before);
  assert.match(table,/Computed · inputClips \| 1 \| 0/);
  assert.match(table,/map · native paint chunks \| — \| —/);
  assert.match(table,/app · paintOrders \| 3 \| 3/);
  assert.match(table,/app · chunks · PaintArtifactCompositor::Update.num_paint_chunks \| 105 \| 105/);
});

test('the audit distinguishes duplicate writes, sheet changes and release work without scheduling frames',t=>{
  const host = new EventTarget(), buttons = [{isConnected:true},{isConnected:true}];
  const layer = {querySelectorAll:()=>buttons.filter(b=>b.isConnected),contains:()=>false,nodeType:1};
  const doc = {querySelector:()=>layer,timeline:{currentTime:15}};
  let visit, disconnected = false;
  class Observer {
    constructor(fn) { visit = fn; }
    observe() {}
    disconnect(){ disconnected = true; }
  }
  for (const [name,value] of Object.entries({MutationObserver:Observer,window:host,document:doc,getComputedStyle:()=>({display:'flex'})})) {
    const prior = Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{value,configurable:true});
    t.after(()=>{ if (prior) Object.defineProperty(globalThis,name,prior); else Reflect.deleteProperty(globalThis,name); });
  }
  const finish = watchWrites();
  const write = {target:layer,attributeName:'style'};
  visit([write]);
  host.dispatchEvent(new Event('pointerdown'));
  visit([write,write,{target:{nodeType:1,closest:s=>s==='[data-detents]'},attributeName:'class'}]);
  doc.timeline.currentTime = 31;
  visit([write]);
  host.dispatchEvent(new Event('pointerup'));
  visit([write]);
  buttons[0].isConnected = false;
  assert.deepEqual(finish(),{frameStamps:2,maxWritesPerStamp:2,input:{'camera.style':3,'sheet.class':1},
    release:{'camera.style':1},removedButtons:1,remainingButtons:1});
  assert.equal(disconnected,true);
});

test('the comparison detects a missing label, changed target order, small button or shifted marker',()=>{
  const targets = [['Shanghai',10,20,44,44],['Suzhou',50,40,54,44]];
  const scene = {viewBox:'10 30 300 200', paths:41, targets};
  assert.equal(compareGeometry(scene,structuredClone(scene)),undefined);
  assert.match(compareGeometry(scene,{...scene,targets:targets.slice(1)}),/count/);
  assert.match(compareGeometry(scene,{...scene,targets:targets.toReversed()}),/order/);
  assert.match(compareGeometry(scene,{...scene,targets:[['Shanghai',10,20,43,44],targets[1]]}),/Small/);
  assert.match(compareGeometry(scene,{...scene,targets:[['Shanghai',11,20,44,44],targets[1]]}),/moved/);
});

test('Discover leaves the camera promoted, clips at the frame and releases idle effects',()=>{
  const css = readFileSync('src/motion.ts','utf8');
  assert.match(css,/html\[data-move\] \[data-tabbar\]\{view-transition-name/);
  assert.match(css,/\[data-detents\]\{contain:strict;transform:none!important/);
  assert.match(css,/\[data-tabbar\] \[data-pop\]\{animation-fill-mode:backwards/);
  assert.match(css,/\[data-offrail\]:not\(:focus-within\)>\[aria-hidden=true\]\{display:none/);
  assert.match(css,/\[data-map-frame\]\{overflow:clip!important;contain:strict/);
  const map = readFileSync('src/AtlasMap.tsx','utf8');
  assert.match(map,/data-map-layer=.*willChange:'transform'/);
  assert.doesNotMatch(map,/ref=\{surface\}.*overflow:'clip'/);
});
