import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chinaDate,nextDate} from '../src/planner.ts';
import {helperTrip,helperTripSchema,tripContext} from '../src/helperTrip.ts';
import {daysOf,readDay,timelines} from '../server/trip-view.mjs';
import {assistant,city,citySource,region} from './helper-fixture.mjs';

for(const kind of ['local','worker']){
  test(kind+' trip preferences leave booked and past days exactly on their old schedule',async t=>{
    // Keep "yesterday" fixed. On a Friday the moving start put the Palace
    // Museum on a closed Monday, testing a refusal instead of a past day.
    t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-24T04:00:00Z')});
    const {ask}=await assistant(t,kind);
    const b=city(),y=region();
    for(const trip of [b,y]){
      const locked=daysOf(trip)[1];
      trip.lockedDates=[locked.date];
      trip.times[locked.date]={['visit:'+locked.stops[0]]:{minutes:150}};
      trip.areas[locked.date]=trip===b?'Dongcheng':'Green Lake';
      for(const [name,args] of [['change_pace',{pace:'Relaxed'}],['replan_trip',{interests:['Nature'],lessWalking:true,foodNeeds:['vegetarian']}]]){
        const {result}=await ask({trip,q:'Change the pace of my trip.',calls:[[name,args]],reply:'Here is the new plan.'});
        assert.ok(result.proposal,result.content);
        const next=result.proposal.trip;
        assert.deepEqual(daysOf(next)[1],locked);
        assert.deepEqual(next.times[locked.date],trip.times[locked.date]);
        assert.equal(next.areas[locked.date],trip.areas[locked.date]);
        assert.deepEqual((await readDay(next,1,'en')).timeline,(await readDay(trip,1,'en')).timeline);
        assert.match(result.content,/day 2\b/i);
      }
    }
    const paired=region('cq');
    const index=daysOf(paired).findIndex(d=>d.stops.length>1);
    paired.lockedDates=[daysOf(paired)[index].date];
    const replay=await ask({trip:paired,q:'Make it more relaxed.',calls:[['change_pace',{pace:'Relaxed'}]],reply:'Keep the booked day.'});
    const next=replay.result.proposal.trip;
    assert.equal(next.dayPace,'Relaxed');
    assert.deepEqual((await readDay(next,index,'en')).timeline,(await readDay(paired,index,'en')).timeline);
    assert.ok(!JSON.stringify(replay.rounds).includes('"baseline"'));
    assert.equal(helperTripSchema.safeParse({...next,baseline:next}).success,false);
    assert.equal(helperTripSchema.safeParse({...next,baseline:{...paired,notes:'PRIVATE_FIXTURE'}}).success,false);
    const past=city();past.plan.start=nextDate(chinaDate(),-1);
    const call=trip=>ask({trip,q:'Slow down my trip.',calls:[['change_pace',{pace:'Relaxed'}]],reply:'The rest is slower.'});
    const {result}=await call(past);
    assert.ok(result.proposal,result.content);
    assert.match(result.content,/day 1\b/i);
    assert.deepEqual(daysOf(result.proposal.trip)[0],daysOf(past)[0]);
    assert.equal(result.proposal.trip.plan.pace,'Relaxed');
    past.lockedDates=daysOf(past).map(d=>d.date);
    assert.equal((await call(past)).result.proposal,undefined);
  });

  test(kind+' old closures and bad times are advice only on untouched days',async t=>{
    const {ask}=await assistant(t,kind);
    const closed=city('luoyang'),bad=city();
    closed.days[4].stops=['ly-museum'];
    bad.times['2032-04-13']={'visit:summer-palace':{at:1439}};
    for(const [trip,call,problem,wrong] of [
      [closed,['remove_stop',{day:3,id:'ly-white-horse'}],/renovation/gi,['change_time',{day:5,time:'10:00'}]],
      [bad,['replace_stop',{day:2,id:'great-wall',with:'798'}],/day 4\b/gi,['change_dates',{start:'2032-04-17'}]]
    ]){
      const run=edit=>ask({trip,q:'Change my trip.',calls:[edit],reply:'Review this change.'});
      const {result}=await run(call);
      assert.ok(result.proposal,result.content);
      assert.equal(result.content.match(problem)?.length,1,result.content);
      const views=(await timelines(result.proposal.trip,4))('en');
      assert.ok(!views.some(v=>v.items.some(r=>r.stop?.id===call[1].id)));
      assert.equal((await run(wrong)).result.proposal,undefined);
    }
  });

  test(kind+' a relaxed day has at most five hours of visits and keeps the higher ranked park',async t=>{
    const {ask}=await assistant(t,kind),trip=city();
    const {result}=await ask({trip,q:'Make it more relaxed',calls:[['change_pace',{pace:'Relaxed'}]],reply:'Take a break between visits.'});
    const next=result.proposal.trip;
    assert.deepEqual(next.days[3].stops,['summer-palace']);
    for(const view of (await timelines(next,4))('en')){
      assert.ok(view.items.reduce((n,r)=>n+(r.visitMinutes??0),0)<=300);
      assert.deepEqual(view.conflicts,[]);
    }
  });

  test(kind+' add a night fills the new day unless explicitly free',async t=>{
    const {ask}=await assistant(t,kind);
    for(const trip of [city('chengdu'),region()]){
      const {result}=await ask({trip,q:'Add a night after day 2.',calls:[['add_night',{day:2}]],reply:'Allow time for lunch.'});
      const view=(await timelines(result.proposal.trip,2))('en')[2];
      assert.ok(view.items.some(r=>r.kind==='visit'&&r.stop));
      assert.deepEqual(view.conflicts,[]);
    }
    for(const free of [false,true]){
      const {result}=await ask({trip:city(),q:free?'Add a free day after day 2.':'Add a night after day 2.',
        calls:[['add_night',{day:2,free:!free}]],reply:'The extra day is in Beijing.'});
      assert.ok(result.proposal,result.content);
      assert.equal(!!result.proposal.trip.days[2].stops.length,!free);
    }
  });

  test(kind+' swap_days uses the weekday table and swaps the two chosen days atomically',async t=>{
    const {ask}=await assistant(t,kind);
    const trip=city();trip.plan.start='2032-04-14';
    const run=()=>ask({trip,q:'Swap Thursday and Friday',calls:[['swap_days',{day:2,otherDay:3}]],reply:'Check both dates.'});
    const {result,rounds}=await run();
    assert.match(rounds[0].messages[0].content,/Thursday.{0,35}2032-04-15.*Friday.{0,35}2032-04-16/);
    assert.ok(result.proposal,result.content);
    const {days}=result.proposal.trip;
    assert.deepEqual(days[1].stops,trip.days[2].stops);
    assert.deepEqual(days[2].stops,trip.days[1].stops);
    // Two incidental weekdays must not overwrite either selected day.
    const mixed=await ask({trip,q:'My friend arrives Thursday and leaves Friday. Swap the Great Wall and Summer Palace days.',
      calls:[['swap_days',{day:2,otherDay:4}]],reply:'Check the new dates.'});
    assert.deepEqual(mixed.result.proposal?.trip.days[1].stops,trip.days[3].stops);
    assert.deepEqual(mixed.result.proposal?.trip.days[3].stops,trip.days[1].stops);
    trip.lockedDates=['2032-04-15'];
    assert.equal((await run()).result.proposal,undefined);
    for(const [trip,q,call] of [
      [city(),'Move the Great Wall to Friday',['move_stop',{day:2,id:'great-wall',toDay:4}]],
      [city('beijing',12),'What should I do on Tuesday?',['read_day',{day:4}]]
    ]){
      const {result}=await ask({trip,q,calls:[call],reply:'Try a museum.'});
      assert.equal(result.proposal,undefined);
      assert.match(result.content,/Which date do you mean/);
    }
  });

  test(kind+' saved-trip wording attaches context and resolves the actual weekday',async t=>{
    const {ask}=await assistant(t,kind);
    const row={...citySource(),key:'city/test',updated:1};
    row.item.trip.days[3].stops=[];
    assert.equal(tripContext(row,{lines:[]},'成都四天，安排轻松一点'),undefined);
    for(const q of ['Can we skip the Great Wall?','Make it more relaxed','Move the Great Wall to Tuesday','把长城换到周二','帮我把节奏放慢一点','周三下雨怎么办','行程太累了','安排轻松一点']){
      const context=tripContext(row,{lines:[]},q);
      assert.deepEqual(context?.trip,helperTrip(row),q);
      const move=/Tuesday|周二/.test(q);
      const {result,rounds}=await ask({trip:context.trip,q,calls:move?[['move_stop',{day:2,toDay:3,id:'great-wall'}]]:[],
        reply:/[\u4e00-\u9fff]/.test(q)?'可以考虑调整行程。':'Check the dates.'});
      if(move)assert.deepEqual(result.proposal?.trip.days[3].stops,['great-wall']);
      if(q.includes('周三'))assert.match(rounds[0].messages[0].content,/周三.{0,35}2032-04-14/);
    }
  });

  test(kind+' an impossible swap suggests only a validated move and respects locked dates',async t=>{
    const {ask}=await assistant(t,kind);
    const trip=city();
    trip.days[3].stops=[];
    const tryMove=async(toDay,lang='en')=>(await ask({trip,language:lang,q:lang==='zh'?'把前门移到第'+toDay+'天。':'Move Qianmen to day '+toDay+'.',
      calls:[['move_stop',{day:3,id:'qianmen',toDay}]],reply:lang==='zh'?'请核对日期。':'Check the dates.'})).result;
    // A direct swap would put the Palace Museum on a closed Monday.
    const refused=await tryMove(5);
    assert.equal(refused.proposal,undefined);
    assert.match(refused.content,/Wednesday.*Palace Museum.*Move it to Tuesday/);
    assert.match((await tryMove(5,'zh')).content,/周三.*故宫.*周二/);
    assert.deepEqual((await tryMove(4)).proposal.trip.days[3].stops,['qianmen']);
    trip.lockedDates=[daysOf(trip)[4].date];
    const locked=await tryMove(5);
    assert.equal(locked.proposal,undefined);
    assert.doesNotMatch(locked.content,/Swap|Move it to Tuesday/);
  });
}
