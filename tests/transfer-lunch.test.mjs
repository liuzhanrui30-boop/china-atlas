import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places,cityIds} from '../src/catalog.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {isShortRail} from '../src/rail.ts';
import {dayTimeline} from '../src/dayTimeline.ts';

test('a short hop without a hotel protects lunch, the bag pickup and the onward departure',()=>{
  for(const a of cityIds)for(const b of cityIds)if(isShortRail(a,b)){
    const trip=buildTrip(defaultPreferences(2,[a,b],'2027-04-10'));
    for(const lang of ['en','zh']){
      const {items,conflicts}=dayTimeline({trip,catalog:places},1,lang);
      const byId=id=>items.find(i=>i.id===id);
      const key=a+'-'+b,visits=items.filter(i=>i.stop);
      assert.deepEqual(conflicts,[],key);
      assert.ok(visits.length&&visits.every(v=>v.start>=byId('store').end&&v.end<=byId('pickup').start),key);
      assert.equal(items.filter(i=>i.kind==='lunch').length,1,key);
      assert.ok(byId('lunch').start<=840,key);
      if(['hongkong-macao','shanghai-hangzhou'].includes(key))assert.ok(byId('lunch').end<=visits[0].start,key);
      assert.ok(byId('pickup').end<=byId('out').start,key);
      assert.equal(items.at(-1).end,1290);
    }
  }
});
