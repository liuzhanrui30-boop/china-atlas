import {test} from 'node:test';
import assert from 'node:assert/strict';
import {assistant,city,citySource} from './helper-fixture.mjs';
import {lastRequests,rainyRoutes,saved} from './helper-replan-cases.mjs';
import {helperTrip} from '../src/helperTrip.ts';
import {readDay,timelines} from '../server/trip-view.mjs';
import {cardNotes,changeRows,changeRecord,previewDays,revision} from '../src/helperApply.ts';
import {hasInterest} from '../server/second-interests.mjs';
import {byId} from '../server/knowledge.mjs';

const all=t=>t.days.flatMap(d=>d.stops);
const schedule=async(t,lang)=>(await timelines(t,t.days.length-1))(lang);
const proposed=async(ask,q,trip,name,args,language='en')=>{
  const {result}=await ask({q,trip,calls:[[name,args]],language,reply:language==='zh'?'请核对时间。':'Check the times.'});
  assert.ok(result.proposal,q+' — '+result.content);
  return result;
};
for(const kind of ['local','worker']){
  test(kind+' interest changes keep saved matches, first landmarks and the long excursion',async t=>{
    const {ask}=await assistant(t,kind);
    const errors=[];
    for(const [j,[q,trip,name,args]] of lastRequests().slice(0,5).entries()){
      const {result}=await ask({q,trip,calls:[[name,args]],reply:/\p{Script=Han}/u.test(q)?'请核对路线。':'Check the route.'});
      const next=result.proposal?.trip;
      if(!next){errors.push([q,result.content]);continue}
      const required=[['great-wall','palace'],['army'],['great-wall','army','bund'],['west-street'],['panda-base']][j];
      for(const id of [...required,...all(trip).filter(id=>args.interests.some(k=>hasInterest(byId.get(id),k)))])
        if(!all(next).includes(id))errors.push([q,id]);
      if(j===4&&next.days.filter(d=>!d.stops.length).length>1)errors.push([q,'extra free day']);
      if(j===2&&!/Great Wall.*nature/i.test(result.content))errors.push([q,'missing landmark advice']);
    }
    assert.deepEqual(errors,[]);
  });

  test(kind+' adding rain to an interest request still protects saved interests and landmarks',async t=>{
    const {ask}=await assistant(t,kind);
    for(const id of ['beijing','chengdu','xian']){
      const trip=saved(id);
      const result=await proposed(ask,'Replan for history and rain.',trip,'replan_trip',{interests:['History'],rain:true});
      const next=result.proposal.trip;
      const landmark={beijing:'great-wall',chengdu:'panda-base',xian:'army'}[id];
      for(const k of all(trip).filter(k=>k===landmark||hasInterest(byId.get(k),'History')))
        assert.ok(all(next).includes(k),id+' lost '+k);
      const views=await schedule(next,'en');
      assert.ok(views.some(v=>v.items.some(r=>r.stop&&v.day.indoor.some(s=>s.id===r.stop.id)))||
        /indoor/i.test(result.content),id);
      assert.deepEqual(views.flatMap(v=>v.conflicts),[]);
    }
  });
  test(kind+' dropping a landmark is explicit, and a one-day replacement names it',async t=>{
    const {ask}=await assistant(t,kind);
    const trip=saved('beijing');
    const drop=await proposed(ask,'Remove the Great Wall.',trip,'remove_stop',{day:2,id:'great-wall'});
    assert.ok(!all(drop.proposal.trip).includes('great-wall'));
    const next=await proposed(ask,'Drop the Great Wall and replan around history.',trip,'replan_trip',{interests:['History']});
    assert.ok(!all(next.proposal.trip).includes('great-wall'));
    const day=await proposed(ask,'Replan day two around nature.',trip,'replan_day',{day:2,interests:['Nature']});
    assert.ok(!all(day.proposal.trip).includes('great-wall'));
    assert.match(day.content,/Great Wall/);
  });

  test(kind+' rain uses actual day-page venues for a single day and a whole trip',async t=>{
    const {ask}=await assistant(t,kind);
    const errors=[];
    for(const id of ['beijing','hangzhou','suzhou','xiamen'])for(const days of [3,4,6]){
      const trip=saved(id,days);
      for(const single of [false,true]){
        const args=single?{day:2,rain:true}:{rain:true};
        const {result}=await ask({trip,q:single?'Replan day 2 for rain.':'Plan for rain.',calls:[[single?'replan_day':'replan_trip',args]],reply:'Check opening hours.'});
        if(!result.proposal){errors.push([id,days,single,result.content]);continue}
        const next=result.proposal.trip,views=await schedule(next,'en');
        const indoor=views.flatMap((v,i)=>single&&i!==1?[]:v.items.filter(r=>r.kind==='visit'&&r.stop?.indoor&&!r.stop.suggested));
        assert.ok(indoor.length,id+' '+days+' '+single);
        assert.ok(indoor.some(r=>r.end-r.start>=30&&r.outing&&r.details.length));
        assert.deepEqual(views.flatMap(v=>v.conflicts),[]);
        if(single){
          assert.deepEqual(next.days.filter((_,i)=>i!==1),trip.days.filter((_,i)=>i!==1));
          if(id==='beijing'&&days===3)assert.match(result.content,/Great Wall/);
        }
      }
    }
    assert.deepEqual(errors,[]);
  });
  test(kind+' rain can change one city without losing the rest of a route',async t=>{
    const {ask}=await assistant(t,kind);
    for(const ids of rainyRoutes){
      const trip=saved(ids,ids.length*3);
      const result=await proposed(ask,'Replan for rain.',trip,'replan_trip',{rain:true});
      const views=await schedule(result.proposal.trip,'en');
      assert.deepEqual(views.flatMap(v=>v.conflicts),[]);
      for(const id of ids)assert.ok(views.some(v=>v.day.city===id&&v.items.some(r=>r.stop&&v.day.indoor?.some(s=>s.id===r.stop.id)))||
        result.content.toLowerCase().includes(id),id);
    }
  });
  test(kind+' a city without an available indoor option keeps its sights without blocking the next city',async t=>{
    const {ask}=await assistant(t,kind);
    const trip=saved(['dunhuang','beijing'],7);
    trip.plan.excluded.push('dunhuang-museum');
    for(const d of trip.days)d.stops=d.stops.filter(id=>id!=='dunhuang-museum');
    const result=await proposed(ask,'Replan for rain.',trip,'replan_trip',{rain:true});
    const stay=route=>route.days.filter(d=>d.city==='dunhuang');
    assert.deepEqual(stay(result.proposal.trip),stay(trip));
    assert.ok((await schedule(result.proposal.trip,'en')).some(v=>v.day.city==='beijing'&&v.items.some(r=>r.stop?.id==='bj3')));
    assert.equal(result.content.split('Dunhuang').length,2);
  });
  test(kind+' a rainy day can use an existing museum without duplicating or moving a visit',async t=>{
    const {ask}=await assistant(t,kind);
    for(const [id,place] of [['harbin','Heilongjiang'],['dunhuang','Dunhuang Museum']]){
      const trip=saved(id);
      const {result}=await ask({trip,q:'Replan day 2 for rain.',calls:[['replan_day',{day:2,rain:true}]],reply:'Check the opening hours.'});
      assert.ok(!result.rejected&&!result.proposal);
      assert.ok(result.content.includes(place),result.content);
      assert.ok(result.content.endsWith('Your trip has not changed.'));
    }
  });
  for(const lang of ['en','zh']){
    const zh=lang==='zh';
    test(kind+' '+lang+' timed rain visits and admission guidance agree after Apply and reopening',async t=>{
      const {ask}=await assistant(t,kind),source=citySource('suzhou',3);
      const row={...source,key:'city/suzhou',updated:revision(source)};
      const result=await proposed(ask,zh?'第二天改成室内游。':'Replan day 2 for rain.',helperTrip(row),'replan_day',{day:2,rain:true},lang);
      const p=result.proposal,rows=await previewDays(row,p,zh);
      const {after,before}=changeRecord(row,row,p);
      const again=helperTrip(JSON.parse(JSON.stringify(after)));
      const venue=async trip=>(await readDay(trip,1,lang)).timeline.find(r=>r.stop==='js3');
      const visit=await venue(again);
      assert.ok(visit?.access&&visit.booking);
      assert.deepEqual(visit,await venue(p.trip));
      assert.deepEqual(helperTrip(before),helperTrip(row));
      const day=rows.find(d=>d.day===2);
      const garden=(await readDay(again,1,lang)).timeline.find(r=>r.stop==='humble-garden');
      assert.ok(garden);
      assert.equal(day.after,[visit,garden].map(r=>r.start+'–'+r.end+' · '+r.title).join('\n'));
      assert.deepEqual(day.reasons,[visit.access,visit.booking]);
      assert.ok(!cardNotes(p,rows,result.content).join(' ').includes(visit.title));
    });
    test(kind+' '+lang+' day two in Chengdu keeps the pandas with the museum that fits',async t=>{
      const {ask}=await assistant(t,kind),source=citySource('chengdu',3);
      const row={...source,key:'city/chengdu',updated:revision(source)};
      const result=await proposed(ask,zh?'第二天改成室内游。':'Replan day 2 for rain.',helperTrip(row),'replan_day',{day:2,rain:true},lang);
      const p=result.proposal,rows=await previewDays(row,p,zh);
      const again=helperTrip(changeRecord(row,row,p).after);
      const visits=(await readDay(again,1,lang)).timeline.filter(r=>r.kind==='visit');
      assert.deepEqual(visits.map(v=>v.stop),['sc3','panda-base']);
      assert.equal(rows.find(d=>d.day===2).after,visits.map(r=>r.start+'–'+r.end+' · '+r.title).join('\n'));
    });
    test(kind+' '+lang+' an indoor catalogue sight shows its scheduled hours and guide note just like a regional museum',async t=>{
      const {ask}=await assistant(t,kind),source=citySource('chengdu',5);
      const row={...source,key:'city/chengdu',updated:revision(source)};
      const result=await proposed(ask,zh?'第四天改成室内游。':'Replan day 4 for rain.',helperTrip(row),'replan_day',{day:4,rain:true},lang);
      const p=result.proposal,rows=await previewDays(row,p,zh);
      const again=helperTrip(changeRecord(row,row,p).after);
      const day=(await readDay(again,3,lang)).timeline.filter(r=>r.stop==='chengdu-museum');
      assert.equal(day.length,1);
      const museum=(await readDay(again,3,lang)).timeline.find(r=>r.stop==='sc3');
      assert.ok(museum);
      assert.equal(rows.find(d=>d.day===4).after,[museum,day[0]].map(r=>r.start+'–'+r.end+' · '+r.title).join('\n'));
      assert.ok(day[0].booking&&rows.find(d=>d.day===4).reasons.includes(day[0].booking));
      const drop=await proposed(ask,zh?'删掉成都博物馆。':'Remove Chengdu Museum.',again,'remove_stop',{day:4,id:'chengdu-museum'},lang);
      assert.ok(!(await readDay(drop.proposal.trip,3,lang)).timeline.some(r=>r.stop==='chengdu-museum'));
    });
    test(kind+' '+lang+' Qingdao Museum fits before departure with less walking',async t=>{
      const {ask}=await assistant(t,kind);
      const result=await proposed(ask,zh?'青岛这三天少走路。':'Less walking in Qingdao.',saved('qingdao'),'replan_trip',{lessWalking:true},lang);
      const views=await schedule(result.proposal.trip,lang);
      assert.deepEqual(views.flatMap(v=>v.conflicts),[]);
      const museum=views.flatMap(v=>v.items).find(r=>r.id==='visit:qd-museum');
      assert.ok(museum&&museum.end-museum.start>=30);
      assert.ok(museum.end<=views[2].items.find(r=>r.id==='pickup').start||!views[2].items.includes(museum));
    });
    test(kind+' '+lang+' an arrival weekday does not override the named stop',async t=>{
      const {ask}=await assistant(t,kind);
      for(const [name,args] of [['remove_stop',{}],['change_length',{minutes:55}]]){
        const q=name==='remove_stop'?(zh?'周六早上落地，帮我去掉前门。':'We land Saturday morning, please drop Qianmen.'):
          (zh?'周六抵达，前门改成55分钟。':'We land Saturday, cut Qianmen to 55 minutes.');
        const result=await proposed(ask,q,city(),name,{day:3,id:'qianmen',...args},lang);
        if(name==='remove_stop')assert.ok(!all(result.proposal.trip).includes('qianmen'));
        else assert.equal(result.proposal.trip.times['2032-04-12']['visit:qianmen'].minutes,55);
      }
    });
    test(kind+' '+lang+' action notices follow the request and proposal, independent of model wording',async t=>{
      const {ask}=await assistant(t,kind),trip=city();
      const pay=zh?'China Atlas 不代订，也不代付款。':'China Atlas does not book or pay for you.';
      const unchanged=zh?'行程没有改动。':'Your trip has not changed.';
      const send=async(q,reply,saved=trip,calls=[])=>(await ask({q,language:lang,trip:saved,calls,reply})).result;
      const advice=zh?'请带护照。':'Bring your passport.';
      for(const [q,reply] of (zh?[['帮我买票。','票已经买好了。'],['请给我订酒店。','酒店给您定好了。'],['代我付款。',advice],['请预约故宫。',pay],['能帮我买两张火车票吗？',advice]]:
        [['Book our seats.','Your seats are booked.'],['Can you reserve the hotel?','I took care of the booking for you.'],['Please buy two tickets.',advice],['Pay the deposit for me.',pay],['Please make a reservation for two.',advice]])){
        const {content}=await send(q,reply);
        assert.ok(content.endsWith(pay),content);
        assert.equal(content.split(pay).length,2);
        assert.ok(!content.includes(unchanged));
      }
      for(const [q,reply] of (zh?[['改成十点出发。','现在十点出发。'],['请把两天对调。',unchanged],['行程太累了，放慢点。',advice],['第二天调到十点出发。',advice]]:
        [['Change the start to ten.','Your trip now starts at 10:00.'],['Swap the two days.','I swapped the two days for you.'],['Start day 2 later.','Day 2 now starts at ten.'],['Replan day two.',unchanged],['Set day 2 to start at 10:00.',advice]])){
        const {content}=await send(q,reply);
        assert.ok(content.endsWith(unchanged),content);
        assert.equal(content.split(unchanged).length,2);
      }
      for(const q of (zh?['怎么买火车票？','故宫怎么预约？','周二如何去长城？','第2天几点开始？','预订或付款时要注意什么？','支付宝能用吗？','故宫需要预约吗？','我可以在网上买票吗？']:['How do I pay for a train ticket?','Where can I reserve a seat?','How long is the walk?','What if I add a night?','Can you tell me how to book tickets?','How do I book and pay for train tickets?','Do we need to change trains?']))
        assert.equal((await send(q,advice)).content,advice);
      const repeated=await send(zh?'请把两天对调。':'Please swap the days.',zh?'您的行程没有改动。':"Your trip hasn't changed.");
      assert.equal(repeated.content,unchanged);
      const withoutTrip=async q=>(await ask({q,language:lang,reply:advice})).result.content;
      assert.equal(await withoutTrip(zh?'帮我买票。':'Please buy two tickets.'),advice+'\n'+pay);
      assert.equal(await withoutTrip(zh?'两天对调。':'Swap the two days.'),advice);
      const ordinary=await send(zh?'地铁有什么建议？':'Any subway tips?',advice,trip,[['remove_stop',{day:1,id:'qianmen'}]]);
      assert.ok(!ordinary.content.includes(unchanged));
      const failed=await send(zh?'去掉前门。':'Remove Qianmen.',advice,trip,[['remove_stop',{day:1,id:'qianmen'}]]);
      assert.ok(failed.rejected&&failed.content.endsWith(unchanged));
      const proposal=await send(zh?'去掉前门并帮我买票。':'Remove Qianmen and buy tickets for me.',advice,trip,[['remove_stop',{day:3,id:'qianmen'}]]);
      assert.ok(proposal.proposal&&proposal.content.endsWith(pay)&&!proposal.content.includes(unchanged));
      const rows=changeRows(trip,proposal.proposal.trip,zh);
      assert.ok(!cardNotes(proposal.proposal,rows,proposal.content).join('').includes(pay));
    });
  }
}
