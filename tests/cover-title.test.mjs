import assert from 'node:assert/strict';
import {test} from 'node:test';
import {titleResult} from './cover-title-fixture.mjs';

// Model the two Chrome reports with a font box extending past the last
// line. Include two runs on the first baseline, as with a fallback font.
function sample(lineHeight,below){
  const top=180,bottom=top+2*lineHeight;
  return {text:'Atlas',color:'rgb(255, 255, 255)',background:'rgba(10, 25, 46, 0.84)',width:320,
    hero:{left:0,right:320,top:0,bottom:360},backing:{left:0,right:320,top:150,bottom:320},
    lineHeight,overhang:{top:1,bottom:below},
    clips:[{left:20,right:300,top,bottom,x:true,y:true}],
    words:[
      {left:20,right:130,top:top-1,bottom:top+lineHeight+below},
      {left:131,right:291,top,bottom:top+lineHeight},
      {left:20,right:180,top:top+lineHeight-1,bottom:bottom+below},
    ]};
}

test('the 84/82 and 68/66 title boxes fit only up to their measured font overhang',()=>{
  for(const height of [41,33])for(const below of [0,2]){
    const m=sample(height,below);
    assert.equal(titleResult(m),2);
    m.clips.push({...m.clips[0],bottom:m.clips[0].bottom-1});
    assert.equal(titleResult(m),'clipped');
    m.clips[1].y=false;
    assert.equal(titleResult(m),2);
    m.clips[1].right=280;
    assert.equal(titleResult(m),'clipped');
  }
});

test('each title fragment must be visible on its backing inside the hero and viewport',()=>{
  const m=sample(41,2);
  assert.equal(titleResult({...m,words:m.words.slice(0,2)}),1);
  for(const [change,reason] of [
    [{clamped:true},'clamped'],[{covered:true},'covered'],[{hidden:true},'missing'],
    [{color:'rgb(0, 0, 0)'},'colour'],[{background:'rgba(10, 25, 46, 0)'},'colour'],
    [{hero:{...m.hero,right:280}},'width'],[{width:280},'width'],
    [{backing:{...m.backing,bottom:260}},'backing'],[{hero:{...m.hero,top:182}},'backing'],
    [{spills:true},'backing'],[{words:[]},'missing'],
  ])assert.equal(titleResult({...m,...change}),reason);
});
