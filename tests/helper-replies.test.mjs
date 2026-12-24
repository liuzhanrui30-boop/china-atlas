import {test} from 'node:test';
import assert from 'node:assert/strict';
import {conciseReply} from '../server/reply.mjs';
import {assistant} from './helper-fixture.mjs';
import {advice,falseClaims} from './booking-advice.mjs';

test('checking hours is advice, a dated confirmation or a numbered receipt is not',()=>{
  for(const text of ['I confirmed the opening hours.','The hotel deposit is paid at check-in.','The card is charged when you exit.'])
    assert.equal(conciseReply(text,'en'),text);
  assert.equal(conciseReply('我已确认开放时间。','zh'),'我已确认开放时间。');
  assert.equal(conciseReply('已为您预订了明天的车票。进站要带护照。','zh'),'进站要带护照。');
  assert.equal(conciseReply('Your booking is confirmed for Thursday. Take your passport.','en'),'Take your passport.');
  assert.match(conciseReply('1. I booked your tickets.\n2. Your order has been placed.','en'),/Confirm bookings/);
});

for(const [i,lang] of ['en','zh'].entries()){
  test(lang+' keeps ordinary travel advice and drops only false completion claims',()=>{
    assert.ok(advice.length>=30&&falseClaims.length>=15);
    for(const pair of advice)assert.equal(conciseReply(pair[i],lang),pair[i]);
    for(const pair of falseClaims){
      let unresolved=0;
      const clean=raw=>conciseReply(raw,lang,false,()=>unresolved++);
      assert.match(clean(pair[i]),i?/向商家确认/:/Confirm bookings/);
      const left=i?'从东门进。':'Use the east gate.',right=i?'带上护照。':'Bring your passport.',space=i?'':' ';
      assert.equal(clean([left,pair[i],right].join(space)),left+space+right);
      assert.equal(unresolved,1);
    }
  });
  for(const kind of ['local','worker'])test(kind+' '+lang+' charges only retained advice',async t=>{
    const {ask,usage}=await assistant(t,kind,false);
    const q=i?'预订需要什么？':'What do I need to book?';
    const send=async reply=>(await ask({q,reply})).result.content;
    assert.match(await send(falseClaims[0][i]),i?/向商家确认/:/Confirm bookings/);
    assert.equal(usage().free_used,0);
    assert.equal(usage().answered_today,0);
    assert.equal(await send(advice[0][i]),advice[0][i]);
    assert.equal(await send(falseClaims[1][i]+(i?'':' ')+advice[2][i]),advice[2][i]);
    assert.equal(usage().free_used,2);
  });
}

test('trip claims need a completed edit to the traveller’s own itinerary',()=>{
  for(const [lang,keep,drop] of [
    ['en',['We added a map of the route.','The museum schedule was updated last year.',
      'After your itinerary is updated, check the train times.','I updated the museum opening hours.'],
      ['I moved Qianmen.','I’ve added the Summer Palace.','I rescheduled your stop.','Your itinerary has been updated.']],
    ['zh',['我们添加了路线图。','博物馆搬迁了。','更新行程后，请检查车次。'],
      ['我已移除前门。','已为您添加颐和园。','您的行程已调整。']]
  ]){
    for(const text of keep)assert.equal(conciseReply(text,lang),text);
    for(const text of drop){
      const sep=lang==='en'?' ':'';
      assert.equal(conciseReply(text+sep+keep[0],lang),keep[0]);
      assert.equal(conciseReply(text,lang,true),text);
    }
  }
});
