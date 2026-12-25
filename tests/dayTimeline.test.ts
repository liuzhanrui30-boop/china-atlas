import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cities,places} from '../src/catalog';
import {clock,mealDetails} from '../src/dayDetails';
import {editDay,proposeEdit,repairDay,type DayEdit} from '../src/dayEdits';
import {dayTimeline,type Timeline} from '../src/dayTimeline';
import {readDayTimes,readTiming} from '../src/dayTiming';
import {readRegionFragment,regionFragment} from '../src/regionStore';
import {printableTimeline} from '../src/dayPrint';
import {buildTrip,defaultPreferences,nextDate,openOn,paces,templatePreferences,templates,type Preferences,type Trip} from '../src/planner';
import {defaultRegionPlan,regionalDays,regionalIds,suggestStart} from '../src/regionPlan';
import {possibleClosure} from '../src/regionAccess';
import {loadSightGuides,type Guides} from '../src/sightGuides';
import {isTrip} from '../src/tripsStore';
import {guideHours} from '../src/visitFit';

const allGuides=async():Promise<Guides>=>Object.assign({},...await Promise.all(
  (['beijing','xian','shanghai'] as const).map(loadSightGuides)));
const source=(trip:Trip)=>({trip,catalog:places});
const start='2030-05-05';
function verify(view:Timeline){
  const {day,items}=view;
  const context=day.date+' '+view.summary;
  assert.ok(items.length,context);
  const kinds=items.map(r=>r.kind);
  for(const [i,row] of items.entries()){
    assert.ok(row.start<row.end,context+' '+row.id);
    if(i){
      assert.ok(items[i-1]!.end<=row.start,context+' overlaps '+row.id);
      assert.ok(row.start-items[i-1]!.end<45,context+' unexplained gap before '+row.id);
    }
    if(row.kind==='free'){
      assert.equal(row.start,items[i-1]!.end);
      assert.equal(row.end,items[i+1]!.start);
      assert.ok(row.end-row.start>=45&&row.fixed&&row.details.length,context);
      assert.equal(row.cost,undefined);assert.equal(row.walk,undefined);
    }
    if(row.kind==='move'||row.kind==='return'){
      assert.ok(row.mode&&row.to&&row.context,context);
      if(row.mode==='check'){
        assert.equal(row.cost,undefined);
        assert.match(row.context,/Check the route in your map app|请在地图应用中确认路线/);
      }else if(day.costs)assert.ok(row.cost&&row.cost[0]<=row.cost[1],context);
    }
    if(row.kind==='visit'||row.kind==='evening'&&row.stop){
      const stop=row.stop!;
      if(!row.continuation){
        const before=items.slice(0,i).reverse().find(r=>r.kind==='visit'||r.kind==='move');
        assert.equal(before?.id,'move:'+stop.id,context+' transfer to '+stop.id);
        if(stop.meeting)assert.equal(stop.place?.id,'mogao');
        assert.equal(before?.to,stop.meeting?.name??stop.name);
      }
      assert.ok(!stop.closed,context);
      if(stop.regionKey)assert.ok(!possibleClosure(stop.regionKey,day.date));
      if(stop.place){
        assert.ok(openOn(stop.place,day.date));
        const range=guideHours(stop.place,day.date);
        if(range&&!stop.place.hours?.startsWith('Last entry')){
          assert.ok(row.start>=range.open&&row.end<=range.close,context+' hours '+row.title);
          if(!row.continuation&&range.entry!==undefined)assert.ok(row.start<=range.entry,context);
        }
      }
      if(stop.open!==undefined)assert.ok(row.start>=stop.open,context);
      if(stop.close!==undefined)assert.ok(row.end<=stop.close,context);
      if(stop.entry!==undefined&&!row.continuation)assert.ok(row.start<=stop.entry,context);
    }
  }
  if(day.kind==='full'){
    assert.ok(items.length>=10,context);
    for(const expected of ['breakfast','leave','rest','lunch','dinner','evening','return'] as const)assert.ok(kinds.includes(expected),context+' '+expected);
    const visits=items.filter(r=>(r.kind==='visit'||r.kind==='evening'&&r.stop)&&!r.continuation);
    if(visits.length===1&&visits[0]!.stop!.place?.id==='army'){
      // A late start can leave only the trip back. Do not invent a
      // second visit or count the same pits again after lunch.
      const pits=visits[0]!;
      assert.equal(pits.end-pits.start,210,context);
      assert.ok(pits.details.some(d=>d.label==='Return to town'&&d.value.includes('Huaqing Palace')),context);
      assert.ok(items.some(r=>r.kind==='return'&&r.start>=pits.end&&r.end-r.start>=45),context);
    }else assert.ok(visits.length>=2||visits.length===1&&visits[0]!.stop!.minutes>=330,context+' missing second visit');
  }
  if(day.leg){
    for(const expected of ['pack','luggage','move','station','journey'] as const)assert.ok(kinds.includes(expected),context+' '+expected);
    const j=kinds.indexOf('journey');
    assert.equal(items[j-1]!.kind,'station');
    assert.equal(items[j-1]!.end,items[j]!.start);
    if(!day.departure)assert.ok(kinds.includes('checkin'));
  }
  for(const row of items.filter(r=>r.kind==='station')){
    const minutes=row.end-row.start;
    assert.ok(row.mode==='flight'?minutes>=120&&minutes<=180:minutes>=60&&minutes<=90,context);
  }
}
// Compare complete sentences across days. Names, times, ticket amounts
// and short interface labels are facts that need to stay visible on each day.
function uniqueInstructions(view:Timeline,seen:Set<string>){
  const messages=[...view.notes,...view.items.flatMap(r=>r.details)];
  const today=new Set(messages.flatMap(m=>m.value.split(/(?<=。)|(?<=\.)\s+/).map(s=>s.trim()).filter(s=>/[.。]$/.test(s))));
  for(const sentence of today){
    assert.ok(!seen.has(sentence),view.day.date+' · '+sentence);
    seen.add(sentence);
  }
}
function verifyTrip(trip:Trip,guides:Guides){
  const snapshot=JSON.stringify(trip);
  const prose=new Set<string>(),enText=new Set<string>(),zhText=new Set<string>();
  let previous=-Infinity;
  for(const [i,d] of trip.days.entries()){
    const v=dayTimeline(source(trip),i,'en',guides);
    assert.deepEqual(v.conflicts.map(c=>c.message),[],v.summary);
    verify(v);
    assert.ok(v.items[0]!.start+i*1440>=previous,'overnight overlap '+v.summary);
    previous=v.items.at(-1)!.end+i*1440;
    for(const id of d.stops)assert.ok(v.visited.some(s=>s.id===id),'omitted '+id);
    for(const s of v.visited)if(s.guide)for(const line of [s.guide.why,s.guide.photo,s.guide.avoid])for(const sentence of line){
      assert.ok(!prose.has(sentence),sentence);prose.add(sentence);
    }
    const zh=dayTimeline(source(trip),i,'zh',guides);
    uniqueInstructions(v,enText);uniqueInstructions(zh,zhText);
    assert.deepEqual(zh.items.map(r=>[r.id,r.start,r.end]),v.items.map(r=>[r.id,r.start,r.end]));
    assert.match(zh.summary,/[\u3400-\u9fff]/);
  }
  assert.equal(JSON.stringify(trip),snapshot);
}
test('all 21 sample itineraries keep the original stops, fit hours, transfers, meals and overnight connections',async()=>{
  assert.equal(templates.length,21);
  const guides=await allGuides();
  for(const t of templates)verifyTrip(buildTrip({...templatePreferences(t),start}),guides);
});
test('12 generated itineraries, one to fourteen days, use the guided answers',async()=>{
  const guides=await allGuides();
  const lengths=[1,2,3,4,5,6,7,8,9,10,12,14];
  for(const [i,count] of lengths.entries()){
    const pref:Preferences={...defaultPreferences(count,count>6?['beijing','xian','shanghai']:[(['beijing','shanghai','xian'] as const)[i%3]!]),
      start,pace:paces[i%3]!,startTime:['08:00','09:00','10:00'][i%3],
      ...([2,5,8].includes(count)?{people:3,childAges:[4],foodNeeds:['noSpice'] as ['noSpice']}:{}),
      ...([3,6,9].includes(count)?{mobility:'limited' as const}:{}),
      ...(count===14?{arrivalTime:'23:10',departureTime:'06:20'}:{})};
    const trip=buildTrip(pref);
    verifyTrip(trip,guides);
    if(count===14){
      const first=dayTimeline(source(trip),0),last=dayTimeline(source(trip),13);
      assert.equal(first.items[0]!.start,1390);assert.equal(first.visited.length,0);
      assert.equal(last.items.at(-1)!.end,380);assert.equal(last.visited.length,0);
      assert.match(clock(first.items.at(-1)!.end),/\+1/);
    }
  }
});
test('fourteen-day stays with noon starts keep walks distinct and timed interiors open',async()=>{
  const guides=await allGuides();
  for(const city of ['beijing','xian','shanghai'] as const){
    const trip=buildTrip({...defaultPreferences(14,[city]),start,startTime:'12:00',people:2,childAges:[4],mobility:'limited'});
    verifyTrip(trip,guides);
    const ids=trip.days.flatMap((_,i)=>dayTimeline(source(trip),i,'en',guides).visited.map(s=>s.id));
    assert.equal(new Set(ids).size,ids.length);
  }
});
test('regional plans honour dated closures and local transfer modes',async()=>{
  const guides=await allGuides();
  for(const id of regionalIds){
    const plan=defaultRegionPlan(id,start),enText=new Set<string>(),zhText=new Set<string>();
    plan.start=suggestStart(plan)??start;
    for(const [i,d] of regionalDays(plan).entries()){
      const v=dayTimeline({plan},i,'en',guides);
      uniqueInstructions(v,enText);uniqueInstructions(dayTimeline({plan},i,'zh',guides),zhText);
      assert.deepEqual(v.conflicts.map(c=>c.message),[],id+' '+v.summary);
      if(d.kind==='visit')assert.equal(v.visited.filter(s=>s.regionKey).length,d.picks.length,id);
      verify(v);
    }
  }
});
test('departure meals use the origin menu and train and airport buffers precede boarding',async()=>{
  const guides=await allGuides();
  for(const [from,to,mode] of [['beijing','xian','train'],['shanghai','taipei','flight']] as const){
    const trip=buildTrip({...defaultPreferences(5,[from,to]),start});
    const view=dayTimeline(source(trip),trip.days.findIndex(d=>d.rail!==undefined),'en',guides);
    verify(view);
    assert.equal(view.day.leg?.mode,mode);
    for(const [id,city] of [['breakfast',from],['journey',from],['dinner',to]] as const){
      const row=view.items.find(r=>r.id===id)!;
      assert.ok(row.waiter);
      if(id==='dinner')assert.equal(cities[city].dishes!.filter(d=>row.waiter!.includes(d.chinese)).length,2);
      else{
        assert.match(row.waiter,id==='breakfast'?(from==='beijing'?/芝麻烧饼/:/粢饭团/):(from==='beijing'?/烧饼夹牛肉/:/葱油饼/));
        assert.match(row.waiter,/打包/);
        if(id==='breakfast')assert.ok(row.dishes?.every(d=>d.portable));
      }
    }
  }
});
test('regional time and walk edits survive local reload without altering shared links',async()=>{
  const guides=await allGuides(),plan=defaultRegionPlan('bj','2030-05-07');
  const input={plan},fragment=regionFragment(plan),days=regionalDays(plan);
  const before=dayTimeline(input,0,'en',guides);
  assert.ok(before.items.find(r=>r.id==='visit:bj1')!.start>=960);
  const suggested=before.day.stops[0]!;assert.ok(suggested.suggested);
  const moved=editDay(input,before,{kind:'order',id:suggested.id,offset:1})!;
  const ordered=dayTimeline(moved,0,'en',guides);
  assert.equal(ordered.day.stops[0]!.id,'bj1');
  const saved=editDay(moved,ordered,{kind:'time',id:'visit:bj1',at:640})!;
  assert.ok('plan' in saved);
  const times=readDayTimes(JSON.parse(JSON.stringify(saved.times)),days.map(d=>d.date));
  const reloaded=dayTimeline({plan,times},0,'zh',guides);
  assert.equal(reloaded.items.find(r=>r.id==='visit:bj1')!.start,640);
  assert.equal(reloaded.day.stops[0]!.id,'bj1');
  assert.equal(regionFragment(saved.plan),fragment);
  assert.deepEqual(readRegionFragment(fragment,'bj'),plan);
  const removed=editDay(saved,reloaded,{kind:'remove',id:suggested.id})!;
  assert.deepEqual(dayTimeline(removed,0,'en',guides).visited.map(s=>s.id),['bj1']);
  const structural=proposeEdit(input,before,{kind:'add',id:'bj3'},'en',guides)!;
  assert.ok(structural.message&&structural.fix&&'plan' in structural.fix);
  assert.ok(structural.fix.plan.order.includes(3));assert.ok(!plan.order.includes(3));
});
function example(){
  const trip=buildTrip({...defaultPreferences(4,['beijing']),start:'2030-05-06'});
  delete trip.fillGaps; // A pre-R4b saved plan. Only an explicit edit can add a stop.
  trip.days.forEach(d=>{d.stops=[]});trip.days[1]!.stops=['palace','jingshan'];
  return source(trip);
}
test('free time covers long waits, including edited starts, and disappears below 45 minutes',async()=>{
  const guides=await allGuides(),src=example();
  const before=dayTimeline(src,1,'en',guides);
  const afterVisit=before.items.find(r=>r.id==='visit:jingshan')!.end;
  const idle=before.items.find(r=>r.id==='free:dinner')!;
  assert.deepEqual([idle.start,idle.end],[afterVisit,1050]);
  assert.equal(idle.title,'Free time');
  assert.match(await printableTimeline(src,'zh',1),/自由时间/);
  for(const wait of [44,45,90]){
    const move=before.items.find(r=>r.id==='move:palace')!;
    const moved=editDay(src,before,{kind:'time',id:move.id,at:move.start+wait})!;
    const v=dayTimeline(moved,1,'en',guides);
    verify(v);
    assert.equal(v.items.some(r=>r.id==='free:move:palace'),wait>=45);
    if(wait>=45)assert.equal(v.items.find(r=>r.id==='free:move:palace')!.end,move.start+wait);
    assert.deepEqual(v.cost,before.cost);assert.equal(v.walking,before.walking);
  }
});
test('a free block only suggests a rest while a room is available',async()=>{
  const src=example(),guides=await allGuides();
  const first=src.trip.days[0]!,last=src.trip.days.at(-1)!;
  first.kind='arrival';src.trip.preferences.arrivalTime='07:00';src.trip.preferences.startTime='12:00';
  last.kind='departure';src.trip.preferences.departureTime='20:00';
  const arrival=dayTimeline(src,0,'en',guides),departure=dayTimeline(src,3,'en',guides);
  verify(arrival);verify(departure);
  assert.ok(arrival.items.some(r=>r.kind==='free'&&r.context.includes('Rest at the hotel')));
  const outside=departure.items.find(r=>r.id==='free:pickup')!;
  assert.ok(outside.start>=departure.items.find(r=>r.id==='bags')!.end);
  assert.doesNotMatch(outside.context,/hotel/i);
  assert.match(outside.details[0]!.value,/Pick up stored bags/);
  const pickup=departure.items.filter(r=>r.id==='pickup');
  assert.equal(pickup.length,1);
  assert.equal(pickup[0]!.end,departure.items.find(r=>r.id==='out')!.start);
});
test('every edit is immutable, reflows the next transfer, and restores from the original record',async()=>{
  const guides=await allGuides(),original=example(),v=dayTimeline(original,1,'en',guides);
  const snapshot=JSON.stringify(original);
  const edits:[DayEdit,string[]][]=[
    [{kind:'order',id:'palace',offset:1},['jingshan','palace']],
    [{kind:'replace',id:'palace',with:'beihai'},['beihai','jingshan']],
    [{kind:'remove',id:'palace'},['jingshan']],
    [{kind:'add',id:'beihai'},['palace','jingshan','beihai']],
  ];
  for(const [edit,expected] of edits){
    const value=editDay(original,v,edit)!;assert.ok('trip' in value&&isTrip(value.trip));
    const after=dayTimeline(value,1,'en',guides);
    assert.deepEqual(after.visited.map(s=>s.id),expected);
    assert.deepEqual(after.items.filter(r=>r.kind==='move').map(r=>r.id),
      [...expected.map(k=>'move:'+k),...after.items.some(r=>r.id==='evening'&&r.to)?['night']:[]]);
  }
  for(const patch of [{at:600},{minutes:125}]){
    const next=editDay(original,v,{kind:'time',id:'visit:palace',...patch})!;
    const after=dayTimeline(next,1,'en',guides);
    assert.notEqual(v.items.find(r=>r.id==='rest')!.start,after.items.find(r=>r.id==='rest')!.start);
    assert.ok('trip' in next&&isTrip(JSON.parse(JSON.stringify(next.trip))));
    verify(after);
  }
  const clash=proposeEdit(original,v,{kind:'time',id:'visit:palace',at:1260},'en',guides)!;
  assert.ok(clash.message&&clash.fix);assert.match(clash.message,/16:00/);
  const fixed=dayTimeline(clash.fix,1,'en',guides);assert.equal(fixed.conflicts.length,0);verify(fixed);
  assert.equal(fixed.items.find(row=>row.id==='visit:palace')!.end,17*60);
  assert.equal(JSON.stringify(original),snapshot);
  assert.deepEqual(readTiming({foo:{minutes:-3},bad:{at:1440},ok:{at:0,minutes:5}}),{ok:{at:0,minutes:5}});
});
test('repairs preserve independent changes and find a feasible slot for an extra stop',async()=>{
  const guides=await allGuides(),original=example();
  original.trip.days[1]!.timing={breakfast:{minutes:40}};
  const before=dayTimeline(original,1,'en',guides);
  for(const edit of [{kind:'time',id:'visit:palace',minutes:600},{kind:'add',id:'great-wall'}] as const){
    const proposal=proposeEdit(original,before,edit,'en',guides);
    assert.ok(proposal?.message&&proposal.fix);
    const fixed=dayTimeline(proposal.fix,1,'en',guides);
    assert.equal(fixed.conflicts.length,0);assert.equal(fixed.day.timing.breakfast?.minutes,40);
    if(edit.kind==='add')assert.ok(fixed.visited.some(s=>s.id===edit.id));
    verify(fixed);
  }
  const monday=example();
  monday.trip.days[0]!.stops=['palace'];monday.trip.days[1]!.stops=[];
  const closed=dayTimeline(monday,0,'en',guides);
  const repair=repairDay(monday,closed,'visit:palace','en',guides);
  assert.ok(repair);assert.equal(dayTimeline(repair.fix,0,'en',guides).conflicts.length,0);
});
test('public print keeps bilingual routing and edited times, omits personal data and escapes markup',async()=>{
  const input=example();input.trip.stays={beijing:'PRIVATE-HOTEL'};
  input.trip.days[1]!.timing={'visit:palace':{at:600}};
  input.trip.days[1]!.custom=[{title:'PRIVATE-NOTE',id:'note'}];
  input.trip.preferences.foodNeeds=['allergies'];
  input.trip.preferences.arrivalPoint='PRIVATE-A';input.trip.preferences.departurePoint='PRIVATE-B';
  input.catalog=places.map(p=>p.id==='palace'?{...p,name:'<script>evil</script>'}:p);
  for(const lang of ['en','zh'] as const){
    const text=await printableTimeline(input,lang);
    assert.doesNotMatch(text,/PRIVATE|<script>|Allergy|过敏/);assert.match(text,/&lt;script&gt;/);
    assert.match(text,/10:00–13:00/);assert.match(text,/Meridian Gate|午门/);
    assert.match(text,/Breakfast|早餐/);assert.match(text,/Photo spot|拍照位置/);
    const region=await printableTimeline({plan:defaultRegionPlan('sn',nextDate(start,1),[0])},lang);
    assert.match(region,/Pit 1|一号坑/);assert.match(region,/Show to waiter|出示给服务员/);
  }
});
test('meal cards preserve dietary restrictions without inventing suitable dishes',()=>{
  const src=example(),view=dayTimeline(src,1);
  for(const kind of ['breakfast','lunch','dinner'] as const){
    const meal=mealDetails(view.day,kind,view.day.area,'en');
    assert.equal(meal.dishes.length,2);assert.ok(meal.dishes.every(d=>meal.waiter.includes(d.chinese)));
    assert.ok(meal.cost);
  }
  src.trip.preferences.foodNeeds=['allergies','vegetarian'];
  const day=dayTimeline(src,1).day;
  const protectedMeal=mealDetails(day,'dinner',day.area,'zh');
  assert.equal(protectedMeal.dishes.length,0);assert.match(protectedMeal.waiter,/过敏/);assert.match(protectedMeal.waiter,/吃素/);
});
