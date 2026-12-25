import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places} from '../src/catalog';
import {findRoutes,regionalHighlight,type FinderInput} from '../src/routeFinder';
import {changeSummary,compareRegions} from '../src/regionChoices';
import {defaultRegionPlan,regionalDays,regionalStays,visitIssues,validRegionPreferences} from '../src/regionPlan';
import {templates} from '../src/planner';
import {previewRoute} from '../src/routeGuide';

const request:FinderInput={theme:'Classic',budget:'Comfort',start:'2031-05-03',people:2,days:7,oneHotel:false};
test('finder ranks real previews and respects time, party, date, interests, and stay limits',()=>{
  for(const theme of ['Classic','Nature','Food & City','Culture'] as const){
    for(const days of [2,3,5,7,14,30]){
      for(const oneHotel of [true,false]){
        const page=findRoutes({...request,days,oneHotel,theme},places);
        assert.ok(page.length>0&&page.length<=3,theme+' '+days);
        for(const entry of page){
          assert.ok(entry.days<=days);
          if(oneHotel)assert.equal(entry.moves,0);
          if(entry.choice.kind==='region'){
            const p=entry.choice.plan;
            assert.ok(validRegionPreferences(p));
            assert.ok(p.order.includes(entry.choice.highlight));
            assert.equal(p.start,request.start);
            assert.equal(p.budget,request.budget);
            assert.equal(p.people,request.people);
            const list=regionalDays(p);
            assert.equal(list.length,entry.days);
            assert.equal(visitIssues(p).length,0);
            assert.equal(regionalStays(list).length-1,entry.moves);
          }else{
            const t=entry.choice.template,{start,people,budget}=request;
            assert.equal(t.category,theme);
            const preview=previewRoute(t,places,{start,people,budget});
            assert.deepEqual(entry.total,preview.estimate.total);
            assert.deepEqual(entry.choice.unpriced,preview.estimate.unpriced);
            assert.equal(entry.choice.cover,preview.cover);
            assert.equal(entry.days,preview.trip.days.length);
          }
        }
      }
    }
  }
});
test('shortlists and dated guides show a real stop, even on compact or substituted routes',()=>{
  for(const start of ['2031-01-04','2031-02-10','2031-06-24','2031-11-28']){
    for(const template of templates){
      const {trip,cover}=previewRoute(template,places,{start});
      const stops=trip.days.flatMap(d=>d.stops);
      assert.ok(stops.length?cover!==null&&stops.includes(cover):cover===null);
    }
  }
  const inner=defaultRegionPlan('nm',request.start);
  assert.equal(regionalHighlight(inner,'Nature'),1);
  assert.equal(regionalHighlight(inner,'Culture'),0);
  assert.equal(regionalHighlight({...inner,order:[3]},'Nature'),3);
});
test('maximum is a hard group ceiling and never compares unrelated currencies or partial totals',()=>{
  assert.deepEqual(findRoutes({...request,limit:1},places),[]);
  for(const limit of [4200,8800,25000,1000000]){
    for(const item of findRoutes({...request,limit,theme:'Food & City'},places)){
      assert.equal(item.currency,'CNY');
      assert.ok(!item.preliminary&&item.total[1]<=limit);
    }
  }
});
test('route changes explain affected bookings, and a comparison avoids unsupported pricing claims',()=>{
  const a=defaultRegionPlan('yn',request.start);
  const revised={...a,people:3};
  assert.deepEqual(changeSummary(a,a,false),[]);
  assert.match(changeSummary(a,revised,false).join(' '),/1 to 3 travellers.*Recheck/);
  assert.match(changeSummary(a,revised,true).join(' '),/住宿需复核/);
  for(const id of ['hk','tw','mo','xz','yn'] as const){
    const b=defaultRegionPlan(id,request.start);
    assert.doesNotMatch(compareRegions([a,b],['A','B'],false).join(' '),/lower/);
  }
});
