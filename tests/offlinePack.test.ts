import {test} from 'node:test';
import assert from 'node:assert/strict';
import {photoPack,bytesOf,byteLabel} from '../src/offlinePack';

const base='/china-atlas';
const pack=[
  {path:base+'/assets/palace.jpg',bytes:180253,guides:['city/beijing','place/palace'],stop:'bj0'},
  {path:base+'/assets/wall.jpeg',bytes:268765,guides:['place/wall'],stop:'bj1'},
  {path:base+'/assets/hutong.jpg',bytes:173960,guides:['place/hutong'],stop:'bj2'},
  {path:base+'/assets/beihai.png',bytes:123982,guides:['place/beihai'],stop:'bj3'},
  {path:base+'/assets/bund.jpg',bytes:999999,guides:['city/shanghai','place/bund'],stop:'sh0'},
];
test('a saved city trip takes the union of city and sight photos once, independent of custom stops',()=>{
  const items=photoPack(pack,base,{days:[
    {city:'beijing',stops:['palace','wall','custom']},{city:'beijing',stops:['wall']},{city:'shanghai',stops:[]}
  ]});
  assert.deepEqual(items,[pack[0],pack[1],pack[4]]);
  assert.equal(byteLabel(bytesOf(items)),'1.4 MB');
  assert.equal(byteLabel(bytesOf([])),'0 KB');
});
test('a regional pack needs all four distinct indexed stops, including alternatives',()=>{
  assert.deepEqual(photoPack(pack,base,{region:'bj'}),pack.slice(0,4));
  assert.throws(()=>photoPack(pack,base,{region:'sh'}));
  assert.throws(()=>photoPack([...pack.slice(0,3),{...pack[3],stop:'bj2'}],base,{region:'bj'}));
});
test('the Inner Mongolia pack contains exactly its three photos and no museum download',()=>{
  const region={region:'nm'};
  const photos=pack.slice(0,3).map((photo,i)=>({...photo,stop:'nm'+i}));
  assert.deepEqual(photoPack(photos,base,region),photos);
  assert.deepEqual(photoPack([...photos,{...pack[3]!,stop:'nm3'}],base,region),photos);
  assert.throws(()=>photoPack(photos.slice(1),base,region));
  assert.throws(()=>photoPack([...photos.slice(1),{...pack[0]!,stop:'nm2'}],base,region));
});
test('invalid or duplicate offline assets cannot initiate downloads',()=>{
  for(const path of ['https://evil.example/a.jpg',base+'/assets/../x.jpg',base+'/assets/../x.js','/x/assets/a.jpg',
    base+'/assets/x.jpg?token=example',base+'/api/me.jpg',base+'/assets/%2f.jpg']){
    assert.throws(()=>photoPack([{path,bytes:1000}],base));
  }
  for(const entry of [{...pack[0],bytes:0},{...pack[0],bytes:Infinity},{...pack[0],guides:'city/beijing'}]){
    assert.throws(()=>photoPack([entry],base));
  }
  assert.throws(()=>photoPack([pack[0],pack[0]],base));
});
