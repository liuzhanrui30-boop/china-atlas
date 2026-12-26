import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {areaCaption,areaPoint,outingPins,type AreaPoint} from '../src/outingMap';
import {places} from '../src/catalog';
import {distance,points,ride} from '../src/dayTravel';
import {directions} from '../src/services';
import {buildTrip,defaultPreferences} from '../src/planner';
import {dayTimeline} from '../src/dayTimeline';

// Compile-time boundary. A schematic centre cannot satisfy any of the
// normal distance, travel or external directions entry points.
function rejectArea(area:AreaPoint){
  // @ts-expect-error Geographic points for timing are tuples.
  distance(area,area);
  // @ts-expect-error An area cannot supply a Location's point.
  ride({name:'area',point:area},{name:'hotel'},false);
  // @ts-expect-error Directions require an actual address.
  directions(area,'walking');
}
test('eight approximate centres stay in the drawing layer and never supply door times or directions',()=>{
  const expected:Record<string,number[]>={
    jiuzhaigou:[103.9168,33.2690],huanglong:[103.8332,32.7411],badaling:[116.0121,40.3576],
    dujiangyan:[103.6093,31.0034],'mount-qingcheng':[103.5708,30.9003],'mount-emei':[103.3285,29.5444],
    zhujiajiao:[121.0492,31.1163],'ocean-park':[114.1708,22.2348],
  };
  const area=places.filter(p=>areaPoint(p.id));
  assert.deepEqual(area.map(p=>p.id).sort(),Object.keys(expected).sort());
  for(const p of area){
    const [longitude,latitude]=expected[p.id]!;
    assert.deepEqual(areaPoint(p.id),{kind:'area',longitude,latitude});
    assert.equal(points[p.city].sights[p.id],undefined);
    const trip=buildTrip(defaultPreferences(5,[p.city],'2027-01-13'),places,p.id);
    const view=dayTimeline({trip,catalog:places},trip.days.findIndex(d=>d.stops.includes(p.id)));
    assert.equal(view.day.stops[0]!.point,undefined);
    for(const r of view.items.filter(r=>['out','return'].includes(r.id))){
      assert.equal(r.km,undefined);
      assert.equal(r.mode,undefined);
      assert.match(r.context,/allowance|Flexible/);
    }
    for(const z of [true,false]){
      assert.match(outingPins([p],z)[0]!.name,z?/大致区域/:/approximate area/);
      if(p.id==='mount-emei')assert.match(areaCaption(p.id,z)!,z?/报国寺入口约 12/:/12 km from the Baoguo entrance/);
    }
  }
  for(const id of ['wuzhen','zhangye-danxia','zhouzhuang']){
    assert.deepEqual(outingPins([places.find(p=>p.id===id)!],false),[]);
  }
  for(const name of ['dayTravel','dayModel','dayTimeline','outingDays','outingTransport','planner','wayfinding','services'])
    assert.doesNotMatch(readFileSync('src/'+name+'.ts','utf8'),/outingMap|areaPoint/);
});
