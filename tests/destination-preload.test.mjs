import {test} from 'node:test';
import assert from 'node:assert/strict';
import {destinationShell} from '../deploy/web-chunks.mjs';

const dir='/china-atlas/_expo/static/js/web/',entry=dir+'index-abc.js';
const groups={start:'__common-012.js',plan:'__plan-abc.js',city:'__city-012.js',later:'__later-321.js'};
const scripts=[entry,...Object.values(groups).map(file=>dir+file),dir+'App-xyz.js',dir+'CityPage-eab.js',dir+'GuideGallery-abc.js'];
const shell='<head><title>China Atlas</title><meta name="robots" content="noindex,nofollow"></head><body><script src="'+entry+'" defer></script></body>';

test('only direct Plan and city pages start their actual Metro scripts in the head',()=>{
  for(const other of ['', 'routes','404','place','trips','guides'])assert.equal(destinationShell(shell,other,entry,groups,scripts),shell);
  for(const route of ['city','plan'])for(const split of [false,true]){
    const list=split?[...scripts,dir+'TripPlanner-777.js']:scripts;
    const head=destinationShell(shell,route,entry,groups,list);
    const links=[...head.matchAll(/<link rel="preload" as="script"[^>]* href="([^"]+)">/g)];
    assert.deepEqual(links.map(m=>m[1]),[entry,dir+groups.start,dir+groups[route],dir+'App-xyz.js',
      ...route==='city'?[dir+'CityPage-eab.js']:split?[dir+'TripPlanner-777.js']:[]]);
    assert.match(links[0][0],/fetchpriority="high"/);
    assert.ok(links.at(-1).index<head.indexOf('<meta name="robots"'));
    assert.equal(head.replace(/<link[^>]+>/g,''),shell);
    assert.doesNotMatch(head,/__later|GuideGallery/);
  }
  assert.throws(()=>destinationShell(shell,'plan',entry,groups,scripts.slice(1)),/Missing destination/);
  assert.throws(()=>destinationShell(shell,'city',entry,groups,[...scripts,dir+'App-other.js']),/Unexpected destination/);
});
