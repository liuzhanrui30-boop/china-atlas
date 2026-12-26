import assert from 'node:assert/strict';
import {test} from 'node:test';
import {EventEmitter} from 'node:events';
import {alternating, failures, medians, stepMedian} from './home-speed-browser.mjs';
import {requests, waterfall, timings} from './home-timing.mjs';

test('a comparison alternates five cold visits per build, keeping the original standalone medians and limits',async()=>{
  const order=[];
  const runs=await alternating(['previous','current'],async(b,i)=>{
    order.push(b+i);
    return {lcp:i*1000,cls:.01*i,usable:(6-i)*1000,firstPhoto:i,ms:i*500,offline:(6-i)*8000};
  });
  assert.deepEqual(order,Array.from({length:5},(_,i)=>['previous'+(i+1),'current'+(i+1)]).flat());
  for(const samples of runs){
    const home=medians(samples,5);
    assert.deepEqual(home,{lcp:3000,cls:.03,usable:3000,firstPhoto:3});
    assert.deepEqual(stepMedian(samples,5),{ms:1500,offline:24000});
    assert.deepEqual(failures({...home,lcp:4001,cls:.0501,usable:3001}),['lcp','cls','usable']);
    assert.throws(()=>medians(samples));
    assert.throws(()=>stepMedian(samples));
  }
  assert.deepEqual(await alternating(['current'],(_,i)=>i),[[1,2,3]]);
});

test('the per-run waterfall reports priority, completed and in-flight requests and distinct load and commit times',()=>{
  const session=new EventEmitter(),url=new URL('http://127.0.0.1:8077/atlas/');
  const rows=requests(session,url);
  for(const [requestId,path,stamp] of [['1','','0'],['2','index-abc.js?omit=private','0.2'],['3','water-x.js','2.9'],['4','App-xyz.js','4']]){
    session.emit('Network.requestWillBeSent',{requestId,timestamp:8+Number(stamp),type:requestId==='1'?'Document':'Script',
      request:{url:new URL(path,url).href,initialPriority:'High',isLinkPreload:requestId==='2'},initiator:{type:'parser'}});
  }
  session.emit('Network.resourceChangedPriority',{requestId:'2',timestamp:8.45,newPriority:'VeryHigh'});
  session.emit('Network.responseReceived',{requestId:'2',timestamp:8.37,response:{status:200}});
  session.emit('Network.loadingFinished',{requestId:'2',timestamp:10,encodedDataLength:244000});
  const network=waterfall(rows,[{name:'index-abc.js',start:200,first:370,end:2001,bytes:243000}],8,3000);
  assert.deepEqual(network.map(r=>r.name),['document','index-abc.js','water-x.js']);
  const entry=network[1];
  assert.equal(entry.via,'preload');
  assert.equal(entry.priority,'High>VeryHigh@450');
  assert.equal(entry.bodyBytes,243000);
  assert.equal(network[2].end,null);
  assert.equal(network[2].status,'pending');
  assert.doesNotMatch(JSON.stringify(network),/private/);
  const result=timings({entry,network,scriptLoad:2420,firstCommit:2530,metrics:{usable:2880}});
  assert.deepEqual([result.entryEnd,result.entryLoaded,result.firstCommit,result.usable],[2001,2420,2530,2880]);
});
