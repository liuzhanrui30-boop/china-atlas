import {test} from 'node:test';
import assert from 'node:assert/strict';
import {quickRequest} from '../src/quickRequest';
import {exactWeatherPlace,findWeatherPlaces,weatherPlaces} from '../src/weatherPlaces';
import {forecastPoint} from '../src/forecastPoints';
import {remainingCitySlots,roadDay,type RoadDay} from '../src/roadToday';
import {places} from '../src/catalog';
import {defaultPreferences,buildTrip} from '../src/planner';
import {cityBookingDays,regionBookingDays} from '../src/bookingDays';
import {regionalIds,regionalDays,regionalGuide,regionalStays,defaultRegionPlan} from '../src/regionPlan';
import {addressKey} from '../src/regionStore';
import {tripSpec} from '../src/agent';
import type {BookingContext} from '../src/bookings';
import type {HubTrip} from '../src/tripHub';

test('private requests choose a device tool before sign in or network consent',()=>{
  const cases:Record<string,string[]>={
    now:["What's next?",'Show me today’s plan','下一站去哪','我今天的行程','现在去哪儿','Where do we go now?'],
    hotel:['Where is my hotel?','Show me my hotel address','我的酒店在哪','回酒店'],
    spending:['How much have I spent?','How much did we spend?','Add an expense','My expenses','我花了多少钱','记一笔'],
    stations:['PVG T2','北京南站','Beijing South','beijingnan','上海虹桥','How do I get to Hong Kong West Kowloon Station?'],
    prepare:['My checklist','准备清单','行前准备'],
    bookings:['My reservations','What have I booked?','我的预订在哪？','My tickets'],
    weather:['weather','今天的天气','Will it rain today?'],
    tomorrow:['Weather tomorrow','明天会下雨吗'],
  };
  for(const [kind,queries] of Object.entries(cases))for(const q of queries)assert.equal(quickRequest(q)?.kind,kind,q);
  for(const q of ['My train','When is my next train?','我的高铁几点出发','What time does my train leave?']){
    assert.equal(quickRequest(q,true)?.ticket,'train',q);
  }
  for(const q of ['What time is my flight?','我的航班几点起飞','My next flight'])assert.equal(quickRequest(q)?.ticket,'flight',q);
  assert.equal(quickRequest('大兴机场站')?.search,'大兴机场站');
});

test('a request about an itinerary is not redirected to an unrelated private tool',()=>{
  for(const q of ['How much will the trip cost?','Can I take a train to Beijing?','Where is Shanghai?','Where should we stay?',
    'Six days in Yunnan for two people','Two days in Shanghai','weather in 6 months','Plan a route if it rains',
    'Help me change day 3','How do I get high speed train tickets?','How can I pay in China?',
    '云南玩六天','去南京怎么玩','请规划第一天的行程','预算多少钱','上海','Guangzhou','How long to the airport?']){
    assert.equal(quickRequest(q),undefined,q);
  }
  for(const q of ['What’s next?','checklist','weather'])assert.equal(quickRequest(q,true),undefined,q);
});

test('the weather tool supports the complete published list and disambiguates broad regions',()=>{
  assert.equal(weatherPlaces().length,177);
  for(const spot of weatherPlaces()){
    assert.ok(forecastPoint(spot.id));
    for(const name of [spot.zh,spot.en])assert.equal(findWeatherPlaces(name)[0]?.id,spot.id,name);
  }
  for(const [q,id] of [['明天北京下雨吗','beijing'],['Will it rain in Shanghai tomorrow?','shanghai'],['Weather in Xi’an tomorrow','xian'],
    ['Weather at the Forbidden City tomorrow','stop-bj0']] as const){
    const intent=quickRequest(q);
    assert.equal(intent?.kind,'tomorrow',q);
    assert.equal(exactWeatherPlace(intent!.search!)?.id,id,q);
  }
  for(const input of ['Yunnan','Great Wall','云南','Tibet']){
    assert.ok(findWeatherPlaces(input).length>1,input);
    assert.equal(exactWeatherPlace(input),undefined,input);
  }
});

const at=(day:string,time='09:30')=>Date.parse(day+'T'+time+':00+08:00');
const t=(text:string)=>text;
test('the local assistant follows current city, checked stops and imminent bookings without exporting them',()=>{
  const trip=buildTrip(defaultPreferences());
  const days=cityBookingDays(trip,places,'en');
  const testDay=trip.days[1]!,date=testDay.date;
  const row:HubTrip={kind:'city',key:'city/first',start:days[0]!.date,end:days.at(-1)!.date,phase:'now',updated:1,
    item:{id:'first',name:'China',updatedAt:'0',trip}};
  const context:BookingContext={items:[],days,commit:()=>false};
  const morning=()=>roadDay(row,context,places,at(date),'en',t)!;
  assert.equal(morning().index,1);
  const slots=remainingCitySlots(trip,testDay,places);
  assert.ok(slots.length);
  assert.equal(morning().next?.address,slots[0]!.address);
  trip.visited=[slots[0]!.place.id];
  assert.notEqual(morning().next?.address,slots[0]!.address);
  context.items.push({id:'b-test',kind:'train',title:'Private train',time:'10:00',date,dayKey:days[1]!.key,address:'Private station'});
  assert.equal(morning().focus.priority,true);
  assert.equal(morning().focus.minutes,30);
  assert.equal(roadDay(row,context,places,at(date,'23:30'),'en',t)?.next,undefined);
  context.items[0]!.dayKey='old-trip';
  assert.equal(morning().focus.review,true);
  assert.equal(morning().focus.priority,false);
  assert.ok(!JSON.stringify(tripSpec(trip)).includes('Private'));
});

test('all regional travel days use the booked night and a published local weather point',()=>{
  let checks=0;
  for(const id of regionalIds){
    const plan=defaultRegionPlan(id);
    const days=regionalDays(plan);
    const guide=regionalGuide(id);
    const list=regionalStays(days);
    const addresses=Object.fromEntries(list.map((s,i)=>[addressKey(s),'Hotel '+i]));
    const row:HubTrip={kind:'region',key:'region/'+id,start:plan.start,end:days.at(-1)!.date,updated:2,phase:'now',
      item:{plan,visits:[],addresses,updated:2,done:[]}};
    const context={items:[],days:regionBookingDays(plan,'en'),commit:()=>false};
    for(const d of days){
      const read=():RoadDay=>roadDay(row,context,places,at(d.date),'en',t)!;
      const first=read();
      const night=list.find(s=>s.checkIn<=d.date&&d.date<s.checkOut);
      assert.equal(first.date,d.date);
      assert.equal(first.hotel,night&&addresses[addressKey(night)]);
      if(first.forecast)assert.ok(forecastPoint(first.forecast));
      const stop=d.picks[0];
      if(stop!==undefined){
        assert.ok(first.forecast);
        const spot=guide.stops[stop]!;
        const title=spot.key==='bj0'?'Forbidden City':spot.name;
        assert.equal(first.next?.title,title);
        if(first.next?.hold)assert.equal(first.next.address,undefined);
        row.item.visits!.push(d.date+'/'+stop);
        assert.notEqual(read().next?.title,title);
      }
      checks++;
    }
  }
  assert.ok(checks>100);
});
