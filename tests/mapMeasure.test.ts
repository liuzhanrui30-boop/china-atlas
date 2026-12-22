import {test} from 'node:test';
import assert from 'node:assert/strict';
import {defaultRegionPlan,regionalIds,regionalGuide} from '../src/regionPlan';
import {regionMapLayout,projectRegion,mapLabels} from '../src/regionMapLayout';
import {distanceText,inverseProject,rulerFor,separation} from '../src/mapMeasure';

test('scale uses km at the current latitude, projection roundtrips and compass follows longitude',()=>{
  assert.ok(Math.abs(separation({lat:0,lon:0},{lat:0,lon:1})-111.195)<.001);
  assert.equal(distanceText(.24,true),'不到 0.5 公里');
  assert.equal(distanceText(1.62,false),'1.6 km');
  assert.equal(distanceText(15.28,true),'15 公里');
  for(const id of regionalIds){
    for(const {location:point} of regionalGuide(id).stops){
      const xy=projectRegion(point);
      const reverse=inverseProject(xy);
      assert.ok(separation(reverse,point)<.00001,id);
      const north=projectRegion({...point,lat:point.lat+.01});
      for(const zoom of [.7,2,9,16,125,900]){
        const scale=rulerFor(xy,zoom,56)!;
        assert.ok(scale.pixels>20&&scale.pixels<=56.01);
        assert.ok(Math.abs(scale.north-Math.atan2(north.x-xy.x,xy.y-north.y)*180/Math.PI)<1e-6,id);
        const real=separation(reverse,inverseProject({...xy,x:xy.x+scale.pixels/zoom}));
        assert.ok(Math.abs(real/scale.km-1)<.025,id);
      }
    }
  }
});

test('compass, scale bar, labels and touch targets stay separate for all region routes',()=>{
  for(const id of regionalIds)for(const w of [190,228,256,330,455,670]){
    for(const close of [true,false]){
      const h=278;
      const plan=defaultRegionPlan(id,'2030-05-02',[0,1,2,3]);
      const {pins}=regionMapLayout(plan,w,h,close);
      const label=regionalGuide(id).stops.map(s=>s.location.label);
      const boxes=mapLabels(pins,label,w,h,0);
      for(const {x,y,width,height} of [...boxes,...pins.map(({center:c})=>({x:c.x-22,y:c.y-22,width:44,height:44}))]){
        assert.ok(x>0&&x+width<w&&y>0&&y+height<h,id+' '+w);
        assert.ok(x>=80||y+height<=h-34,id+' ruler '+w);
        assert.ok(x>=30||y>=40,id+' compass '+w);
      }
    }
  }
});
