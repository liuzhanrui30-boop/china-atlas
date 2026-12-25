import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog.ts';
import {buildTrip,templatePreferences,templates} from '../src/planner.ts';
import {previewRoute} from '../src/routeGuide.ts';
import {signatures} from '../src/signatures.ts';

test('every home itinerary includes the first sight in each city and the Wall on every April and October start',()=>{
  assert.equal(templates.slice(0,6).length,6);
  for(const template of templates.slice(0,6)){
    const required=template.cities.map(city=>signatures[city][0]);
    if(template.cities.includes('beijing'))required.push('great-wall');
    for(const month of ['04','10'])for(let d=1;d<=(month==='04'?30:31);d++){
      const date='2027-'+month+'-'+String(d).padStart(2,'0');
      const trip=buildTrip(templatePreferences(template,date));
      for(const id of required)assert.ok(trip.days.some(day=>day.stops.includes(id)),template.name+' '+date+' '+id);
    }
  }
});

test('route previews include the additional hotel night and full-day costs',()=>{
  for(const [index,split,total] of [[0,[3,2,3],[5069,10838]],[4,[3,3],[3521,7381]]]){
    const {bases,estimate,trip}=previewRoute(templates[index],places,{start:'2027-04-10'});
    assert.deepEqual(trip.preferences.allocation,split);
    assert.equal(bases.reduce((n,b)=>n+b.nights,0),trip.days.length-1);
    assert.deepEqual(estimate.total,total);
  }
});
