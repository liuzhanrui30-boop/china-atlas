import test from 'node:test';
import assert from 'node:assert/strict';
import {places} from '../src/catalog';
import {buildTrip,defaultPreferences,type Trip} from '../src/planner';
import {recommendedPlan} from '../src/regionPlan';
import {sharedSummary,sharedChanges} from '../src/sharedDays';
import {tripCode,readSharedTrip} from '../src/transfer';
import {canonicalTeamCode,pastedCode} from '../src/teamRoute';
import config from '../src/publicConfig.json';

const encode=(input:unknown)=>'#trip='+encodeURIComponent(JSON.stringify(input));
const fromCode=(code:string)=>JSON.parse(decodeURIComponent(code.slice(6)));
function personal():Trip{
  const trip=buildTrip({...defaultPreferences(5,['beijing']),start:'2030-05-05'});
  trip.days[1]!.stops=['798'];
  trip.days.filter((_,i)=>i!==1).forEach(d=>{d.stops=d.stops.filter(id=>id!=='798')});
  trip.days[1]!.agent={hour:8,startTime:'11:15',original:['798'],note:'PRIVATE AGENT'};
  trip.days[1]!.custom=[{id:'private-1',title:'PRIVATE STOP',note:'PRIVATE NOTE'}];
  trip.stays={beijing:'PRIVATE HOTEL'};
  trip.visited=['PRIVATE VISIT'];trip.checked=['PRIVATE TASK'];
  trip.costs={tickets:98219,other:2,intercity:0};
  Object.assign(trip.preferences,{private:'PRIVATE FUTURE FIELD'});
  return trip;
}
test('travel timing is opt-in and private device details never enter a shared summary or code',()=>{
  const trip=personal(),v1=tripCode(trip),timed=tripCode(trip,true);
  assert.equal(fromCode(v1).v,1);
  assert.equal(fromCode(v1).times,undefined);
  assert.equal(readSharedTrip(v1,places)?.days[1]?.agent,undefined);
  assert.equal(fromCode(timed).v,2);
  assert.deepEqual(fromCode(timed).times,[null,'11:15',null,null,null]);
  const copy=readSharedTrip(timed,places)!;
  assert.equal(copy.days[1]?.agent?.startTime,'11:15');
  assert.equal(copy.days[1]?.agent?.note,undefined);
  assert.equal(tripCode(copy,true),timed);
  assert.equal(canonicalTeamCode(timed,places),timed);
  assert.equal(pastedCode(config.web+'/trips/'+timed),timed);
  assert.equal(canonicalTeamCode(v1,places),v1);
  for(const data of [v1,timed,JSON.stringify(sharedSummary(trip,places,'en'))])assert.doesNotMatch(data,/private|98219/i);
});
test('reject unsupported timing, malformed links, attempts to attach notes, and visits crossing midnight',()=>{
  const body=fromCode(tripCode(personal(),true));
  for(const bad of [{v:1},{v:9},{times:null},{times:Array(5).fill(null)},{times:['10:15']},
    {times:[null,'21:50',null,null,null]},{times:[null,'9:15',null,null,null]},
    {stops:body.stops.map(()=>[])},{times:[null,'20:55',null,null,null],stops:[[],['great-wall'],[],[],[]]},
    {notes:['private']},{preferences:{...body.preferences,other:'private'}}]){
    const code=encode({...body,...bad});
    assert.equal(readSharedTrip(code,places),undefined);assert.equal(canonicalTeamCode(code,places),undefined);
  }
});
test('summaries separate public timing and preference differences from private edits in both languages',()=>{
  for(const lang of ['en','zh'] as const){
    const trip=personal(),device=sharedSummary(trip,places,lang);
    const copy=readSharedTrip(tripCode(trip,true),places)!;
    assert.equal(sharedChanges(sharedSummary(copy,places,lang),device).same,true);
    copy.days[1]!.agent!.startTime='11:30';
    copy.preferences.budget='Premium';
    const diff=sharedChanges(sharedSummary(copy,places,lang),device);
    assert.equal(diff.daysChanged,1);assert.equal(diff.settingsChanged,1);
    assert.equal(diff.days.find(d=>d.changed)?.index,1);
    const yn=recommendedPlan('yn',[0,1,2]);
    const region=sharedSummary(yn,places,lang);
    assert.equal(sharedChanges(region,region).same,true);
    assert.ok(sharedChanges(sharedSummary({...yn,extra:[1]},places,lang),region).daysChanged>0);
    assert.equal(sharedChanges(region).daysChanged,0);
  }
});
