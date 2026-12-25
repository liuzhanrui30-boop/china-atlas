import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chinaClock,dayFocus,plannedTarget,relativeTime} from '../src/today';
import {bookingAgenda,type Booking,type BookingContext} from '../src/bookings';
import {defaultRegionPlan,regionalDays,regionalIds} from '../src/regionPlan';
import {readVisits,regionFragment} from '../src/regionStore';
import {regionalRainOption} from '../src/rainPlans';

const date='2027-01-06',prev='2027-01-05',next='2027-01-07';
const local=(s:string)=>Date.parse(date+'T'+s+':00+08:00');
const train:Booking={id:'b-123',title:'Train',kind:'train',date,time:'09:00',dayKey:'a'};
const hotel:Booking={...train,id:'hotel',date:prev,kind:'stay',time:'18:00',end:'12:00',overnight:true};
const data=(...items:Booking[]):BookingContext=>({items,commit:()=>false,days:[prev,date,next].map(d=>({date:d,key:'a',name:'City'}))});

test('China clock is independent of device time zone, including the local date boundary',()=>{
  assert.deepEqual(chinaClock(Date.parse('2027-01-06T10:00:00-08:00')),{date:next,time:'02:00',period:'night'});
  assert.deepEqual(chinaClock(Date.parse('2027-01-05T16:00:00Z')),{date,time:'00:00',period:'night'});
  assert.equal(chinaClock(local('06:49')).period,'dawn');
  assert.equal(chinaClock(local('16:59')).period,'day');
  assert.equal(chinaClock(local('17:00')).period,'sunset');
  assert.equal(relativeTime(65,true),'1 小时 5 分钟后');assert.equal(relativeTime(60,false),'In 1 hr');
});

test('new reservations outrank hotel stays, completed and unverified bookings never take over',()=>{
  const context=data(hotel,train,{...train,id:'closed',done:true,time:'07:40'},{...train,id:'changed',dayKey:'b',time:'07:50'});
  assert.equal(bookingAgenda([hotel,train],context.days,local('07:00')).next?.item.id,train.id);
  assert.equal(bookingAgenda([hotel,{...hotel,id:'duplicate'}],context.days,local('07:00')).clashes.length,2);
  assert.equal(bookingAgenda([hotel,{...train,date:prev,time:'18:00'}],context.days,Date.parse(prev+'T08:00Z')).clashes.length,2);
  const early=dayFocus(context,date,local('07:23'));
  assert.equal(early.priority,false);assert.equal(early.review,true);
  const due=dayFocus(context,date,local('08:30'));
  assert.equal(due.booking?.item.id,train.id);assert.equal(due.priority,true);assert.equal(due.minutes,30);
  assert.equal(dayFocus(context,date,local('09:01')).booking,undefined);
  assert.equal(dayFocus(context,prev,local('08:30')).priority,false);
  assert.equal(dayFocus(data({...hotel,kind:'flight'}),date,local('03:20')).booking?.current,true);
});

test('conflicting non-hotel appointments and visits that run into a reservation surface a warning',()=>{
  const urgent=dayFocus(data(train,{...train,id:'meal',kind:'meal',time:'08:15',end:'10:00'}),date,local('08:20'));
  assert.equal(urgent.clash,true);assert.equal(urgent.booking?.item.id,train.id);
  const full=dayFocus(data(train),date,local('06:59'),180);
  assert.equal(full.tight,true);assert.equal(full.priority,true);
  const previous=dayFocus(data({...train,date:next}),next,local('23:30'),600);
  assert.equal(previous.priority,false);
});

test('an expired itinerary block goes into review without marking a visit or guessing opening hours',()=>{
  const first={untilMinute:720},second={untilMinute:865};
  const plan=[first,second];
  assert.equal(plannedTarget(plan,date,local('11:59')).next,first);
  assert.deepEqual(plannedTarget(plan,date,local('12:00')),{next:second,earlier:[first]});
  assert.deepEqual(plannedTarget(plan,date,local('21:46')),{next:undefined,earlier:plan});
  assert.equal(plannedTarget(plan,next,local('21:46')).next,first);
  assert.equal(plannedTarget([{}],date,local('21:46')).earlier.length,0);
});

test('regional visit marks are local, valid for the exact date and prevent rain edits',()=>{
  for(const id of regionalIds){
    const p=defaultRegionPlan(id,date);
    for(const d of regionalDays(p))for(const i of d.picks){
      const key=d.date+'/'+i;
      assert.deepEqual(readVisits(p,[key,key,'unknown',null]),[key]);
      assert.deepEqual(readVisits({...p,start:'2027-01-30'},[key]),[]);
      assert.ok(!regionalRainOption(p,i,[key],[],date).next);
      assert.equal(regionFragment(Object.assign({},p,{visits:[key]})),regionFragment(p));
    }
  }
});
