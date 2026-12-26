import test from 'node:test';
import assert from 'node:assert/strict';
import {places} from '../src/catalog';
import {regions} from '../src/regions';
import {buildTrip,defaultPreferences} from '../src/planner';
import {localizeCard,passDays,passPages,ticketPage,wrapPassText} from '../src/dayPass';
import {regionCalendar,regionReminders,regionTravelCard} from '../src/regionFiles';
import {defaultRegionPlan,regionalGuide,type RegionId} from '../src/regionPlan';
import {regionalTasks} from '../src/regionTasks';
import {preparationCalendar,travelCardFile} from '../src/tripFiles';
import {preparation} from '../src/preparation';
import {ticketGates} from '../src/wayfinding';

test('a day card has at most three rows per page and includes every public sight in order',()=>{
  for(const city of new Set(places.map(p=>p.city))){
    const trip=buildTrip({...defaultPreferences(5,[city]),start:'2030-05-05'});
    const day=trip.days[1]!;
    day.stops=places.filter(p=>p.city===city).map(p=>p.id);
    day.custom=[{id:'PRIVATE',title:'PRIVATE'}];
    day.agent={hour:8,note:'PRIVATE',original:day.stops};
    const pages=passPages(passDays({trip,catalog:places})).filter(d=>d.day===2);
    assert.doesNotMatch(JSON.stringify(pages),/PRIVATE/);
    assert.ok(pages.every(p=>p.rows.length<=3&&p.pages===pages.length));
    assert.deepEqual(pages.flatMap(d=>d.rows.map(r=>r.name)),places.filter(p=>p.city===city).map(p=>p.name));
    for(const page of pages){
      for(const row of ticketPage(page,{}).rows){
        const flat=(v:string)=>v.replace(/\s/g,'');
        assert.equal(flat(wrapPassText(row.pin,14.9).join('')),flat(row.pin));
        assert.equal(flat(wrapPassText(row.name,17).join('')),flat(row.name));
      }
    }
  }
});

test('all 34 regions keep printable destinations and skip completed and expired reminders',()=>{
  const now=new Date('2029-12-02T22:00:00Z');
  for(const r of regions){
    const plan=defaultRegionPlan(r.id,'2030-02-01',[0,1,2,3]);
    const guide=regionalGuide(r.id),tasks=regionalTasks(plan);
    const days=passDays({plan,done:['PRIVATE']});
    const pages=passPages(days);
    assert.ok(days.every(d=>d.rows.length>0));
    for(const s of guide.stops)assert.ok(pages.some(d=>d.rows.some(v=>v.name===s.name)));
    for(const lang of ['en','zh'] as const){
      const {file,count}=regionReminders(plan,[tasks[0]!.id],lang,now);
      assert.ok(count>0);
      assert.equal([...file.matchAll(/BEGIN:VALARM/g)].length,count);
      assert.equal([...file.matchAll(/DTSTART:.*T090000/g)].length,count);
      assert.equal(new Set([...file.matchAll(/DTSTART:.*/g)].map(v=>v[0])).size,count);
      for(const line of file.split('\r\n'))assert.ok(Buffer.byteLength(line)<=75);
      assert.doesNotMatch(file,/PRIVATE|#journey|rooms-|BEGIN:ATTACH/);
      assert.equal(regionReminders(plan,tasks.map(t=>t.id),lang,now).count,0);
      assert.equal(regionReminders(plan,[],lang,new Date('2031-05-01')).count,0);
    }
  }
});

test('gate choices are optional, ticket specific and cannot introduce arbitrary pins into a day card',()=>{
  for(const [key,group] of Object.entries(ticketGates)){
    const plan=defaultRegionPlan(key.slice(0,2) as RegionId,'2030-04-03',[Number(key[2])]);
    const page=passPages(passDays({plan,done:[]})).find(p=>p.rows.some(r=>r.gate===key))!;
    const unresolved=ticketPage(page,{[key]:'PRIVATE'});
    assert.equal(unresolved.phrase,'match');
    const zh=localizeCard(unresolved,word=>'接驳 · '+word);
    const index=unresolved.rows.findIndex(r=>r.gate===key);
    const original=unresolved.rows[index]!;
    assert.equal(original.review,page.rows[index]!.review,key);
    assert.match(zh.rows[index]!.hint,/^请(?:核对(?:船票上的码头|票面信息)|确认当天是否开放)$/);
    assert.match(original.hint,/^(?:Match the pier on your ticket|Match your ticket|Check for closure)$/);
    assert.deepEqual(zh.rows[index],{...original,hint:zh.rows[index]!.hint});
    assert.doesNotMatch(JSON.stringify(unresolved),/PRIVATE/);
    const html=regionTravelCard(plan,'en'),cal=regionCalendar(plan,'en');
    for(const gate of group.list){
      const selected=ticketPage(page,{[key]:gate.pin});
      assert.ok(selected.rows.some(r=>r.pin===gate.pin));
      assert.ok(!unresolved.rows.some(r=>r.pin===gate.pin));
      assert.ok(html.includes(gate.pin));
      assert.ok(!cal.includes('LOCATION:'+gate.pin));
    }
  }
});

test('matching a ticket keeps a real closure or timing warning in both languages',()=>{
  const trip=buildTrip(defaultPreferences(4,['shanghai'],'2030-05-05'));
  for(const [index,time,hint,zh] of [
    [1,'09:00','Check for closure','请确认当天是否开放'],
    [2,'16:05','Recheck visit time','请核对参观时间'],
  ] as const){
    const day=trip.days[index]!;
    day.stops=['sh-museum'];
    day.agent={hour:9,startTime:time,original:day.stops};
    const page=passPages(passDays({trip,catalog:places})).find(p=>p.day===index+1)!;
    for(const pin of ['',ticketGates.sh3!.list[0]!.pin]){
      const card=ticketPage(page,{sh3:pin});
      assert.equal(card.rows[0]!.review,true);
      assert.equal(card.rows[0]!.hint,hint);
      assert.equal(localizeCard(card,s=>s).rows[0]!.hint,zh);
    }
  }
});

test('the printable visit card never instructs a driver to go to an assumed ticket gate',()=>{
  const trip=buildTrip({...defaultPreferences(5,['xiamen']),start:'2030-05-05'});
  trip.days[1]!.stops=['gulangyu'];
  const html=travelCardFile(trip,places,'en');
  assert.match(html,/First|厦门第一码头/);assert.match(html,/核对票上的地点/);
  assert.doesNotMatch(html,/请带我去 [^<]*码头/);
  const now=new Date('2029-01-01T01:00:00Z');
  assert.ok(preparationCalendar(trip,places,'en',now).count>0);
  trip.checked=preparation(trip,places,'en').tasks.map(t=>t.id);
  assert.equal(preparationCalendar(trip,places,'en',now).count,0);
});
