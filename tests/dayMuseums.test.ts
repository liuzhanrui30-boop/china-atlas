import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cityIds,places} from '../src/catalog';
import {dayTimeline} from '../src/dayTimeline';
import {buildTrip,openOn,paces} from '../src/planner';
import {loadSightGuides} from '../src/sightGuides';
import {signatures} from '../src/signatures';
import {build,dayCases} from './dayCases';

test('Shaanxi History Museum is fifth and has an open slot even before a Monday departure',async()=>{
  assert.equal(signatures.xian[4],'shaanxi-museum');
  const guides=await loadSightGuides('xian');
  for(const pace of paces)for(const start of ['2027-04-07','2027-04-09']){
    const trip=build([['xian'],4,{pace,start}]);
    const visits=trip.days.flatMap((d,i)=>{
      const view=dayTimeline({trip,catalog:places},i,'en',guides);
      assert.deepEqual(view.conflicts,[]);
      return view.visited.map(s=>({s,date:d.date}));
    });
    for(const id of signatures.xian.slice(0,5)){
      const found=visits.filter(({s})=>s.id===id);
      assert.equal(found.length,1,pace+' '+start+' '+id);
      assert.ok(openOn(found[0]!.s.place!,found[0]!.date));
    }
  }
  const trip=build([['xian'],4,{excluded:['shaanxi-museum']}]);
  for(const [i] of trip.days.entries())assert.ok(!dayTimeline({trip,catalog:places},i).visited.some(s=>s.id==='shaanxi-museum'));
});

test('the reviewed museum alternatives enter the itinerary before minor walks',async()=>{
  const cases=dayCases(),guides=Object.assign({},...await Promise.all(cityIds.map(loadSightGuides)));
  const expected:[number,string[]][]=[
    [3,['yellow-dragon-cave']],[5,['shenzhen-museum','m-plus']],[6,['dunhuang-museum']],[10,['chengdu-museum']],
    [12,['ls-museum']],[15,['hs-museum']],[16,['ly-museum']],[19,['m-plus','hk3']],
    [22,['bj3']],[23,['shaanxi-museum','small-pagoda']],[24,['tower']],[25,['sc3']],
    [31,['shenzhen-museum']],[32,['m-plus']],[44,['ly-museum']],[46,['hs-museum']],[56,['xn-museum']],
  ];
  for(const [index,ids] of expected){
    let trip=cases[index]!;
    if(ids.includes('ly-museum')){
      for(const [i,d] of trip.days.entries())if(d.city==='luoyang'){
        const view=dayTimeline({trip,catalog:places},i,'en',guides);
        assert.ok(!view.visited.some(s=>s.id==='ly-museum')&&view.rainStop?.id!=='ly-museum');
      }
      // Exercise the same itinerary on the same weekdays before the renovation.
      trip=buildTrip({...trip.preferences,start:index===16?'2026-09-06':'2026-09-09'});
    }
    const days=trip.days.map((_,i)=>dayTimeline({trip,catalog:places},i,'en',guides));
    for(const id of ids){
      const matches=days.filter(v=>v.visited.some(s=>s.id===id));
      assert.equal(matches.length,1,index+' '+id);
      const view=matches[0]!,row=view.items.find(r=>r.stop?.id===id)!;
      assert.ok(!row.stop!.closed&&view.rainStop?.id!==id);
      assert.ok(row.start>=(row.stop!.open??0)&&row.end<=(row.stop!.close??1440));
      if(row.stop!.access||row.stop!.place?.reservation)assert.ok(view.book.some(r=>r.label===row.title),id);
    }
  }
});
