import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places,cityIds} from '../src/catalog.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {dayTimeline} from '../src/dayTimeline.ts';
import {isShortRail} from '../src/rail.ts';
import {hotelStays} from '../src/overnights.ts';

function outing(from,to,changes={},pins=[]){
  const p={...defaultPreferences(3,[from,to],'2027-04-10'),dayTrip:true,departure:from,...changes};
  return buildTrip(p,places,pins);
}

test('every directed short hop has a two-visit return on the review weekend, with a gentler one-visit option',()=>{
  let pairs=0;
  for(const a of cityIds)for(const b of cityIds)if(isShortRail(a,b)){
    pairs++;
    for(const [changes,count] of [[{},2],[{pace:'Full'},2],[{pace:'Relaxed'},1],[{people:2,childAges:[4]},1]]){
      const trip=outing(a,b,changes),key=a+' '+b+' '+JSON.stringify(changes);
      assert.deepEqual(hotelStays(trip).map(h=>[h.city,h.nights]),[[a,2]],key);
      assert.equal(new Set(trip.days[1].stops).size,count,key);
      for(const lang of ['en','zh']){
        const {items,conflicts,visited}=dayTimeline({trip,catalog:places},1,lang);
        const get=id=>items.find(i=>i.id===id);
        assert.deepEqual(conflicts,[],key);
        assert.deepEqual(visited.map(v=>v.id),trip.days[1].stops,key);
        const first=items.find(i=>i.stop);
        if(get('journey').end<660){
          assert.ok(first.start<get('lunch').start,key);
          assert.ok(!get('free:lunch')||get('free:lunch').start>=first.end,key);
        }
        assert.ok(get('back-journey').start>=1020,key);
        assert.ok(get('return').end<=1350,key);
        for(let i=1;i<items.length;i++)assert.ok(items[i].start>=items[i-1].end,key);
        assert.ok(get('day-bag')&&!get('checkin')&&!get('pack'),key);
        assert.equal(items.filter(i=>i.kind==='dinner').length,1,key);
      }
    }
  }
  assert.equal(pairs,38);
});

test('a morning garden walk, dinner in Macao and a full pinned visit to the pits',()=>{
  const one=outing('shanghai','suzhou');
  assert.deepEqual(one.days[1].stops,['humble-garden','pingjiang']);
  const two=outing('hongkong','macao');
  const view=dayTimeline({trip:two,catalog:places},1);
  assert.deepEqual(two.days[1].stops,['mo-senado','mo-taipa']);
  assert.ok(view.items.find(i=>i.kind==='dinner').end<=view.items.find(i=>i.id==='back-terminal').start);
  const pinned=outing('luoyang','xian',{},['army']);
  assert.deepEqual(pinned.days[1].stops,['army']);
  const visit=dayTimeline({trip:pinned,catalog:places},1).items.find(i=>i.id==='visit:army');
  assert.equal(visit.end-visit.start,210);
  const late=outing('shanghai','suzhou',{startTime:'10:30'});
  assert.equal(dayTimeline({trip:late,catalog:places},1).items[0].start,630);
});
