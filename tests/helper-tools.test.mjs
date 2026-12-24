import {test} from 'node:test';
import assert from 'node:assert/strict';
import {helperTrip,helperTripSchema,proposalSchema,tripContext} from '../src/helperTrip.ts';
import {dayTimeline} from '../src/dayTimeline.ts';
import {regionalDays} from '../src/regionPlan.ts';
import {daysOf,sourceFor} from '../server/trip-view.mjs';
import {savedTool,savedTools} from '../server/trip-tools.mjs';
import {assistant,city,citySource,region,regionSource,start} from './helper-fixture.mjs';

function cases(){
  const b=city(),y=region(),single=city(),long=city(),extra=region();
  const pair=region('yn',[2,3,1,0]);
  pair.plan.start='2032-04-14';
  single.days[2].stops.pop();
  long.days.push({city:'shanghai',stops:[]},{city:'shanghai',stops:[]});
  extra.plan.extra=[2];
  const preferences={interests:['History'],children:1,lessWalking:true,foodNeeds:['vegetarian'],budget:'Value',rain:true};
  return [
    ['read_trip',{}, {},(r,t)=>assert.deepEqual(r.days.map(d=>d.stops),daysOf(t).map(d=>d.stops))],
    ['read_day',{day:2},{day:2},(r,t)=>{
      const view=dayTimeline(sourceFor(t),1);
      assert.deepEqual(r.timeline.map(row=>row.id),view.items.map(row=>row.id));
      assert.equal(r.area,view.day.area);
      assert.equal(r.timeline.find(row=>row.kind==='visit').start,'10:45');
    }],
    ['move_stop',{day:3,id:'qianmen',position:1},{day:2,id:'yn2',position:2},
      t=>assert.equal(t.kind==='city'?t.days[2].stops[0]:t.plan.order[1],t.kind==='city'?'qianmen':2)],
    ['add_stop',{day:3,id:'qianmen'},{day:2,id:'yn3',position:1},
      t=>assert.ok(daysOf(t).flatMap(d=>d.stops).includes(t.kind==='city'?'qianmen':'yn3')),single],
    ['remove_stop',{day:3,id:'qianmen'},{day:4,id:'yn1'},
      t=>assert.ok(!daysOf(t).flatMap(d=>d.stops).includes(t.kind==='city'?'qianmen':'yn1'))],
    ['replace_stop',{day:2,id:'great-wall',with:'798'},{day:2,id:'yn2',with:'yn3'},
      t=>assert.deepEqual(daysOf(t)[1].stops,[t.kind==='city'?'798':'yn3'])],
    ['change_time',{day:3,time:'09:45'},{day:4,id:'yn1',time:'10:00'},async t=>{
      const city=t.kind==='city',view=await savedTool(t,'read_day',{day:city?3:4});
      assert.equal(view.timeline.find(r=>r.kind==='visit').start,city?'09:45':'10:00');
    }],
    ['change_length',{day:2,id:'great-wall',minutes:150},{day:2,id:'yn2',minutes:150},async t=>{
      const view=await savedTool(t,'read_day',{day:2});
      assert.equal(view.timeline.find(r=>r.kind==='visit').minutes,150);
    }],
    ['change_pace',{pace:'Relaxed'},{pace:'Relaxed'},t=>assert.ok(t.plan.relaxed||t.plan.pace==='Relaxed')],
    ['change_dates',{start:'2032-04-17'},{start:'2032-04-17'},t=>assert.equal(daysOf(t)[0].date,'2032-04-17')],
    ['swap_days',{day:3,otherDay:4},{day:2,otherDay:3},(t,original)=>{
      const i=t.kind==='city'?2:1;
      assert.deepEqual(daysOf(t)[i].stops,daysOf(original)[i+1].stops);
      assert.deepEqual(daysOf(t)[i+1].stops,daysOf(original)[i].stops);
    },b,pair],
    ['add_night',{day:2},{day:2},(t,original)=>assert.equal(daysOf(t).length,daysOf(original).length+1)],
    ['remove_night',{day:4},{day:3},(t,original)=>assert.equal(daysOf(t).length,daysOf(original).length-1),b,extra],
    ['add_city',{city:'shanghai',days:3},{city:'yn:2'},t=>assert.equal(daysOf(t).at(-1).city,t.kind==='city'?'shanghai':'yn:2'),b,region('yn',[2,1])],
    ['remove_city',{city:'shanghai'},{city:'yn:2'},t=>assert.equal(daysOf(t).at(-1).city,t.kind==='city'?'beijing':'yn:1'),long],
    ['change_hotel_area',{day:1,area:'Dongcheng'},{day:2,area:'Green Lake'},async t=>{
      const view=await savedTool(t,'read_day',{day:2});
      assert.equal(view.area,t.kind==='city'?'Dongcheng':'Green Lake');
    }],
    ['replan_day',{day:3,interests:['Nature']},{day:2,rain:true},(t,original)=>{
      const i=t.kind==='city'?2:1,days=daysOf(t),old=daysOf(original);
      assert.notDeepEqual(days[i].stops,old[i].stops);
      assert.deepEqual(days.filter((_,n)=>n!==i),old.filter((_,n)=>n!==i));
      assert.deepEqual(t.needs,original.needs);
    }],
    ['replan_trip',preferences,preferences,t=>{
      assert.equal(t.plan.budget,'Value');assert.equal(t.needs.children,1);
      assert.deepEqual(t.needs.interests,['History']);assert.deepEqual(t.needs.foodNeeds,['vegetarian']);
      assert.ok(t.needs.rain&&t.needs.lessWalking);
      assert.ok(daysOf(t).flatMap(d=>d.stops).includes(t.kind==='city'?'sh-museum':'yn3'));
    },city('shanghai'),y]
  ].map(([name,a,bArgs,verify,c=b,r=y])=>({name,verify,city:[c,a],region:[r,bArgs]}));
}

for(const kind of ['local','worker']){
  test(kind+' exercises every saved tool on city trips and regional routes',async t=>{
    const {ask,usage}=await assistant(t,kind);
    const matrix=cases();
    assert.deepEqual(matrix.map(row=>row.name).sort(),savedTools(name=>name).sort());
    for(const row of matrix)for(const type of ['city','region']){
      const [trip,args]=row[type],original=structuredClone(trip),reading=row.name.startsWith('read_');
      const {outputs,result,rounds}=await ask({q:reading?'Show my itinerary.':'Update my itinerary.',
        trip,calls:[[row.name,args]],reply:reading?'Check the local times.':'Review this proposal.'});
      assert.ok(rounds[0].tools.some(t=>t.function.name===row.name));
      assert.ok(!rounds[0].tools.some(t=>t.function.name==='build_itinerary'));
      assert.ok(!outputs[0].error,type+' '+row.name+' '+JSON.stringify(outputs[0]));
      if(reading){
        assert.equal(result.proposal,undefined);
        await row.verify(outputs[0],trip);
      }else{
        const proposal=proposalSchema.parse(result.proposal);
        assert.deepEqual(proposal.trip,outputs[0].trip);
        assert.ok(proposal.changes.length);
        await row.verify(proposal.trip,trip);
      }
      assert.deepEqual(trip,original);
    }
    assert.equal(usage().answered_today,matrix.length*2);
  });

  test(kind+' rejects closed sights, fake edits and partial changes without spending a free question',async t=>{
    const {ask,usage}=await assistant(t,kind,false);
    const b=city(),yn=region(),luoyang=city('luoyang');
    b.mustSee=['great-wall'];
    yn.mustSee=['yn1'];
    for(const [trip,calls,reason,q='Change this itinerary.'] of [
      [b,[['remove_stop',{day:2,id:'great-wall'}]],/must-see/],
      [yn,[['remove_city',{city:'yn:1'}]],/must-see/],
      [b,[['change_pace',{pace:'Relaxed'}],['replace_stop',{day:2,id:'great-wall',with:'798'}]],/must-see/],
      [b,[['remove_stop',{day:2,id:'great-wall'}],['change_pace',{pace:'Relaxed'}]],/must-see/],
      [luoyang,[['add_stop',{day:5,id:'ly-museum'}]],/renovation.*Yingtian/],
      [region('ha',[0,2]),[['add_stop',{day:2,id:'ha3',position:1}]],/改造.*应天门/,'加上洛阳博物馆。'],
      [b,[['add_stop',{day:1,id:'sh-museum'}]],/fit/],
      [yn,[['change_length',{day:2,id:'yn2',minutes:720}]],/time|fit|late/],
      [b,[['build_itinerary',{force:true}]],/different day/],
      [yn,[['change_hotel_area',{day:2,area:'Private street address'}]],/fit/],
      [b,[['change_time',{day:2,id:'great-wall',time:'23:59'}]],/time|fit|late/]
    ]){
      const {result}=await ask({q,trip,calls,reply:'Updated and saved.'});
      assert.equal(result.proposal,undefined);
      assert.match(result.content,reason);
      assert.doesNotMatch(result.content,/Updated and saved/);
      assert.equal(usage().free_used,0);
    }
    const {result,rounds}=await ask({q:'What if I add a night?',trip:b,calls:[['add_night',{day:2}]],reply:'Which city did you have in mind?'});
    assert.ok(rounds[0].tools.every(t=>t.function.name.startsWith('read_')||t.function.name.startsWith('lookup_')));
    assert.equal(result.proposal,undefined);
    const invented=await ask({q:'Change day 3.',trip:b,reply:'Day 3 has been updated.'});
    assert.equal(invented.result.proposal,undefined);
    assert.match(invented.result.content,/\?\nYour trip has not changed\.$/);
    assert.equal(usage().free_used,1);
    const multi=await ask({q:'Move our start by a week and shorten the Wall visit.',trip:b,calls:[
      ['change_dates',{start:'2032-04-17'}],['change_length',{day:2,id:'great-wall',minutes:150}]],reply:'The proposed visit takes 150 minutes.'});
    assert.equal(multi.result.proposal.changes.length,2);
    assert.equal(multi.result.proposal.trip.times['2032-04-18']['visit:great-wall'].minutes,150);
    assert.equal(usage().free_used,2);
  });
}

test('a booking locks its date and the next morning, and protected stops survive replanning',async()=>{
  for(const row of [citySource(),regionSource()]){
    row.item.bookings=[{date:'2032-04-11',overnight:true}];
    const t=helperTrip(row);
    assert.deepEqual(t.lockedDates,['2032-04-11','2032-04-12']);
    await assert.rejects(savedTool(t,'change_dates',{start:'2032-04-17'}),/booking/);
    await assert.rejects(savedTool(t,'change_length',{day:2,id:t.kind==='city'?'great-wall':'yn2',minutes:140}),/booking/);
    await assert.rejects(savedTool(t,'add_night',{day:2}),/booking/);
    const free=await savedTool(t,'change_time',{day:4,time:'10:00'});
    assert.deepEqual(daysOf(free.trip).slice(0,3),daysOf(t).slice(0,3));
  }
  const c=citySource(),r=regionSource();
  c.item.trip.checked=['book-great-wall'];
  c.item.trip.days[3].custom=[{title:'Private activity',id:'test'}];
  r.item.done=['stop-2-2032-04-11-3'];
  r.item.visits=['2032-04-13/1'];
  for(const s of [c,r])assert.deepEqual(helperTrip(s).lockedDates,['2032-04-11','2032-04-13']);
  const hotel=citySource();
  hotel.item.trip.checked=['hotel-beijing'];
  await assert.rejects(savedTool(helperTrip(hotel),'change_hotel_area',{day:2,area:'Dongcheng'}),/booking/);
  const rooms=regionSource();
  rooms.item.done=['rooms-yn-0-2032-04-10-2032-04-12-3'];
  await assert.rejects(savedTool(helperTrip(rooms),'change_hotel_area',{day:2,area:'Green Lake'}),/booking/);
  const b=city();b.mustSee=['great-wall'];
  const rebuilt=await savedTool(b,'replan_trip',{interests:['Nature']});
  assert.ok(rebuilt.trip.days.flatMap(d=>d.stops).includes('great-wall'));
  assert.deepEqual(rebuilt.trip.mustSee,b.mustSee);
});

test('validation rejects invalid route keys, duplicate visits, unknown timing rows and excluded stops',async()=>{
  const b=city(),y=region();
  b.plan.excluded=['798'];
  await assert.rejects(savedTool(b,'replace_stop',{day:2,id:'great-wall',with:'798'}));
  await assert.rejects(savedTool(y,'add_stop',{day:2,id:'yn1'}));
  await assert.rejects(savedTool(b,'change_length',{day:2,id:'ghost',minutes:15}));
  await assert.rejects(savedTool(y,'remove_night',{day:2}));
  await assert.rejects(savedTool(y,'add_city',{city:'ha:0'}));
  assert.ok(!helperTripSchema.safeParse({...y,plan:{...y.plan,addresses:{}}}).success);
  assert.deepEqual(regionalDays(y.plan).map(d=>d.picks),[[],[2],[],[1],[],[0]]);
});

test('only a matching saved revision supplies a proposal to a follow-up, without changing the device record',async()=>{
  const row={...citySource(),key:'city/private-local-id',updated:123};
  const session={lines:[]};
  const original=structuredClone(row);
  assert.equal(tripContext(row,session,'How do I buy train tickets?'),undefined);
  assert.equal(tripContext(row,session,'Plan six days in Yunnan.'),undefined);
  assert.equal(tripContext(row,{...session,draft:{}},'Read day 2.'),undefined);
  const initial=tripContext(row,session,'第三天怎么安排？');
  assert.deepEqual(initial.trip,helperTrip(row));
  const proposal=await savedTool(initial.trip,'move_stop',{id:'qianmen',day:3,position:1});
  const edit={...session,source:initial.source,proposal};
  assert.deepEqual(tripContext(row,edit,'What about lunch?').trip,proposal.trip);
  for(const next of [undefined,{...row,updated:124},{...row,key:'city/other'}])
    assert.equal(tripContext(next,edit,'What about lunch?').stale,true);
  assert.deepEqual(row,original);
  const saved={...regionSource(),key:'region/yn',updated:456};
  const route={lines:[],regional:saved.item.plan};
  assert.equal(tripContext(row,route,'Read day 2'),undefined);
  assert.deepEqual(tripContext(saved,route,'Read day 2',true).trip,helperTrip(saved));
});

test('moving between days keeps explicit visit lengths, other daily edits and regional transfers',async()=>{
  const c=city();
  c.days[1].stops=[];
  c.times['2032-04-12']={'visit:qianmen':{minutes:90},breakfast:{at:450}};
  const cityMove=await savedTool(c,'move_stop',{day:3,id:'qianmen',toDay:2});
  assert.deepEqual(cityMove.trip.times['2032-04-11'],{'visit:qianmen':{minutes:90}});
  assert.deepEqual(cityMove.trip.times['2032-04-12'],{breakfast:{at:450}});
  const r=region();
  r.times['2032-04-11']={'visit:yn2':{minutes:150}};
  const regionalMove=await savedTool(r,'move_stop',{day:2,id:'yn2',toDay:4});
  assert.deepEqual(regionalMove.trip.times['2032-04-13'],{'visit:yn2':{minutes:150}});
  assert.equal(regionalDays(regionalMove.trip.plan).filter(d=>d.kind==='transfer').length,2);
});
