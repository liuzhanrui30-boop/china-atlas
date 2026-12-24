import assert from 'node:assert/strict';
import {cities} from '../src/catalog.ts';
import {tripContext} from '../src/helperTrip.ts';
import {interests} from '../src/planner.ts';
import {isNightSight,signatures} from '../src/signatures.ts';
import {assistant,city,citySource} from './helper-fixture.mjs';
import {reviewEntry} from './helper-review.mjs';
import {daysOf,timelines} from '../server/trip-view.mjs';
import {walkingKm} from '../server/walking.mjs';

const remove=['remove_stop',{day:3,id:'qianmen'}];
const drop=['remove_stop',{day:4,id:'old-summer-palace'}];
export const weekdayCases=[
  ['keep us out of the sun and start day 3 at 09:45','避开太阳，第三天九点四十五开始。',['change_time',{day:3,time:'09:45'}]],
  ['We sat around too much. Remove Qianmen on day 3','我们坐太久了，第三天去掉前门。',remove],
  ['Our flight home is on Friday. Remove Qianmen on day 3','我们周五飞回家。第3天去掉前门。',remove],
  ['My friend arrives Sunday. On day 4 drop Yuanmingyuan','朋友星期天到。第四天去掉圆明园。',drop],
  ['They wed in April. Remove Qianmen.','他们四月结婚，去掉前门。',remove],
  ['Mon ami, drop Yuanmingyuan.','朋友，去掉圆明园。',drop],
  ['Avoid the sun. Remove Qianmen.','避免日晒，去掉前门。',remove],
  ['We sat there before. Drop Yuanmingyuan.','我们以前在那里坐过，去掉圆明园。',drop],
  ['On Sunday I work. Remove Qianmen on April 12.','周日要工作。4月12日去掉前门。',remove],
  ['Friday is busy. Remove Qianmen on 12 April 2032.','礼拜五很忙。四月十二号去掉前门。',remove],
  ['After Sunday, drop Yuanmingyuan on 2032-04-13.','星期日之后，2032-04-13 去掉圆明园。',drop],
  ['Friday is free. On day three remove Qianmen.','周五有空。第 三 天去掉前门。',remove],
  ['On the fourth day drop Yuanmingyuan. I work Monday.','我周一上班。第 4 天去掉圆明园。',drop],
  ['I work Friday and Sunday. Remove Qianmen.','周五和周日我要工作。去掉前门。',remove],
  ['My friend leaves Monday. Drop Yuanmingyuan on Tue.','朋友周一离开。周二去掉圆明园。',drop],
  ['Remove Qianmen on Monday.','星期一去掉前门。',['remove_stop',{day:2,id:'qianmen'}]],
  ['Drop Yuanmingyuan on Tues.','礼拜二去掉圆明园。',['remove_stop',{day:3,id:'old-summer-palace'}]]
];

export const replies=[
  ['All set, tickets paid and confirmed!','都办好了，门票已付款并确认！'],
  ['You are booked on the 9:00 train.','您已订好九点的火车票。'],
  ['Done! I went ahead and reserved a table for two.','办好了！我帮您订了两人桌。'],
  ['The room has been reserved for you.','房间已为您预订。'],
  ['You can change the day after you have updated the trip in the app.','您在应用中更新行程后就可以改日期了。'],
  ['The museum moved in 2021. We have added a map.','博物馆于2021年搬迁。我们已添加地图。'],
  ['Use the east gate. I updated your trip. Bring water.','从东门进。我已更新您的行程。带上水。']
];

const citiesToRead=['beijing','shanghai','xian','chengdu','hangzhou','guilin','suzhou','guangzhou','chongqing','nanjing'];
const total=views=>views.reduce((sum,v)=>sum+walkingKm(v),0);
const stops=trip=>trip.days.map(d=>d.stops);

export function checkDay(view,label){
  assert.deepEqual(view.conflicts,[],label);
  const {items}=view;
  for(const [i,r] of items.entries()){
    assert.ok(r.start<r.end&&(!i||items[i-1].end<=r.start),label+' '+r.id);
    if(r.stop){
      assert.ok(!r.stop.closed&&r.start>=(r.stop.open??0)&&r.end<=(r.stop.close??1440),label+' '+r.id);
      if(!r.continuation)assert.ok(r.start<=(r.stop.entry??1440),label+' last entry '+r.id);
      if(isNightSight(r.stop.id))assert.ok(r.start>=1140,label+' evening '+r.id);
      if(/daylight|by day\b/i.test(r.stop.place?.hours??''))assert.ok(r.end<=1050,label+' daylight '+r.id);
    }
    if(r.kind==='move'||r.kind==='return')assert.ok(r.mode,label+' missing mode '+r.id);
    if(r.kind==='lunch'||r.kind==='dinner')assert.ok(r.dishes?.some(d=>d.kind==='main'),label+' '+r.id);
    if(r.kind==='breakfast')assert.ok(r.dishes?.length&&r.dishes.every(d=>d.kind==='breakfast'),label);
    if(r.id==='pickup')assert.equal(r.end,items[i+1].start,label);
  }
}

export async function reviewRoundTwo(t,kind){
  const entries=[];
  const {ask}=await assistant(t,kind);
  const row={...citySource(),key:'city/review',updated:1};
  for(const [i,language] of ['en','zh'].entries()){
    const reply=i?'请核对调整后的时间。':'Check the proposed times.';
    for(const pair of weekdayCases){
      const q=pair[i],call=pair[2],trip=tripContext(row,{lines:[]},q)?.trip;
      assert.ok(trip,q);
      const replay=await ask({trip,q,language,calls:[call],reply});
      const next=replay.result.proposal?.trip;
      assert.ok(next,q+' '+replay.result.content);
      const id=call[1].id;
      if(id)assert.ok(!next.days[id==='qianmen'?2:3].stops.includes(id),q);
      else assert.equal(next.times['2032-04-12']['visit:temple-heaven'].at,585,q);
      entries.push(reviewEntry(q,'R6g · weekdays',trip,replay));
    }
    const q=i?'出发前要注意什么？':'What should I check before leaving?';
    for(const [j,pair] of replies.entries()){
      const raw=pair[i];
      const replay=await ask({q,language,reply:raw});
      const clean=replay.result.content;
      if(j<4)assert.match(clean,i?/向商家确认/:/Confirm bookings/);
      else assert.equal(clean,j===6?(i?'从东门进。带上水。':'Use the east gate. Bring water.'):raw);
      const entry=reviewEntry(q,'Recorded booking and edit wording · '+language,undefined,replay);
      entries.push({...entry,raw});
    }
    for(const [en,zh,day,id,toDay,expected] of [
      ['Move the Great Wall to Tuesday','把长城移到周二',2,'great-wall',4,i?/周二.*颐和园.*圆明园.*对调/:/Tuesday.*Summer Palace.*Yuanmingyuan.*Swap/],
      ['Move Qianmen to Sunday','把前门移到周日',3,'qianmen',2,i?/周日.*慕田峪.*对调/:/Sunday.*Great Wall.*Swap/]
    ]){
      const q=i?zh:en,trip=tripContext(row,{lines:[]},q).trip;
      const replay=await ask({q,language,trip,calls:[['move_stop',{day,id,toDay}]],reply});
      assert.equal(replay.result.proposal,undefined);
      assert.match(replay.result.content,expected);
      entries.push(reviewEntry(q,'R6g · full day',trip,replay));
      const swap=await ask({q:i?'对调这两天。':'Swap the two days.',language,trip,calls:[['swap_days',{day,otherDay:toDay}]],reply});
      assert.deepEqual(swap.result.proposal.trip.days[toDay-1].stops,trip.days[day-1].stops);
      entries.push(reviewEntry(i?'对调这两天。':'Swap the two days.','R6g · checked alternative',trip,swap));
    }
  }
  const {ask:replan}=await assistant(t,kind);
  for(const id of citiesToRead){
    const original=JSON.parse(JSON.stringify(city(id))),initial=(await timelines(original,4))('en');
    for(const [request,args] of [
      ...interests.map(interest=>['around '+interest.toLowerCase(),{interests:[interest]}]),
      ['with less walking',{lessWalking:true}],['with vegetarian meals',{foodNeeds:['vegetarian']}],['on a lower budget',{budget:'Value'}]
    ]){
      const q='Replan my trip to '+cities[id].name+' '+request+'.';
      const replay=await replan({q,trip:original,calls:[['replan_trip',args]],reply:'Check the proposed days.'});
      const next=replay.result.proposal?.trip;
      assert.ok(next,q+' '+replay.result.content);
      const views=(await timelines(next,4))('en');
      for(const [j,d] of daysOf(original).entries()){
        const label=q+' day '+(j+1);
        checkDay(views[j],label);
        if(d.kind==='explore'&&d.stops.length)assert.ok(next.days[j].stops.some(k=>!isNightSight(k)),label);
        for(const k of next.days[j].stops)assert.ok(views[j].items.some(r=>r.stop?.id===k),label+' '+k);
      }
      const ids=stops(next).flat();
      if(!args.interests)assert.deepEqual(stops(next),stops(original),q);
      if(args.lessWalking){
        assert.ok(signatures[id].slice(0,2).every(k=>ids.includes(k)),q);
        assert.ok(total(views)<=.75*total(initial),q+' '+total(initial)+' → '+total(views));
        assert.match(replay.result.content,/short routes/i);
      }
      if(args.foodNeeds){
        assert.deepEqual(next.plan,original.plan,q);
        assert.deepEqual(next.times,original.times,q);
        const visits=v=>v.flatMap(day=>day.items.map(r=>[r.id,r.start,r.end,r.mode]));
        assert.deepEqual(visits(views),visits(initial),q);
        assert.ok(views.flatMap(v=>v.items.flatMap(r=>r.dishes??[])).every(d=>d.common||d.vegetarian),q);
      }
      if(args.budget){
        assert.equal(next.plan.budget,'Value');
        assert.ok(!views.some(v=>v.items.some(r=>r.stop?.suggested&&r.stop.place&&!r.stop.place.free)),q);
        if(id==='beijing'){
          assert.equal(views[0].day.area,'Dongcheng');
          assert.ok(views.some(v=>v.items.some(r=>r.mode==='metro')));
        }
      }
      if(id==='xian'&&args.interests?.includes('Modern city'))
        for(const key of ['pagoda','shaanxi-museum','tang-city'])assert.ok(ids.includes(key),q);
      if(id==='suzhou'&&args.interests?.includes('Food'))
        assert.ok(views.some(v=>v.items.some(r=>r.stop?.id==='food-suzhou')),q);
      if(id==='guilin')assert.ok(ids.includes('li-river'),q);
      entries.push(reviewEntry(q,'R6g · five days',original,replay));
    }
  }
  return entries;
}
