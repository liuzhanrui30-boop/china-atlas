import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cityIds,cities,places} from '../src/catalog.ts';
import {guide,loadGuides,checkEntry,contextFor} from '../server/knowledge.mjs';
import {conciseReply} from '../server/reply.mjs';
import {entryRoutes,entryVerified} from '../src/entryCheck.ts';
import {knowHow} from '../src/knowHow.ts';
import {helperTrip} from '../src/helperTrip.ts';
import {noticesFor} from '../src/notices.ts';
import {assistant,citySource,regionSource,start} from './helper-fixture.mjs';

test('Helper separates mapped outings from local visits and keeps the square booking advice',async()=>{
  for(const lang of ['en','zh']){
    for(const p of places.filter(p=>p.outing)){
      const [s]=(await guide({topic:p.city,sight:p.id,date:'2027-01-13'},lang)).sights;
      assert.equal(s.standalone,p.id!=='tiananmen-square',p.id);
      assert.equal(s.travelDays,p.outing.stay?2:0,p.id);
      if(p.id==='tiananmen-square'){
        assert.equal(s.area,places.find(q=>q.id==='palace').zone);
        assert.match(s.reservation,/1–7 days ahead.*noon/);
        assert.match(s.tip,/Palace Museum.*Recheck/);
      }
      if(p.id==='ming-tombs')assert.match(s.transport,/Sacred Way only/);
    }
  }
});

test('every city and practical article is grounded in the app, with date-specific notices and guide steps',async()=>{
  assert.equal(cityIds.length,41);
  for(const topic of cityIds){
    const listing=await guide({topic,date:start},'en');
    assert.equal(listing.transit,cities[topic].transport);
    assert.equal(listing.airport,cities[topic].airport);
    assert.deepEqual(listing.sights.map(s=>s.id),places.filter(p=>p.city===topic).map(p=>p.id));
    const guides=await loadGuides(topic);
    const sight=listing.sights.find(s=>guides[s.id]).id;
    for(const lang of ['en','zh']){
      const detail=(await guide({topic,sight,date:start},lang)).sights[0];
      assert.equal(detail.entry,guides[sight].entry[+(lang==='zh')]);
      assert.equal(detail.steps.length,guides[sight].steps.length);
    }
  }
  for(const [topic,article] of Object.entries(knowHow)){
    const result=await guide({topic},'zh');
    assert.equal(result.answer,article.answer[1]);
    assert.deepEqual(result.steps,article.steps.map(s=>s[1]));
  }
  const date='2027-01-13',id='ly-museum';
  const result=await guide({topic:'luoyang',sight:id,date},'en');
  assert.equal(result.sights[0].availableInPlan,false);
  assert.equal(result.sights[0].notices[0].detail,noticesFor(id,date)[0].detail[0]);
  assert.match(JSON.stringify(await contextFor('How do I use Alipay?','en')),/Alipay/);
  assert.match(JSON.stringify(await contextFor('How do I buy high speed train tickets?','en')),/12306/);
  assert.match(JSON.stringify(await contextFor('Am I eligible for visa-free transit?','en')),/approved ports/);
  await assert.rejects(guide({topic:'luoyang',sight:'palace'},'en'));
});

const entry={country:'US',days:7,start:'2027-02-01',onward:false,cities:['beijing']};
test('entry lookup carries the same caveats, authority links and verification date as the app',()=>{
  for(const lang of ['en','zh']){
    const result=checkEntry(entry,lang),i=+(lang==='zh');
    assert.equal(result.confirmWithAuthority,true);
    assert.equal(result.checked,entryVerified);
    assert.deepEqual(result.routes,entryRoutes(entry).map(r=>({title:r.title[i],ok:r.ok,url:r.url,detail:r.detail[i],problems:r.problems.map(p=>p[i])})));
    assert.ok(result.routes.some(r=>!r.ok&&r.problems.length));
  }
  assert.throws(()=>checkEntry({...entry,country:'ZZ'},'en'));
});

test('brief plain replies strip greetings, emoji, excess bullets and false claims in both languages',()=>{
  const clean=conciseReply('Hello! As an AI assistant, use 12306. 🚆\n- A\n- B\n- C\n- D\n- E\n- F','en');
  assert.equal(clean,'use 12306.\n- A\n- B\n- C\n- D\n- E');
  assert.equal(conciseReply('您好！作为一个人工智能助手，出发前请核对时间。🙂','zh'),'出发前请核对时间。');
  for(const sentence of ['I booked tickets for you.','Your flight has been booked.','We have paid for the room.','Your payment was successful.','Booking confirmed!'])
    assert.match(conciseReply(sentence,'en'),/Confirm bookings and payments directly/);
  for(const sentence of ['我已为你预订门票。','已经付款了。','酒店预订成功。'])assert.match(conciseReply(sentence,'zh'),/向商家确认/);
  assert.ok(conciseReply('Ask the station. '.repeat(140),'en').length<=850);
  assert.ok(conciseReply('请向场馆核对。'.repeat(140),'zh').length<=320);
});

for(const kind of ['local','worker']){
  test(kind+' uses local facts before the first answer and verifies the public entry tool',async t=>{
    const {ask}=await assistant(t,kind);
    const {rounds,outputs,result}=await ask({q:'How do I use Alipay?',calls:[['lookup_guide',{topic:'pay-setup'}]],
      reply:'Hello! Link a card before you leave. 💳'});
    assert.ok(rounds[0].messages[0].content.includes(knowHow['pay-setup'].answer[0]));
    assert.deepEqual(outputs[0].steps,knowHow['pay-setup'].steps.map(s=>s[0]));
    assert.equal(result.content,'Link a card before you leave.');
    const visa=await ask({q:'我需要签证吗？',calls:[['lookup_entry',entry]],reply:'您好！请向移民管理部门确认。'});
    assert.deepEqual(visa.outputs[0],checkEntry(entry,'zh'));
    assert.equal(visa.result.content,'请向移民管理部门确认。');
    const closed=await ask({q:'Is Luoyang Museum open on 2027-01-13?',calls:[
      ['lookup_guide',{topic:'luoyang',sight:'ly-museum',date:'2027-01-13'}]],reply:'Try Yingtian Gate while the museum is closed.'});
    assert.match(closed.rounds[0].messages[0].content,/renovation/);
    assert.ok(closed.outputs[0].sights[0].notices[0].closed);
    assert.match(closed.result.content,/Yingtian Gate/);
  });

  test(kind+' sends only public itinerary fields, time edits and locks, never local records or private text',async t=>{
    const {ask,post,usage}=await assistant(t,kind,false);
    const c=citySource(),r=regionSource();
    const marker='PRIVATE_FIXTURE';
    for(const source of [c,r]){
      source.item.bookings=[{date:'2032-04-11',time:'09:00',title:marker,address:marker,dayKey:marker,id:marker,kind:'train'}];
      source.item.spending={notes:marker};
    }
    c.item.trip.stays={beijing:marker};
    c.item.trip.preferences.arrivalPoint=marker;
    c.item.trip.days[0].custom=[{title:marker,id:marker,note:marker}];
    c.item.trip.days[2].agent={hour:9,original:[],note:marker};
    c.item.trip.days[2].timing={'visit:temple-heaven':{at:585,note:marker}};
    r.item.addresses={'0/2032-04-10/2032-04-12':marker};
    r.item.times={'2032-04-13':{'visit:yn1':{at:600,note:marker}}};
    for(const source of [c,r]){
      const city=source.kind==='city',trip=helperTrip(source),day=city?3:4;
      assert.ok(!JSON.stringify(trip).includes(marker));
      assert.ok(trip.lockedDates.includes('2032-04-11'));
      const {rounds,outputs}=await ask({q:'Read the timeline.',trip,calls:[['read_day',{day}]],reply:'Check the visit time.'});
      assert.doesNotMatch(JSON.stringify(rounds),/PRIVATE_FIXTURE|private-local-id|Private name/);
      assert.equal(outputs[0].timeline.find(r=>r.kind==='visit').start,city?'09:45':'10:00');
      const body={language:'en',messages:[{role:'user',content:'Read this trip.'}],trip};
      for(const value of [
        {...trip,notes:marker},{...trip,bookings:[]},{...trip,plan:{...trip.plan,hotelAddress:marker}},
        {...trip,areas:{[start]:marker}},{...trip,times:{[start]:{[marker]:{minutes:60}}}},
        {...trip,times:{[start]:{breakfast:{at:480,note:marker}}}},
        {...trip,needs:{...trip.needs,allergyDetails:marker}}
      ])assert.equal((await post({...body,trip:value})).status,400);
      for(const content of ['Booking reference: A5P31','订单号：ZXQ98765','Hotel address: 21 Private Road','Private notes: room 19','E12345678']){
        for(const role of ['assistant','user'])assert.equal((await post({...body,messages:[{role,content},...body.messages]})).status,400,content);
      }
    }
    assert.equal(usage().free_used,2);
  });
  test(kind+' rejects a closed sight on a new draft as well as on saved trips, with a local alternative',async t=>{
    const {ask,usage}=await assistant(t,kind,false);
    const spec={cities:['qingdao'],start:'2027-01-12',days:3,roundTrip:false,budget:'Comfort',pace:'Balanced',
      interests:['History'],mustSee:['qd-beer'],excluded:[],details:[{day:2,stops:['qd-beer']}],startHour:9};
    const {result}=await ask({q:'Plan three days in Qingdao.',calls:[['build_itinerary',spec]],reply:'Your plan is ready.'});
    assert.equal(result.draft,undefined);
    assert.match(result.content,/closed.*21 February.*Try /);
    const regional=await ask({q:'Plan Henan.',regionalSupport:true,calls:[
      ['read_region',{id:'ha'}],['build_region',{id:'ha',start,order:['ha3','ha0']}]],reply:'Ready.'});
    assert.equal(regional.result.regional,undefined);
    assert.match(regional.result.content,/renovation.*Yingtian/);
    assert.equal(usage().free_used,0);
  });
}
