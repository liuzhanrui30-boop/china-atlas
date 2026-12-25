import test from 'node:test';
import assert from 'node:assert/strict';
import {citySource,regionSource,start} from './helper-fixture.mjs';
import {quickRequest} from '../src/quickRequest.ts';
import {savedTool} from '../server/trip-tools.mjs';
import {afterDaylight} from '../server/full-days.mjs';
import {helperAreas,helperTrip} from '../src/helperTrip.ts';
import {cardNotes,changeRecord,changeRows,previewDays,revision} from '../src/helperApply.ts';
import {saveRegionPlan,readRegionPlans,replaceRegionRecord,addressKey} from '../src/regionStore.ts';
import {regionalDays,regionalStays} from '../src/regionPlan.ts';
import {hotelKey,hotelFor,hotelStays} from '../src/overnights.ts';
import {places} from '../src/catalog.ts';
import {printSection,publicDay} from '../src/dayPrint.ts';
import {dayTimeline} from '../src/dayTimeline.ts';
import {renameTrip} from '../src/tripNames.ts';
import {hubTitle} from '../src/tripHub.ts';
import {loadTrips,persistTrips} from '../src/tripsStore.ts';
import {agreed,consent} from '../src/consentStore.ts';
import {purchase,restorePurchases,recheckPurchases,store,playCheck} from '../src/billing.ts';

function storage(t){
  const items=new Map();
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,v),removeItem:k=>items.delete(k)
  }});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage});
  return items;
}
test('one device permission covers questions, text and photos, and can be withdrawn',t=>{
  const items=storage(t);
  assert.equal(agreed(),false);
  assert.equal(consent(true),true);
  assert.equal(agreed(),true);
  assert.deepEqual([...items.values()],['yes']);
  assert.equal(consent(false),true);
  assert.equal(agreed(),false);
  assert.equal(items.size,0);
});
const offer={type:'subscription',product:'membership',name:'Helper membership',price:'localized offer',renewal:'renewal terms from the store'};
const supportedProducts=[{product:offer.product,type:offer.type}];
function fakeStore(){
  const events=[];
  const bridge={available:true,products:async()=>[offer],
    async buy(...args){events.push(['buy',...args]);return 'receipt'},
    async owned(){events.push(['owned']);return ['receipt','receipt']}};
  const check=async(action,token)=>{
    events.push([action,token]);
    return action==='account'?{obfuscatedAccountId:'from server',supportedProducts}:{member:token==='receipt'};
  };
  return {events,bridge,check};
}
test('no billing without a complete store offer and a server-issued account identifier',async()=>{
  const {events,bridge,check}=fakeStore();
  for(const id of [undefined,null,0,'','  '])
    await assert.rejects(purchase(bridge,offer,async()=>({obfuscatedAccountId:id,supportedProducts})),/unavailable/);
  await assert.rejects(purchase(bridge,offer,async()=>{throw Error('signed out')}),/signed out/);
  await assert.rejects(purchase(store,offer,check),/unavailable/);
  await assert.rejects(purchase(bridge,{...offer,price:''},check),/unavailable/);
  await assert.rejects(purchase(bridge,offer,playCheck('/unused','prior','en',()=>'')),/sign_in_required/);
  assert.deepEqual(events,[]);
  assert.equal(await purchase(bridge,offer,check),'active');
  assert.deepEqual(events,[['account',undefined],['buy',offer,'from server'],['verify','receipt']]);
  assert.equal(await purchase({...bridge,buy:async()=>undefined},offer,check),'cancelled');
  assert.equal(await purchase({...bridge,buy:async()=>'unconfirmed'},offer,check),'pending');
  await assert.rejects(restorePurchases(bridge,async()=>{throw Error('purchase_conflict')}),/purchase_conflict/);
});
test('checkout needs fresh server support for the exact ID and kind, including future passes',async()=>{
  const {bridge,events}=fakeStore();
  const pass={product:'trip',type:'pass',name:'Trip pass',price:'store display price'};
  const account={obfuscatedAccountId:'server ID'};
  for(const supportedProducts of [undefined,[],[null],[{product:'trip',type:'subscription'}],[{product:'other',type:'pass'}]]){
    await assert.rejects(purchase(bridge,pass,async()=>({...account,supportedProducts,supportsPasses:true})),/unavailable/);
  }
  for(const days of [undefined,0,-1,'2',1.5,Number.MAX_SAFE_INTEGER+1]){
    const supportedProducts=[{type:'pass',product:'trip',days}];
    await assert.rejects(purchase(bridge,{...pass,duration:'Store text'},async()=>({...account,supportedProducts})),/unavailable/);
  }
  const check=async(action,token)=>action==='account'?{...account,supportedProducts:[{type:'pass',product:'trip',days:3}]}:
    {member:action==='verify'&&token==='receipt'};
  for(const invalid of [{price:undefined},{price:'  '},{name:''},{duration:123},{type:'other'}])
    await assert.rejects(purchase(bridge,{...pass,...invalid},check),/unavailable/);
  await assert.rejects(purchase(bridge,{...offer,renewal:' '},async()=>({...account,supportedProducts})),/unavailable/);
  assert.deepEqual(events,[]);
  assert.equal(await purchase(bridge,pass,check),'active');
  assert.deepEqual(events,[['buy',pass,'server ID']]);
});
test('restore uses restore, launch rechecks near, past and missed expiries with verify only',async()=>{
  const {events,bridge,check}=fakeStore();
  const now=Date.now(),access={signedIn:true,identityVerified:true,memberUntil:null};
  assert.equal(await restorePurchases(bridge,check),true);
  assert.deepEqual(events.splice(0),[['owned'],['restore','receipt']]);
  for(const memberUntil of [now+72*3600000,now,now-1,null]){
    assert.equal(await recheckPurchases(bridge,{...access,memberUntil},check,now),true);
    assert.deepEqual(events.splice(0),[['owned'],['verify','receipt']]);
  }
  for(const opts of [{signedIn:false},{identityVerified:false},{memberUntil:now+72*3600000+1}])
    assert.equal(await recheckPurchases(bridge,{...access,...opts},check,now),false);
  assert.equal(await recheckPurchases(store,access,check,now),false);
  assert.deepEqual(events,[]);
});

const privateData=()=>({
  bookings:[{id:'reservation',date:start,kind:'train',time:'13:20',title:'Private train',address:'Private pickup',dayKey:'changed'}],
  spending:{limit:12345,entries:[{id:'e-expense',date:start,category:'food',title:'Private lunch',amount:90,payer:1,members:[1]}]}
});
const rowFor=source=>({...source,key:source.kind+'/sample',updated:revision(source)});
const wire=value=>JSON.parse(JSON.stringify(value));
for(const kind of ['city','region'])test(kind+' applies a real proposal without exposing local data and Undo restores the saved record',async t=>{
  storage(t);
  const source=kind==='city'?citySource():regionSource();
  Object.assign(source.item,privateData());
  if(kind==='city'){
    const {trip}=source.item;
    trip.stays={[hotelKey(trip,0)]:'Private hotel'};
    trip.preferences.arrivalPoint='Private terminal';
    trip.days[0].agent={hour:10,note:'Private note',original:trip.days[0].stops};
    trip.days[0].custom=[{id:'family',title:'Private visit',note:'Private reminder'}];
    persistTrips({items:[source.item],activeId:source.item.id});
    source.item=loadTrips().items[0];
  }else{
    const {plan}=source.item,key=addressKey(regionalStays(regionalDays(plan))[0]);
    saveRegionPlan(plan,[],{expected:null,...privateData(),addresses:{[key]:'Private hotel'}});
    source.item=readRegionPlans()[plan.id];
  }
  const original=structuredClone(source),row=rowFor(source),before=helperTrip(row);
  assert.deepEqual(row.item.spending,privateData().spending);
  assert.doesNotMatch(JSON.stringify(before),/Private|private-local/);
  assert.ok(before.lockedDates.includes(start));
  const proposal=wire(await savedTool(wire(before),'change_pace',{pace:'Relaxed'}));
  assert.throws(()=>changeRecord(row,{...row,updated:row.updated+1},proposal),/stale/);
  const changes=changeRows(before,proposal.trip,false);
  assert.ok(changes.some(r=>r.before.includes('Balanced')&&r.after.includes('Relaxed')));
  assert.ok(!changes.some(r=>r.day===1));
  const {after,before:undo,updated,review}=changeRecord(row,row,proposal);
  assert.deepEqual(undo,original);
  assert.deepEqual(original,source);
  assert.deepEqual(review,['Private train']);
  assert.deepEqual(after.item.bookings,row.item.bookings);
  assert.deepEqual(after.item.spending,row.item.spending);
  assert.doesNotMatch(JSON.stringify(helperTrip(after)),/Private|private-local/);
  assert.ok(updated>row.updated);
  assert.equal(updated,revision(after));
  if(kind==='city'){
    assert.deepEqual(after.item.trip.days[0],source.item.trip.days[0]);
    assert.equal(after.item.trip.preferences.pace,'Relaxed');
    assert.deepEqual(after.item.trip.stays,source.item.trip.stays);
    assert.equal(after.item.trip.preferences.arrivalPoint,'Private terminal');
    assert.doesNotMatch(JSON.stringify(after.item.trip.helper),/Private/);
    const printable=publicDay({trip:after.item.trip,catalog:places},0,'en',{});
    assert.doesNotMatch(printSection(printable,'en'),/Private/);
    assert.deepEqual(dayTimeline({trip:after.item.trip,catalog:places},0),dayTimeline({trip:source.item.trip,catalog:places},0));
    const forged=structuredClone(proposal);
    forged.trip.days[0].stops=[];
    forged.trip.days[0].hour=22;
    assert.throws(()=>changeRecord(row,row,forged),/locked/);
    const prior=loadTrips();
    persistTrips({...prior,items:[after.item]},prior);
    assert.deepEqual(loadTrips().items[0],wire(after.item));
    assert.throws(()=>persistTrips(prior,prior));
    persistTrips({...prior,items:[undo.item]},loadTrips());
    assert.deepEqual(loadTrips().items[0],original.item);
  }else{
    assert.deepEqual(Object.values(after.item.addresses),['Private hotel']);
    assert.equal(helperTrip(after).plan.relaxed,true);
    assert.deepEqual(helperTrip(after).plan,proposal.trip.plan);
    replaceRegionRecord(after.item,row.updated);
    assert.deepEqual(readRegionPlans()[after.item.plan.id].helper,wire(after.item.helper));
    assert.throws(()=>replaceRegionRecord(undo.item,row.updated));
    replaceRegionRecord(undo.item,updated);
    assert.deepEqual(readRegionPlans()[after.item.plan.id],original.item);
  }
});
test('day-by-day proposal shows both versions and carries timing into the next question',async()=>{
  const row=rowFor(citySource()),before=helperTrip(row);
  const id=before.days[1].stops[0];
  const proposal=await savedTool(before,'change_length',{day:2,id,minutes:65});
  const {after}=changeRecord(row,row,wire(proposal));
  assert.deepEqual(wire(helperTrip(after).times),wire(proposal.trip.times));
  for(const zh of [false,true]){
    const rows=changeRows(before,proposal.trip,zh);
    assert.deepEqual(rows.map(r=>r.day),[2]);
    assert.notEqual(rows[0].before,rows[0].after);
    assert.match(rows[0].after,zh?/1 小时 5 分钟/:/1 hr 5 min/);
  }
});

test('a withdrawal is effective in memory even if the device stops accepting writes',t=>{
  storage(t);
  assert.ok(consent(true));
  const remove=globalThis.localStorage.removeItem;
  globalThis.localStorage.removeItem=()=>{throw Error('read only')};
  assert.equal(consent(false),false);
  assert.equal(agreed(),false);
  globalThis.localStorage.removeItem=remove;
  assert.ok(consent(false));
});

test('changing hotel area updates the day and stay recommendations without replacing the private address',async()=>{
  const source=citySource();
  const trip=source.item.trip;
  trip.stays={[hotelKey(trip,0)]:'Private hotel'};
  const row=rowFor(source),before=helperTrip(row);
  const defaultArea=hotelFor(trip,hotelStays(trip)[0]).area;
  const area=helperAreas(before,0).find(a=>a!==defaultArea);
  assert.ok(area);
  const proposal=await savedTool(wire(before),'change_hotel_area',{day:1,area});
  const next=changeRecord(row,row,wire(proposal)).after.item.trip;
  assert.equal(hotelFor(next,hotelStays(next)[0]).area,area);
  assert.equal(dayTimeline({trip:next,catalog:places},0).day.area,area);
  assert.deepEqual(next.stays,trip.stays);
});

test('every suggestion shown without a connection opens an on-device tool in both languages',()=>{
  for(const [kind,en,zh] of [
    ['hotel','Where is my hotel?','我的酒店在哪里？'],['bookings','When is my next train?','我的下一班火车'],
    ['spending','How much have I spent?','我花了多少钱？'],['stations','Station finder','车站查询'],
    ['currency','Currency converter','货币换算'],['translate','Translate','翻译'],['translate','Translator','翻译器']
  ])for(const text of [en,zh])assert.equal(quickRequest(text,true)?.kind,kind,text);
});

test('proposal dates appear once in the heading, with one stop per line and named removals',async()=>{
  const source=citySource('beijing',3),{days}=source.item.trip;
  days[0].stops=['palace'];days[1].stops=['great-wall','beihai'];days[2].stops=[];
  const row=rowFor(source),before=helperTrip(row),trip=wire(before);
  trip.days[1].stops=['great-wall'];
  trip.times['2032-04-11']={'visit:great-wall':{minutes:90}};
  for(const zh of [false,true]){
    const preview=await previewDays(row,{trip,changes:['Day 2']},zh);
    assert.equal(preview.length,1);
    const day=preview[0];
    assert.equal(day.title,zh?'第 2 天 · 4月11日 周日':'Day 2 · Sun, Apr 11');
    assert.equal(day.before,zh?'慕田峪长城\n北海公园（已移除）':'Mutianyu Great Wall\nBeihai Park (removed)');
    assert.equal(day.after,zh?'慕田峪长城 1 小时 30 分钟':'Mutianyu Great Wall 1 hr 30 min');
    assert.ok(!day.cityChanged);
    const moved=wire(trip);
    moved.days[2].stops=['beihai'];
    const rows=changeRows(before,moved,zh);
    assert.match(rows[0].before,zh?/北海公园（移至第 3 天）/:/Beihai Park \(moved to day 3\)/);
    assert.equal(rows[1].after,zh?'北海公园':'Beihai Park');
  }
});

test('a less-walking removal keeps both sides compact when Beihai is open',async()=>{
  // Same saved day and recorded proposal as the assistant and review screenshots.
  const source=citySource('beijing',3),{trip}=source.item;
  trip.firstVisit=false;
  trip.fillGaps=false;
  trip.days[0].stops=['palace'];
  trip.days[1].stops=['great-wall','beihai'];
  trip.days[2].stops=[];
  const row=rowFor(source),next=wire(helperTrip(row));
  const park=dayTimeline({trip,catalog:places},1).items.find(r=>r.stop?.id==='beihai');
  assert.deepEqual([park.start,park.end,park.stop.close],[1030,1130,1260]);
  assert.equal(afterDaylight(park),false);
  next.days[1].stops=['great-wall'];
  next.days[1].edited=true;
  next.needs.lessWalking=true;
  next.times[trip.days[1].date]={'visit:great-wall':{minutes:90}};
  for(const zh of [false,true]){
    const cards=await previewDays(row,{trip:next,changes:['Day 2']},zh);
    assert.deepEqual(cards.map(c=>[c.day,c.before,c.after]),[
      [2,zh?'慕田峪长城\n北海公园（已移除）':'Mutianyu Great Wall\nBeihai Park (removed)',
        zh?'慕田峪长城 1 小时 30 分钟':'Mutianyu Great Wall 1 hr 30 min']
    ]);
    assert.match(cards[0].reasons.join(' '),zh?/缆车/:/cable car/);

    const before=helperTrip(row);
    const relaxed=await savedTool(wire(before),'change_pace',{pace:'Relaxed'},zh?'zh':'en');
    assert.deepEqual(relaxed.trip.days[1].stops,['great-wall']);
    const compact=days=>days.map(({day,before,after})=>[day,before,after]);
    assert.deepEqual(compact(await previewDays(row,relaxed,zh)),compact(changeRows(before,relaxed.trip,zh)));
  }
});

test('changing dates keeps old and new dates in the title for city and regional trips',()=>{
  for(const source of [citySource(),regionSource()])for(const zh of [false,true]){
    const before=helperTrip(source),trip=wire(before);
    trip.plan.start='2032-04-11';
    const preview=changeRows(before,trip,zh);
    assert.equal(preview[0].title,zh?'第 1 天 · 4月10日 周六 改为 4月11日 周日':'Day 1 · Sat, Apr 10 to Sun, Apr 11');
    for(const day of preview)assert.doesNotMatch(day.before+day.after,/2032-|Apr \d+|4月/);
    const changes=[(zh?'出发日期':'Start')+' · 2032-04-10 → 2032-04-11','Check opening hours'];
    assert.deepEqual(cardNotes({trip,changes},preview,''),['Check opening hours']);
  }
});

test('the card names both cities when a day changes city',()=>{
  const before=helperTrip(citySource()),trip=wire(before);
  trip.days[1].city='shanghai';
  const [day]=changeRows(before,trip,false);
  assert.equal(day.day,2);
  assert.match(day.before,/^Beijing\b/);
  assert.match(day.after,/^Shanghai\b/);
});

for(const kind of ['city','region'])test(kind+' offline rename survives reload, Apply, another rename and Undo',async t=>{
  storage(t);
  const source=kind==='city'?citySource():regionSource();
  const key=kind+'/'+(kind==='city'?source.item.id:source.item.plan.id);
  const load=()=>({kind,item:kind==='city'?loadTrips().items[0]:readRegionPlans()[source.item.plan.id]});
  function replace({item},expected){
    if(kind==='region')return replaceRegionRecord(item,expected);
    const store=loadTrips();
    assert.equal(Date.parse(store.items[0].updatedAt),expected);
    persistTrips({...store,items:[item]},store);
  }
  if(kind==='city')persistTrips({items:[source.item],activeId:source.item.id});
  else saveRegionPlan(source.item.plan,[]);
  const before=load(),base={key,updated:revision(before)};
  const proposal=wire(await savedTool(helperTrip(before),'change_pace',{pace:'Relaxed'}));
  const first=renameTrip(before,'  Private holiday  ');
  replace(first.next,first.expected);
  const renamed=load();
  assert.equal(renamed.item.name,'Private holiday');
  assert.deepEqual(helperTrip(renamed),helperTrip(before));
  const chat=first.renameChat({source:base,lines:[],proposal});
  const applied=changeRecord({...renamed,key,updated:revision(renamed)},chat.source,chat.proposal);
  assert.deepEqual(applied.before,renamed);
  replace(applied.after,revision(renamed));
  assert.equal(load().item.name,'Private holiday');
  const second=renameTrip(load(),'  上海 · Private trip  ');
  replace(second.next,second.expected);
  const session={lines:[],source:{key,updated:applied.updated},applied};
  const stale={...session,source:base};
  assert.equal(second.renameChat(stale),stale,'a rename cannot revive a stale proposal');
  const undo=second.renameChat(session).applied;
  assert.equal(undo.updated,revision(load()));
  replace(undo.before,undo.updated);
  if(kind==='region')saveRegionPlan(load().item.plan,[],{expected:revision(load())});
  const restored=load();
  for(const lang of [true,false])assert.equal(hubTitle(restored,lang,()=>assert.fail('translated private name')),'上海 · Private trip');
  assert.deepEqual(helperTrip(restored),helperTrip(before));
  assert.doesNotMatch(JSON.stringify(helperTrip(restored)),/Private/);
});
