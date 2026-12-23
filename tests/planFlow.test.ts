import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cityIds, places, type CityId} from '../src/catalog';
import {holidaysDuring} from '../src/holidays';
import {
  advance, backStep, begin, canAdvance, chooseCities, chooseEndpoint, dateProblem, draftKey, editLine, preferences,
  quieterStart, remember, resize, resume, scope, selectDate, suggestions, themes, type Answers, type Flow,
} from '../src/planFlow';
import {buildTrip, defaultPreferences, nextDate, templatePreferences, templates, tripRoute} from '../src/planner';
import {routeId} from '../src/routeLookup';
import {isTrip, loadTrips, persistTrips, saveTrip} from '../src/tripsStore';
import {tripHub} from '../src/tripHub';
import {parseTripPrompt} from '../src/tripPrompt';
import {toChinese} from '../src/language';

const today='2030-05-06';
const single=begin({city:'beijing'}).answers;
const dated:Answers={...single,start:'2030-05-08',days:5};
const details:Answers={...dated,people:3,childAges:[4],seniors:1,mobility:'wheelchair',
  pace:'Full',interests:['Nature'],foodNeeds:['halal'],startTime:'08:00',
  hotel:'Premium',budget:'Value',arrivalPoint:'T3',departurePoint:'South',arrivalTime:'16:00',departureTime:'12:00',pins:['palace']};

test('a generic request cannot silently select a classic route in the offline planner',()=>{
  for (const request of ['Plan a China trip for seven days','帮我规划中国七日游']) {
    const parsed=parseTripPrompt(request);
    assert.equal(parsed.issue,'Which city would you like to visit?');
    assert.equal(toChinese(parsed.issue),'想去哪个城市？');
    assert.equal(parsed.summary,'');
    assert.doesNotMatch(parsed.notes.join(' '),/classic route|example/i);
  }
});

test('a direct, Discover, Trips or sight entry has no selected cities, dates or preferences',()=>{
  for (const entry of [{},{place:'palace'}]) {
    const first=begin(entry);
    assert.deepEqual(first,{step:1,answers:{cities:[],pins:[]}});
    assert.equal(canAdvance(first,today),false);
    assert.equal(preferences(first.answers,today),undefined);
    assert.equal(backStep(first),undefined);
  }
  for (const city of cityIds) assert.deepEqual(begin({city}).answers,{cities:[city],pins:[]});
});

test('six distinct cities at most, removal clears orphan pins and arrival details, including the final city',()=>{
  const six=cityIds.slice(0,6);
  const a=chooseCities({...details,arrival:'beijing'},six,places);
  assert.deepEqual(a.cities,six);
  assert.equal(chooseCities(a,[...six,'guilin'],places),a);
  assert.equal(chooseCities(a,['xian','xian'],places),a);
  const empty=chooseCities(a,[],places);
  assert.deepEqual(empty.pins,[]);
  assert.equal(empty.arrivalPoint,undefined);
  assert.equal(empty.arrivalTime,undefined);
  assert.equal(canAdvance({step:1,answers:empty},today),false);
});

test('the six themes and three questions lead to two selectable sets for every answer combination',()=>{
  assert.deepEqual(themes.map(row=>row[0]),['First visit','Food','Nature','History','Beaches','Winter']);
  const outcomes=new Set<string>();
  for (const interest of [0,1,2]) for (const setting of [0,1]) for (const moving of [0,1]) {
    const pairs=suggestions([interest,setting,moving]);
    assert.equal(pairs.length,2);
    assert.notDeepEqual(pairs[0],pairs[1]);
    assert.ok(pairs.every(pair=>pair.length===moving+1 && pair.every(id=>cityIds.includes(id))));
    outcomes.add(JSON.stringify(pairs));
  }
  assert.equal(outcomes.size,12);
  let flow:Flow={...begin(),quiz:{question:3,choices:[1,0,1]}};
  for (const question of [2,1,0]) {
    flow=backStep(flow)!;
    assert.equal(flow.quiz?.question,question);
    assert.deepEqual(flow.quiz.choices,[1,0,1]);
  }
  assert.deepEqual(backStep(flow),{...begin(),quiz:undefined});
});

test('endpoint details follow their actual city and keep an existing split when the city stays the same',()=>{
  const a:Answers={...details,cities:['beijing','xian'],allocation:[2,3]};
  const explicit=chooseEndpoint(a,'arrival','beijing');
  assert.equal(explicit.arrivalPoint,'T3');
  assert.deepEqual(explicit.allocation,a.allocation);
  const loop=chooseEndpoint(explicit,'departure','beijing');
  assert.equal(loop.arrivalPoint,'T3');
  assert.equal(loop.departurePoint,undefined);
  assert.equal(loop.departureTime,undefined);
  assert.equal(loop.allocation,undefined);
  assert.deepEqual(tripRoute(preferences(loop,today)!),['beijing','xian','beijing']);
  const changed=chooseCities(a,['beijing','shanghai'],places);
  assert.equal(changed.arrivalTime,'16:00');
  assert.equal(changed.departureTime,undefined);
});

test('range selection is inclusive, reversible across months, and dates or duration really are required',()=>{
  const check=(answers:Answers)=>canAdvance({step:2,answers},today);
  assert.equal(check(single),false);
  const first=selectDate(single,'2030-05-31',false,today);
  assert.equal(check(first),false);
  assert.equal(check({...first,days:31}),false);
  assert.equal(check({...first,start:'2029-02-01',days:1}),false);
  assert.equal(check(selectDate(first,'2030-05-31',false,today)),true);
  assert.equal(selectDate(first,'2030-05-31',false,today).days,1);
  assert.equal(selectDate(first,'2030-06-29',false,today).days,30);
  assert.equal(selectDate(first,'2030-06-30',false,today),first);
  const earlier=selectDate(first,'2030-05-30',false,today);
  assert.equal(earlier.days,undefined);
  const both=selectDate(earlier,'2030-06-02',false,today);
  assert.equal(both.days,4);
  assert.equal(check(both),true);
  assert.equal(check({...single,flexible:true}),false);
  const flexible={...single,flexible:true,days:6};
  assert.equal(check(flexible),true);
  assert.equal(preferences(flexible,today)?.start,nextDate(today,14));
  assert.equal(preferences({...flexible,month:'2030-05'},today)?.start,today);
  assert.equal(preferences({...flexible,month:'2031-02'},today)?.start,'2031-02-01');
});

test('short trips and busy holiday windows have a single valid correction',()=>{
  const a:Answers={...dated,cities:['beijing','xian','shanghai'],days:2};
  const p=preferences(a,today)!;
  assert.equal(dateProblem(p),7);
  assert.equal(canAdvance({step:2,answers:a},today),false);
  const corrected=resize(a,dateProblem(p)!,today);
  assert.equal(canAdvance({step:2,answers:corrected},today),true);
  for (const start of ['2027-02-04','2027-10-02','2028-01-22','2030-04-30']) {
    assert.ok(holidaysDuring(start,nextDate(start,6)).length);
    const next=quieterStart(start,7)!;
    assert.ok(next>start);
    assert.deepEqual(holidaysDuring(next,nextDate(next,6)),[]);
  }
});

test('skip resets precisely the optional section and the summary distinguishes all applied defaults',()=>{
  let flow:Flow={step:3,answers:details};
  for (const next of [4,5,6,7]) {
    flow=advance(flow,true);
    assert.equal(flow.step,next);
    if(next===4) assert.deepEqual(flow.answers.foodNeeds,['halal']);
    if(next===5) assert.equal(flow.answers.hotel,'Premium');
    if(next===6) assert.deepEqual(flow.answers.pins,['palace']);
  }
  assert.deepEqual(flow.answers.pins,[]);
  const p=preferences(flow.answers,today)!;
  assert.deepEqual(p.defaults,['party','pace','budget','arrival','departure']);
  assert.deepEqual([p.people,p.pace,p.interests,p.budget,p.arrival,p.departure],[1,'Balanced',[],'Comfort','beijing','beijing']);
  for(const key of ['childAges','seniors','mobility','foodNeeds','startTime','arrivalPoint','departureTime','hotel'] as const)
    assert.equal(p[key],undefined,key);
  assert.equal(isTrip(buildTrip(p)),true);
  const edit=begin({tripId:'t'},buildTrip(p));
  assert.equal(edit.step,7);
  assert.equal(edit.answers.pace,undefined);
  assert.equal(edit.answers.people,undefined);
  assert.equal(edit.answers.budget,undefined);
});

test('navigation keeps answers, editing returns directly to review and Back cancels a line edit',()=>{
  let flow:Flow={step:1,answers:details};
  for (let i=1;i<=6;i++) {
    assert.equal(flow.step,i);
    assert.ok(canAdvance(flow,today));
    flow=advance(flow);
  }
  for(const step of [1,2,3,4,5,6] as const) {
    const line=editLine(flow,step);
    const modified={...line,answers:{...line.answers,people:4}};
    assert.equal(advance(modified).step,7);
    assert.equal(advance(modified).answers.people,4);
    assert.deepEqual(backStep(modified)?.answers,details);
  }
  assert.equal(backStep(flow,true),undefined);
  for(let i=6;i>=1;i--){
    flow=backStep(flow)!;
    assert.equal(flow.step,i);
    assert.deepEqual(flow.answers,details);
  }
});

test('every sample route asks for its start and group while retaining its own split, loop and pace',()=>{
  for (const template of templates) {
    const entry={routeId:routeId(template)};
    const flow=begin(entry);
    assert.equal(flow.step,2);
    assert.equal(flow.answers.start,undefined);
    assert.equal(canAdvance(flow,today),false);
    assert.equal(backStep(flow),undefined);
    const dates=selectDate(flow.answers,dated.start!,true,today);
    const party=advance({...flow,answers:dates});
    assert.equal(party.step,3);
    assert.equal(backStep(party)?.step,2);
    const skipped=advance(party,true);
    assert.equal(skipped.step,7);
    assert.equal(backStep(skipped)?.step,3);
    const p=preferences(skipped.answers,today)!;
    const expected={...templatePreferences(template),start:dated.start!};
    assert.deepEqual(tripRoute(p),tripRoute(expected));
    assert.deepEqual(buildTrip(p).days,buildTrip(expected).days);
    assert.deepEqual(p.allocation,expected.allocation);
    assert.notEqual(p.allocation,template.split);
    assert.equal(p.pace,expected.pace);
    assert.equal(begin({...entry,start:today,people:4}).answers.people,4);
  }
});

test('new drafts resume in isolation and never appear on Discover or in Trips before creation',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const memory=new Map<string,string>();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:(key:string)=>memory.get(key)??null,setItem:(key:string,v:string)=>memory.set(key,v),
    removeItem:(key:string)=>memory.delete(key),
  }});
  try {
    const flow:Flow={step:4,answers:details};
    remember('new',flow);
    assert.deepEqual(resume({})?.flow,flow);
    assert.equal(resume({tripId:'t'}),undefined);
    const city={city:'xian' as CityId};
    assert.equal(resume(city),undefined);
    remember(scope(city),begin(city));
    assert.deepEqual(resume({})?.flow.answers.cities,['xian']);
    remember(scope(city));
    assert.deepEqual(resume({})?.flow,flow);
    assert.deepEqual(loadTrips().items,[]);
    assert.equal(tripHub(loadTrips(),{},today).focused,undefined);
    const p=preferences(flow.answers,today)!;
    persistTrips(saveTrip(loadTrips(),buildTrip(p,places,details.pins)));
    remember('new');
    const saved=loadTrips();
    assert.equal(saved.items.length,1);
    assert.deepEqual(saved.items[0]!.trip.preferences.childAges,[4]);
    assert.equal(resume({}),undefined);
    assert.equal(memory.has('china-atlas:'+draftKey),false);
    for (const bad of ['{', '{}', JSON.stringify([{key:'new',flow:{step:2,answers:{cities:['unknown'],pins:[]}}}])]) {
      memory.set('china-atlas:'+draftKey,bad);
      assert.equal(resume({}),undefined);
      assert.equal(loadTrips().items.length,1);
    }
  } finally {
    if(previous)Object.defineProperty(globalThis,'localStorage',previous);else Reflect.deleteProperty(globalThis,'localStorage');
  }
});

test('editing a 0.9.0 trip keeps counts without inventing birthdays or changing old dates',()=>{
  const old=buildTrip({...defaultPreferences(4,['beijing']),people:4,start:'2024-01-02'});
  old.costs={intercity:0,tickets:0,other:0,children:2,seniors:1};
  const edit=begin({tripId:'old'},old);
  assert.equal(edit.step,7);
  assert.deepEqual(edit.answers.childAges,[null,null]);
  assert.equal(edit.answers.seniors,1);
  assert.equal(canAdvance(edit,today,true),true);
  assert.equal(isTrip(old),true);
});
