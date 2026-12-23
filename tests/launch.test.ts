import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cities,places} from '../src/catalog';
import {chinaDate,nextDate,defaultPreferences,templatePreferences,templates,tripRoute,buildTrip,dailyBudget,preferencesError} from '../src/planner';
import {fit,markerLayout,national,phoneMapReservations,routeBounds} from '../src/mapLayout';
import {cityPoint} from '../src/mapCities';
import {daysBetween,monthGrid,shiftMonth,tripRange} from '../src/dates';
import {toChinese} from '../src/language';
import {calendarFile,foldCalendar,travelCardFile} from '../src/tripFiles';
import {readSharedTrip,tripCode} from '../src/transfer';
import {tripSpec,makePlan} from '../src/agent';
import {connectionProfile,easierOrder} from '../src/routeOptions';
import {corrections,searchAtlas,suggestedTools} from '../src/discovery';
import {looksPrivate} from '../src/privacy';
import {isTrip} from '../src/tripsStore';

test('month grid starts Sunday, keeps leap day and uses explicit dates across time zones',()=>{
  const grid=monthGrid('2028-02-29');
  assert.equal(grid.length,42);
  assert.equal(grid[0],'2028-01-30');
  assert.ok(grid.includes('2028-02-29'));
  assert.equal(shiftMonth('2028-01-31',1),'2028-02-01');
  assert.equal(shiftMonth('2027-01-01',-1),'2026-12-01');
  assert.equal(daysBetween('2028-02-26','2028-03-01'),4);
  for(const lang of ['en','zh'] as const){
    const label=tripRange('2027-12-30','2028-01-01',lang);
    assert.ok(label.includes('2027')&&label.includes('2028'));
    assert.ok(tripRange('2028-03-01','2028-03-06',lang).includes('2028'));
  }
  assert.equal(nextDate(chinaDate(),0),chinaDate());
});

test('Discover labels clear the translated Regions control and reset button on saved trips and previews',()=>{
  for(const [width,height] of [[320,214],[320,304],[390,304],[430,304],[768,445]] as const){
    for(const entry of templates)for(const translate of [(s:string)=>s,toChinese]){
      const route=tripRoute(templatePreferences(entry));
      const buttonWidth=translate===toChinese?125:150;
      for(const reset of [false,true]){
        const view=reset?national:routeBounds(route.map(cityPoint));
        const reserved=phoneMapReservations(width,height,buttonWidth,reset);
        const pins=markerLayout(fit(view,width,height),width,height,route,translate,reserved,1,[],true);
        assert.equal(pins.filter(p=>p.rank&&p.label).length,new Set(route).size,entry.name);
        const left=Math.max(0,(width-640)/2)+12, top=height-66;
        const right=left+buttonWidth+(reset?54:0);
        for(const {label:r,name} of pins)if(r){
          assert.ok(r.x>=right||r.x+r.w<=left||r.y>=top+46||r.y+r.h<=top,
            width+' '+entry.name+' '+name+' under controls');
        }
      }
    }
  }
});

test('labels stay on screen and avoid controls and each other in every curated route',()=>{
 for(const [width,height] of [[320,214],[390,295],[768,400],[950,508]] as const){
  const mobile=width<900;
  const right=width-(mobile?59:62);
  const reserved=[{x:0,y:height-(mobile?14:55),w:240,h:65},{x:right,y:height-(mobile?60:108),w:68,h:150},
    ...mobile?[]:[{x:0,y:0,w:355,h:52},{x:right,y:0,w:70,h:62}]];
  for(const entry of templates)for(const translate of [(s:string)=>s,toChinese]){
    const route=tripRoute(templatePreferences(entry));
    const pins=markerLayout(fit(national,width,height),width,height,route,translate,reserved);
    assert.equal(pins.filter(p=>p.rank).length,new Set(route).size,entry.name);
    const boxes=[...reserved];
    for(const pin of pins){
      if(pin.rank)assert.ok(pin.label,'missing '+width+' '+entry.name+' '+pin.name);
      const r=pin.label;
      if(!r)continue;
      assert(r.x>=0&&r.y>=0&&r.x+r.w<=width&&r.y+r.h<=height,pin.name);
      for(const b of boxes)assert(r.x>=b.x+b.w||r.y>=b.y+b.h||r.x+r.w<=b.x||r.y+r.h<=b.y,pin.name);
      boxes.push(r);
    }
  }
 }
});

test('search keeps city context, suggests typos and links practical queries directly',()=>{
 assert.equal(corrections('Bejing',places)[0],'Beijing');
 assert.equal(corrections('shangahi',places)[0],'Shanghai');
 assert.equal(corrections('成都',places).length,0);
 assert.ok(searchAtlas('Forbidden city in Beijing',places).places.some(p=>p.id==='palace'));
 assert.equal(suggestedTools('eSIM')[0]?.topic,'Connectivity');
 assert.equal(suggestedTools('Alipay')[0]?.topic,'Payments');
 assert.equal(suggestedTools('紧急求助')[0]?.topic,'emergency');
 assert.equal(suggestedTools('visa free')[0]?.topic,'visa');
 assert.equal(looksPrivate('What is open on 2027-01-14?'),false);
 assert.equal(looksPrivate('a'.repeat(64)),true);
 assert.equal(looksPrivate('A12345678'),true);
});

test('reordering suggests a lower connection cost while retaining cities and fixed endpoints',()=>{
 const prefs=defaultPreferences(14,['beijing','shanghai','xian','suzhou','hangzhou']);
 const order=easierOrder(prefs);
 assert.ok(order);
 assert.equal(order.route[0],prefs.arrival);
 assert.equal(order.route.at(-1),prefs.departure);
 assert.deepEqual(new Set(order.cities),new Set(prefs.cities));
 const old=connectionProfile(tripRoute(prefs)),next=connectionProfile(order.route);
 assert(next.long<old.long || (next.long===old.long&&next.score<old.score));
 const round={...prefs,departure:prefs.arrival};
 const circular=easierOrder(round);
 if(circular)assert.equal(circular.route[0],circular.route.at(-1));
});

test('party is validated and restored, manual group costs stay private',()=>{
 const pref={...defaultPreferences(),people:2};
 assert(preferencesError({...pref,people:21}));
 assert(preferencesError({...pref,people:0}));
 const trip=buildTrip(pref);
 trip.costs={tickets:1234,intercity:2000,other:567};
 assert.equal(dailyBudget('Comfort',7,2,652),'¥6,952–13,252');
 assert.equal(dailyBudget('Premium',7,2),'¥12,600+');
 assert(isTrip(trip));
 assert(!isTrip({...trip,costs:{...trip.costs,tickets:-1}}));
 const shared=readSharedTrip(tripCode(trip),places)!;
 assert.equal(shared.preferences.people,2);
 assert.equal(shared.costs,undefined);
 assert.equal(makePlan(tripSpec(trip)).preferences.people,2);
 assert.ok(!JSON.stringify(tripSpec(trip)).includes('1234'));
 const original=buildTrip(defaultPreferences());
 assert.deepEqual(readSharedTrip(tripCode(original),places)?.preferences,original.preferences);
});

test('print and calendar exports are readable, folded, private and safe for unusual display names',()=>{
 const trip=buildTrip({...defaultPreferences(),start:'2030-12-30'});
 trip.stays={beijing:'private-hotel'};
 trip.days[0]!.custom=[{id:'note',title:'secret-note'}];
 const id=trip.days.flatMap(d=>d.stops)[0]!;
 const data=places.map(p=>p.id!==id?p:{...p,name:'<b>visitor</b>\r\nATTACH:bad',address:'<script>example</script>'});
 const html=travelCardFile(trip,data,'en');
 const ics=calendarFile(trip,data,'en',new Date('2026-12-01T10:00Z'));
 for(const value of [html,ics])assert.doesNotMatch(value,/private-hotel|secret-note/);
 assert.match(html,/&lt;b&gt;visitor/);
 assert.doesNotMatch(html,/<script>/);
 assert.doesNotMatch(ics,/\r\nATTACH:/);
 assert.match(ics,/DTSTART;VALUE=DATE:20301230/);
 assert.match(ics,/DTEND;VALUE=DATE:20310106/);
 assert.equal([...ics.matchAll(/BEGIN:VEVENT/g)].length,7);
 const long='游中国 🚄 '.repeat(48);
 for(const line of [ics,foldCalendar(long)].join('\r\n').split('\r\n'))assert(Buffer.byteLength(line)<=75);
 assert.equal(foldCalendar(long).replaceAll('\r\n ',''),long);
 assert.match(html,new RegExp(cities.beijing.chinese));
});
