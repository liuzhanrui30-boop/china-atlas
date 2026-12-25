import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assistant,citySource,regionSource} from './helper-fixture.mjs';
import {timelines,daysOf} from '../server/trip-view.mjs';
import {loadGuides} from '../server/knowledge.mjs';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {toChinese} from '../src/language.ts';
import {fullDayRequests,lastRequests,repairRequests} from './helper-replan-cases.mjs';
import {places} from '../src/catalog.ts';
import {helperTrip,tripContext,proposalSchema} from '../src/helperTrip.ts';
import * as app from '../src/helperApply.ts';
import {loadTrips,persistTrips} from '../src/tripsStore.ts';
import {tripTimelines} from '../src/dayTimeline.ts';
import {clock,modes} from '../src/dayDetails.ts';
import {cityForDay} from '../src/dayModel.ts';
import {regionSchedule} from '../src/savedSchedule.ts';
import {quickRequest} from '../src/quickRequest.ts';

const wire=value=>JSON.parse(JSON.stringify(value));
const rowFor=source=>({...source,key:source.kind+'/fixture',updated:app.revision(source)});
const summary=v=>[v.day.area,v.items.map(r=>[r.id,r.start,r.end,r.mode])];
function device(t){
  const memory=new Map();
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>memory.get(k)??null,setItem:(k,v)=>memory.set(k,v),removeItem:k=>memory.delete(k)
  }});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage});
  return source=>{
    persistTrips({activeId:source.item.id,items:[source.item]},loadTrips());
    return {kind:'city',item:loadTrips().items[0]};
  };
}
function booking(source,index){
  const date=source.kind==='city'?source.item.trip.days[index].date:daysOf(helperTrip(source))[index].date;
  source.item.bookings=[{date,id:'train',kind:'train',time:'08:00',title:'Private booking',dayKey:'recorded'}];
  return date;
}
for(const kind of ['local','worker']){
  test(kind+' saved full days agree on the card, after Apply, on disk and after Undo',async t=>{
    const reopen=device(t),{ask}=await assistant(t,kind);
    const visits=v=>v.items.filter(r=>r.stop&&['visit','evening'].includes(r.kind));
    for(const language of ['en','zh'])for(const [request,original,name,args] of [...fullDayRequests(),...repairRequests()]){
      const id=original.days[0].city,count=original.days.length,zh=language==='zh';
      const source=citySource(id,count);
      const ids=[...new Set(original.days.map(d=>d.city))];
      source.item.trip=buildTrip({...defaultPreferences(count,ids),start:original.plan.start,people:2});
      const row=rowFor(reopen(source)),trip=helperTrip(row);
      assert.deepEqual(wire(trip),original);
      const q=args.rain?(zh?'下雨了，请调整行程。':'Replan for rain.'):
        args.lessWalking?(zh?'我想少走路。':'Less walking, please.'):
        args.children?(zh?'带一个孩子。':'I’m travelling with one child.'):
        args.pace?(zh?'把节奏调慢一点。':'Make this trip more relaxed.'):
        zh?'请按'+toChinese(args.interests[0])+'调整行程。':'Replan around '+args.interests[0]+'.';
      const {result}=await ask({q,trip,language,calls:[[name,args]],reply:zh?'请核对时间。':'Check the times.'});
      const p=result.proposal;
      assert.ok(p,request+' '+result.content);
      const beforeViews=(await timelines(original,count-1))(language);
      const proposed=(await timelines(p.trip,count-1))(language);
      const cards=await app.previewDays(row,p,zh);
      for(const [i,v] of proposed.entries()){
        const card=cards.find(d=>d.day===i+1);
        if(!card){
          assert.deepEqual(visits(v).map(r=>[r.id,r.start,r.end]),visits(beforeViews[i]).map(r=>[r.id,r.start,r.end]),request);
          continue;
        }
        for(const [id,label] of card.departures){
          const to=proposed.findIndex(view=>visits(view).some(r=>r.stop.id===id))+1;
          assert.equal(label,to?(zh?'（移至第 '+to+' 天）':' (moved to day '+to+')'):(zh?'（已移除）':' (removed)'));
        }
        for(const [view,detail] of [[v,card.after],[beforeViews[i],card.before]]){
          for(const r of visits(view)){
            assert.ok(detail.includes(r.title),request+' '+detail+' '+r.title);
            assert.ok(detail.includes(clock(r.start)+'–'+clock(r.end)),request+' '+detail);
          }
        }
      }
      const visible=[result.content,...app.cardNotes(p,cards,result.content)].join('\n');
      if(args.lessWalking||args.children||args.rain&&id==='shanghai'){
        const match=args.rain?(zh?/云层/g:/cloud is high/g):/17:30/g;
        assert.equal(visible.match(match)?.length,1,visible);
      }
      const {after,before}=app.changeRecord(row,row,p);
      const guides=Object.assign({},...await Promise.all(ids.map(loadGuides)));
      const local=src=>tripTimelines({trip:src.item.trip,catalog:places},count-1,language,guides).map(summary);
      assert.deepEqual(local(after),proposed.map(summary),request+' Apply');
      const saved=reopen(after);
      assert.deepEqual(local(saved),proposed.map(summary),request+' reopened');
      assert.deepEqual(wire(helperTrip(saved)),wire(p.trip),request+' public trip');
      const undone=reopen(before);
      assert.deepEqual(local(undone),beforeViews.map(summary),request+' Undo');
      assert.deepEqual(wire(helperTrip(undone)),original);
    }
  });
  test(kind+' request 266 uses the visit time after travel in the tool, reply, preview and reopened trip',async t=>{
    const {ask}=await assistant(t,kind),reopen=device(t);
    const [question,original,name,args]=lastRequests()[4];
    for(const language of ['en','zh']){
      const zh=language==='zh',src=citySource('chengdu',6);
      src.item.trip=buildTrip({...defaultPreferences(6,['chengdu']),start:'2027-10-22',people:2});
      const row=rowFor(reopen(src)),trip=helperTrip(row);
      assert.deepEqual(wire(trip),original);
      const {result,outputs}=await ask({trip,language,q:zh?'成都多安排美食和历史景点。':question,
        calls:[[name,args]],reply:tool=>tool.changes.find(line=>line.startsWith(zh?'第 6 天':'Day 6'))});
      const p=result.proposal,expected=zh?'宽窄巷子':'Kuanzhai Alleys';
      const visit=v=>v.items.find(r=>r.kind==='visit'&&r.title.includes(expected));
      const view=(await timelines(p.trip,5))(language)[5],stop=visit(view);
      assert.ok(stop?.outing);
      assert.equal(clock(stop.start),'09:45');
      assert.equal(clock(p.trip.times[view.day.date][stop.outing].at),'09:45');
      assert.deepEqual(outputs[0].changes,p.changes);
      assert.ok(p.changes.some(c=>c.includes(expected+' 09:45')));
      assert.match(result.content,/09:45/);
      const rows=await app.previewDays(row,p,zh),card=rows.find(r=>r.day===6);
      assert.ok(card.after.includes(expected)&&card.after.includes('09:45'),card.after);
      assert.ok(!app.cardNotes(p,rows,result.content).some(c=>c.includes(expected)));
      const saved=reopen(app.changeRecord(row,row,p).after),guides=await loadGuides('chengdu');
      assert.equal(saved.item.trip.days[5].timing[stop.outing].at,stop.start);
      assert.equal(visit(tripTimelines({trip:saved.item.trip,catalog:places},5,language,guides)[5]).start,stop.start);
    }
  });
  test(kind+' request 268 names every saved rain removal exactly once, including Lion Grove Garden',async t=>{
    const {ask}=await assistant(t,kind),[question,trip,name,args]=lastRequests()[6];
    for(const language of ['en','zh']){
      const zh=language==='zh';
      const {result}=await ask({trip,language,q:zh?'上海、苏州、杭州下雨，请调整行程。':question,
        calls:[[name,args]],reply:zh?'请核对时间。':'Check opening hours.'});
      const p=result.proposal,views=(await timelines(p.trip,8))(language);
      const saved=trip.days.flatMap(d=>d.stops);
      const remaining=new Set(views.flatMap(v=>v.items.map(r=>r.stop?.id)));
      const removed=saved.filter(id=>!remaining.has(id)).map(id=>places.find(x=>x.id===id).name);
      assert.deepEqual(removed,['Lion Grove Garden','Shantang Street']);
      for(const id of ['pingjiang','humble-garden','longjing'])assert.ok(remaining.has(id));
      const line=(zh?'这次调整会移除':'This change leaves out ')+removed.map(n=>zh?toChinese(n):n).join(zh?'、':', ')+(zh?'。':'.');
      assert.equal(result.content.split(line).length,2,result.content);
      assert.equal(p.changes.filter(c=>c===line).length,1);
      assert.ok(!app.cardNotes(p,app.changeRows(trip,p.trip,zh),result.content).includes(line));
    }
  });
  test(kind+' regional rain notices name the removed stop once in each language',async t=>{
    const {ask}=await assistant(t,kind),trip=helperTrip(regionSource('ah',[0,1,2]));
    for(const language of ['en','zh']){
      const zh=language==='zh';
      const {result}=await ask({trip,language,q:zh?'安徽行程遇到雨天，请调整。':'Plan for rain in Anhui.',
        calls:[['replan_trip',{rain:true}]],reply:zh?'请核对开放时间。':'Check opening hours.'});
      const line=zh?'这次调整会移除宏村。':'This change leaves out Hongcun’s waterside houses.';
      assert.deepEqual(result.proposal.trip.plan.order,[0,3,2]);
      assert.equal(result.content.split(line).length,2,result.content);
      assert.equal(result.proposal.changes.filter(c=>c===line).length,1);
    }
  });
  test(kind+' Value routes agree on the proposal, Apply, reopening, a follow-up and Undo',async t=>{
    const reopen=device(t),{ask}=await assistant(t,kind);
    for(const language of ['en','zh']){
      const zh=language==='zh',source=citySource(),date=booking(source,1);
      source.item.trip.preferences.hotel='Comfort';
      source.item.trip.days[1].agent={hour:8,note:'Private note',original:source.item.trip.days[1].stops};
      const row=rowFor(reopen(source)),trip=helperTrip(row);
      assert.deepEqual(row.item.bookings,source.item.bookings);
      const {result}=await ask({language,trip,q:zh?'把预算调低一些':'Replan on a lower budget.',
        calls:[['replan_trip',{budget:'Value'}]],reply:zh?'请核对交通。':'Check the connections.'});
      const p=proposalSchema.parse(result.proposal);
      assert.match(result.content,zh?/第 2 天保持原样/:/Day 2 was left unchanged/);
      const expected=(await timelines(p.trip,4))(language);
      const past=(await timelines(trip,4))(language);
      const guides=await loadGuides('beijing');
      const local=s=>tripTimelines({trip:s.item.trip,catalog:places},4,language,guides);
      const {after,before}=app.changeRecord(row,row,p);
      assert.ok(expected.some(v=>v.items.some(r=>r.mode==='metro')));
      assert.deepEqual(local(after).map(summary),expected.map(summary),'applied travel modes and clocks');
      const reopened=reopen(after);
      assert.deepEqual(local(reopened).map(summary),expected.map(summary));
      assert.deepEqual(local(reopened)[1],local(row)[1]);
      assert.equal(reopened.item.trip.days[1].agent.note,'Private note');
      const again=helperTrip(reopened);
      assert.doesNotMatch(JSON.stringify(again),/Private/);
      assert.ok(again.lockedDates.includes(date));
      assert.deepEqual((await timelines(again,4))(language).map(summary),expected.map(summary));
      const read=await ask({language,trip:again,q:zh?'看看第 2 天':'Show day 2',calls:[['read_day',{day:2}]],
        reply:zh?'这天保持原样。':'This day stays as planned.'});
      assert.deepEqual(read.outputs[0].timeline.map(r=>[r.id,r.start,r.end]),
        past[1].items.map(r=>[r.id,clock(r.start),clock(r.end)]));
      assert.deepEqual(reopen(before),wire(source));
      assert.deepEqual(local(before).map(summary),past.map(summary));
      const days=await app.previewDays(row,p,zh);
      assert.ok(!days.some(d=>d.day===2));
      for(const [i,v] of expected.entries()){
        if(i===1)continue;
        const d=days.find(d=>d.day===i+1);
        assert.ok(d);
        for(const [view,body] of [[past[i],d.before],[v,d.after]]){
          assert.ok(body.includes(view.day.area));
          assert.doesNotMatch(body,/\d{4}-\d{2}-\d{2}/);
          assert.ok(!body.startsWith(view.day.base+' · '),'unchanged city is omitted from the timeline');
          for(const r of view.items.filter(r=>r.mode||r.kind==='visit')){
            assert.ok(body.includes(clock(r.start)+'–'+clock(r.end)),r.id);
            if(r.mode)assert.ok(body.includes(modes[r.mode][Number(zh)]),r.mode);
          }
        }
      }
    }
  });
  test(kind+' budget previews keep the full transport description for combined rides',async t=>{
    const {ask}=await assistant(t,kind);
    for(const language of ['en','zh'])for(const [id,stop,en,zh] of [
      ['xian','army','Metro and bus','地铁及巴士'],['xiamen','gulangyu','Transfer and ferry','接驳及渡船']
    ]){
      const row=rowFor(citySource(id)),trip=helperTrip(row);
      const {result}=await ask({language,trip,q:language==='zh'?'把预算调低一些':'Lower my budget.',
        calls:[['replan_trip',{budget:'Value'}]],reply:language==='zh'?'请核对交通。':'Check the connections.'});
      const days=await app.previewDays(row,result.proposal,language==='zh');
      const expected=(await timelines(result.proposal.trip,4))(language);
      const i=expected.findIndex(v=>v.items.some(r=>r.id==='move:'+stop));
      const travel=expected[i].items.find(r=>r.id==='move:'+stop);
      const label=language==='zh'?zh:en;
      assert.ok(travel.context.startsWith(label));
      assert.ok(days.find(day=>day.day===i+1).after.includes(clock(travel.start)+'–'+clock(travel.end)+' · '+label));
    }
  });
  test(kind+' short visits have local reasons, unchanged days are named and repeated notices appear once',async t=>{
    const {ask}=await assistant(t,kind);
    for(const language of ['en','zh']){
      const zh=language==='zh',source=citySource();
      booking(source,1);
      const row=rowFor(source),trip=helperTrip(row);
      const {result}=await ask({language,trip,q:zh?'想少走路':'Less walking, please.',
        calls:[['replan_trip',{lessWalking:true}]],reply:zh?'请留出休息时间。':'Allow time for breaks.'});
      const days=await app.previewDays(row,result.proposal,zh);
      assert.ok(!days.some(d=>d.day===2));
      assert.match(result.content,zh?/第 2 天保持原样/:/Day 2 was left unchanged/);
      const park=days.find(d=>d.day===4),palace=days.find(d=>d.day===5);
      assert.match(park.after,zh?/1 小时 30 分钟/:/1 hr 30 min/);
      assert.match(park.reasons.join(' '),zh?/长廊/:/Long Corridor/);
      assert.match(park.reasons.join(' '),zh?/遗址/:/ruins/);
      assert.match(palace.reasons.join(' '),zh?/中轴线/:/central axis/);
      assert.ok(!app.cardNotes(result.proposal,days,result.content).some(line=>result.content.includes(line)));
      const food=rowFor(citySource('suzhou')),state=helperTrip(food);
      const request={language,trip:state,q:zh?'多安排些美食':'Replan around food.',calls:[['replan_trip',{interests:['Food']}]]};
      const first=await ask({...request,reply:zh?'留点时间尝苏州菜。':'Try the local dishes.'});
      const notice=first.result.content.split('\n')[0];
      assert.match(notice,zh?/2.*美食/:/only 2 suitable food stops/);
      const repeat=await ask({...request,reply:notice+' '+(zh?'留点时间尝苏州菜。':'Try the local dishes.')});
      const reply=repeat.result,rows=await app.previewDays(food,reply.proposal,zh);
      const visible=[reply.content,...app.cardNotes(reply.proposal,rows,reply.content)].join('\n');
      assert.equal(visible.split(notice).length-1,1,visible);
    }
  });
  test(kind+' an offered swap has no Apply, then a short confirmation uses the same attached trip and history',async t=>{
    const {ask}=await assistant(t,kind);
    for(const language of ['en','zh']){
      const zh=language==='zh',row=rowFor(citySource()),source={key:row.key,updated:row.updated};
      const q=zh?'把长城移到周二':'Move the Great Wall to Tuesday';
      const initial=tripContext(row,{source,lines:[]},q);
      // Also accept an alternative offered while editing an earlier, unsaved budget change.
      const earlier=zh?(await ask({language,trip:initial.trip,q:'调低预算',calls:[['replan_trip',{budget:'Value'}]],reply:'请核对交通。'})).result.proposal:undefined;
      const {trip}=tripContext(row,{source,lines:[],proposal:earlier},q);
      assert.equal(trip.plan.budget,zh?'Value':'Comfort');
      const blocked=await ask({language,trip,q,calls:[['move_stop',{day:2,id:'great-wall',toDay:3}]],reply:zh?'已移动。':'I moved the Great Wall.'});
      const {result}=blocked;
      assert.equal(result.proposal,undefined);
      assert.match(result.content,zh?/周二.*对调/:/Tuesday.*Swap/);
      const state=app.proposalState({lines:[],proposal:earlier},result);
      assert.equal(state.proposal,undefined);
      const history=[{role:'user',content:q},{role:'assistant',content:result.content}];
      const yes=zh?'好，对调吧':'yes, swap them';
      assert.equal(quickRequest(yes),undefined);
      const attached=tripContext(row,{...state,source,lines:history},yes);
      assert.equal(attached.stale,false);
      assert.deepEqual(attached.trip,trip);
      const swap=await ask({language,trip:attached.trip,q:yes,history,calls:[['swap_days',{day:2,otherDay:4}]],reply:zh?'请核对两天的安排。':'Check both days.'});
      assert.deepEqual(swap.rounds[0].messages.slice(1,3),history);
      const {proposal}=app.proposalState(state,swap.result);
      assert.ok(proposal);
      const {after}=app.changeRecord(row,source,proposal);
      assert.equal(after.item.trip.preferences.budget,trip.plan.budget);
      assert.deepEqual(after.item.trip.days[3].stops,trip.days[1].stops);
      assert.deepEqual(after.item.trip.days[1].stops,trip.days[3].stops);
    }
  });
  test(kind+' regional pace and locked day replay survive the merged source type',async t=>{
    const {ask}=await assistant(t,kind),record=regionSource();
    booking(record,1);
    const row=rowFor(record),trip=helperTrip(row);
    const {result}=await ask({trip,q:'Replan with less walking.',calls:[['replan_trip',{lessWalking:true}]],reply:'Keep the booking.'});
    assert.match(result.content,/Day 2 was left unchanged/);
    const {after,before}=app.changeRecord(row,row,result.proposal);
    const {plan,helper}=wire(after.item);
    assert.equal(helper.dayPace,'Relaxed');
    assert.deepEqual(helper.frozen.dates,[daysOf(trip)[1].date]);
    const server=(await timelines(result.proposal.trip,daysOf(trip).length-1))('en');
    const source={plan,...regionSchedule(after.item)};
    const cities=new Set(server.map((_,i)=>cityForDay(source,i)));
    const guides=Object.assign({},...await Promise.all([...cities].map(loadGuides)));
    const local=tripTimelines(source,server.length-1,'en',guides);
    assert.deepEqual(local.map(summary),server.map(summary));
    assert.deepEqual(before,record);
  });
}
