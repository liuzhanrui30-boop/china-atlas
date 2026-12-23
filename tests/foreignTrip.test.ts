import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cities,cityIds,places,type CityId} from '../src/catalog';
import {addedCityIds} from '../src/catalogTypes';
import {bestRoute,countries,countryInText,entryNotes,entryRoutes,findCountries,hainan,mainlandStays,mutual,transit,transitArea,unilateral} from '../src/entryCheck';
import {hostedKnows} from '../src/hosted';
import {holidayDates,holidayOn,holidaysIn,holidayWarnings} from '../src/holidays';
import {findKnowHow,knowIndex} from '../src/knowHowIndex';
import {knowHow} from '../src/knowHow';
import {localAgent} from '../src/localAgent';
import {looseTiming,tripTiming} from '../src/dateRequest';
import {buildTrip,defaultPreferences,preferencesError,tripTasks} from '../src/planner';
import {train} from '../src/rail';
import {travelParty} from '../src/requestRules';
import {daysAsNights} from '../src/stayRequest';
import {themes} from '../src/tripIntent';
import {citiesNamed,parseTripPrompt} from '../src/tripPrompt';
import {staysFor} from '../src/overnights';

const ask=(q:string,lang:'en'|'zh'='en')=>localAgent(q,undefined,places,lang);
const han=/\p{Script=Han}/u;

test('entry advice follows nationality, length, onward travel and the cities on the route',()=>{
  assert.deepEqual([unilateral.size,transit.size,hainan.size],[49,57,81]);
  assert.equal(countries.some(c=>['CN','HK','MO','TW'].includes(c.code)),false);
  const kind=(country:string,days:number,onward=false,cities:string[]=['beijing'],start='2027-03-01')=>
    bestRoute({country:country as 'DE',days,onward,cities,start}).kind;
  assert.equal(kind('DE',14),'exempt');
  assert.equal(kind('DE',31),'visa');
  assert.equal(kind('DE',14,false,['beijing'],'2029-02-01'),'visa');
  assert.equal(kind('SG',20),'mutual');
  assert.equal(kind('US',9),'visa');
  assert.equal(kind('US',9,true),'transit');
  assert.equal(kind('US',11,true),'visa');
  assert.equal(kind('US',8,true,['lhasa']),'visa');
  assert.equal(kind('PH',10,false,['sanya']),'hainan');
  assert.equal(kind('PH',10,false,['sanya','beijing']),'visa');
  assert.equal(kind('IN',10,true),'visa');
  // Without a route, never assume the whole trip stays on Hainan.
  assert.equal(kind('US',10,false,[]),'visa');assert.equal(kind('PH',10,false,[]),'visa');
  for(const c of countries)for(const days of [3,10,40]){
    const routes=entryRoutes({country:c.code,days,onward:false,cities:['shanghai']});
    assert.ok(routes[0]?.ok,c.code);
    for(const route of routes)assert.ok(route.title[0]&&han.test(route.title[1])&&han.test(route.detail[1])&&route.url.startsWith('https://'),c.code);
  }
  for(const code of [...unilateral,...mutual,...transit,...hainan])assert.ok(countries.some(c=>c.code===code),code);
});

test('a side trip to Hong Kong or Macao starts a new mainland stay',()=>{
  const trip=buildTrip({...defaultPreferences(9,['shenzhen','hongkong','guangzhou']),start:'2027-03-01'});
  assert.equal(mainlandStays(trip.days).length,2);
  assert.match(entryNotes({cities:['hongkong'],entries:2}).flat().join(' '),/2 times/);
  assert.deepEqual(['beijing','lhasa','macao'].map(transitArea),['yes','no','separate']);
  assert.match(entryNotes({cities:['lhasa']}).flat().join(' '),/Tibet Travel Permit/);
});

test('countries are found by name, short name, adjective and Chinese name, without false hits',()=>{
  for(const [q,code] of [['I’m German','DE'],['with an Indian passport','IN'],['US citizen','US'],['UK passport','GB'],['I am from South Korea','KR'],
    ['Brazilians','BR'],['法国人需要签证吗','FR'],['Papua New Guinea','PG'],['Dutch passport','NL']] as const)assert.equal(countryInText(q)?.code,code,q);
  for(const q of ['Do I need a visa?','give us a plan','7 days in Beijing','polished stone'])assert.equal(countryInText(q),undefined,q);
  assert.equal(findCountries('usa')[0]?.code,'US');assert.equal(findCountries('德')[0]?.code,'DE');
});

test('2027 holidays match the published notice, and later years are marked as expected',()=>{
  const year=holidaysIn(2027);
  assert.deepEqual(year.map(h=>h.from),['2027-01-01','2027-02-05','2027-04-03','2027-05-01','2027-06-09','2027-09-15','2027-10-01']);
  assert.equal(holidayOn('2027-10-03')?.id,'national-2027');assert.equal(holidayOn('2027-10-20'),undefined);
  const [warning]=holidayWarnings('2027-02-14','2027-02-20',false);
  assert.match(warning!.detail,/right next to it/);
  assert.match(holidayDates(holidaysIn(2029).find(h=>h.id.startsWith('national'))!,false),/expected/);
  const task=tripTasks(buildTrip({...defaultPreferences(7),start:'2027-09-30'}),places).find(t=>t.id.startsWith('holiday-'));
  assert.match(task!.detail,/National Day/);
});

test('every practical guide is bilingual and is the first answer to a natural question',()=>{
  assert.equal(Object.keys(knowHow).length,knowIndex.length);
  for(const [id,article] of Object.entries(knowHow)){
    for(const [en,zh] of [article.answer,...article.steps])assert.ok(en.length>10&&han.test(zh),id);
    assert.ok(article.steps.length>=3,id);
    for(const [,zh,pinyin] of article.say??[])assert.ok(han.test(zh)&&pinyin,id);
    for(const [,,url] of article.links??[])assert.match(url,/^https?:\/\//,id);
  }
  for(const [q,id] of [['does whatsapp work in china','internet'],['How can I pay?','pay-setup'],['can i drink tap water','water'],['do I tip in restaurants?','tipping'],
    ['how do I get a tax refund','refund'],['hotel refused foreigners','hotel'],['Is Shanghai safe at night?','safety'],['can I bring my ADHD medicine','medicine'],
    ['is my power bank allowed','flights'],['how do I buy a train ticket','trains'],['where can I leave my luggage','luggage'],['I overstayed, what now','extend'],
    ['altitude sickness in tibet','altitude'],['how do i use the metro','metro'],['用什么插头','pack'],['找不到厕所怎么办','toilets'],['怎么打车','ride'],['发烧了怎么看病','pharmacy']] as const)
    assert.equal(findKnowHow(q)[0]?.id,id,q);
  for(const q of ['Is Shanghai safe at night?','can i drink tap water','I’m German. Do I need a visa?','what is the weather in Beijing in July','where should I go?','what food should I try in Xi’an'])
    assert.equal(ask(q).draft,undefined,q);
});

test('added cities work with any day count, never lose a full-day sight and keep Dali apart from Lijiang',()=>{
  for(const id of addedCityIds){
    for(const days of [1,3,6]){
      const trip=buildTrip({...defaultPreferences(days,[id]),start:'2027-06-07'});
      assert.ok(trip.days.flatMap(d=>d.stops).length,id+days);
    }
    for(const place of places.filter(p=>p.city===id&&p.minutes>=330)){
      const trip=buildTrip({...defaultPreferences(9,[id]),start:'2027-06-07',pace:'Relaxed'},places,place.id);
      assert.ok(trip.days.some(d=>d.stops.length===1&&d.stops[0]===place.id),place.id);
    }
    assert.match(cities[id].name,/^[A-Z]/);
  }
  const both=buildTrip(defaultPreferences(9,['dali','lijiang'])).days.flatMap(d=>d.stops);
  assert.ok(!both.includes('erhai')&&!both.includes('dali-old-town'));
  assert.ok(buildTrip(defaultPreferences(8,['lijiang'])).days.flatMap(d=>d.stops).every(s=>!s.startsWith('dl-')));
  assert.equal(train('hongkong','macao').ferry,true);
  assert.match(train('taipei','shanghai').estimate,/by air/);
  const tasks=(route:CityId[])=>tripTasks(buildTrip(defaultPreferences(8,route)),places);
  assert.ok(tasks(['xining','lhasa']).some(t=>t.id==='permit-tibet'));
  assert.ok(tasks(['hongkong','macao']).every(t=>t.id!=='entry'));
  assert.ok(tasks(['shanghai','taipei']).some(t=>t.label.startsWith('Book the flight')));
  for(const a of cityIds)for(const b of cityIds)if(a!==b)assert.ok(train(a,b).leaving&&train(a,b).estimate);
});

test('the offline planner understands how travelers describe a route',()=>{
  for(const [q,expected,days] of [
    ['Beijing and Shanxi, 9 days',['beijing','datong','pingyao'],9],['fly into Kunming, out of Lijiang, 8 days',['kunming','lijiang'],8],
    ['昆明进丽江出 8天',['kunming','lijiang'],8],['start in Shanghai, end in Beijing, 9 days with Xian',['shanghai','xian','beijing'],9],
    ['从北京出发，西安，最后从上海离开 9天',['beijing','xian','shanghai'],9],['Beijing 3 days and Xi’an 4 days',['beijing','xian'],7],
    ['北京三天西安两天成都三天',['beijing','xian','chengdu'],8],['10 days: 4 days in Beijing, 3 days in Xi’an and 3 days in Shanghai',['beijing','xian','shanghai'],10],
    ['14 days Beijing Xian Yunnan',['beijing','xian','kunming','dali','lijiang'],14],['7 days, I love beaches',['sanya'],7],['Hong Kong and Macao 5 days',['hongkong','macao'],5],
  ] as const){
    const {preferences,issue}=parseTripPrompt(q);
    assert.equal(issue,undefined,q);
    assert.deepEqual(staysFor(buildTrip(preferences).days).map(s=>s.city),[...expected],q);
    assert.equal(preferences.days,days,q);assert.equal(preferencesError(preferences),undefined,q);
  }
  assert.equal(parseTripPrompt('带父母去桂林5天，不要太累').preferences.pace,'Relaxed');
  assert.equal(parseTripPrompt('Beijing 4 days, not too rushed').preferences.pace,'Relaxed');
  assert.ok(parseTripPrompt('北京不去博物馆').issue);
  assert.equal(daysAsNights('4 days in Beijing'),undefined);
});

test('small groups are counted from everyday words, and couples of days are not people',()=>{
  for(const [q,n] of [['3 of us, 10 days in Beijing',3],['the two of us in Chengdu',2],['me and my wife',2],['honeymoon in Sanya',2],['我和女朋友去三亚',2],['一家三口去成都',3],['带父母去北京',3],['solo trip to Xi’an',1]] as const)
    assert.equal(travelParty(q).party?.people,n,q);
  assert.equal(travelParty('a couple of days in Beijing').party,undefined);
  assert.equal(travelParty('Beijing with 2 adults and 1 child').party?.children,1);
});

test('a month or festival is enough to start a plan, and the chosen day is disclosed',()=>{
  const today='2026-12-23';
  assert.equal(looseTiming('2 weeks in October 2027',today).start,'2027-10-10');
  assert.equal(looseTiming('Beijing in late May, 5 days',today).start,'2027-05-21');
  assert.equal(looseTiming('明年5月中旬去云南8天',today).start,'2027-05-15');
  assert.equal(looseTiming('国庆去西安5天',today).start,'2027-10-01');
  assert.equal(looseTiming('avoid national day, Xi’an 5 days',today).start,undefined);
  assert.equal(looseTiming('I may start in Shanghai',today).start,undefined);
  assert.equal(looseTiming('05/06/2032',today).issue,'unclear');
  assert.equal(tripTiming('in June',today).issue,'unclear');
  assert.match(ask('Beijing in May for 5 days').content,/picked an arrival day/);
});

test('open questions get suggestions instead of an unwanted plan, in both languages',()=>{
  for(const theme of themes){
    assert.ok(theme.picks.length>=2&&theme.title[0]&&han.test(theme.title[1]),theme.id);
    for(const pick of theme.picks)assert.ok(cities[pick.city]&&han.test(pick.why[1]),theme.id);
  }
  assert.match(ask('I love snow mountains, where should I go?').content,/Lijiang/);
  assert.match(ask('带父母，不要太累，去哪里好','zh').content,/杭州/);
  const answer=ask('I’m German. Do I need a visa?');
  assert.match(answer.content,/Visa-free for up to 30 days/);
  assert.match(ask('US passport, visa for 9 days?').content,/240-hour/);
});

test('Trips with newer cities stay on the device until the hosted service knows them', () => {
  assert.equal(hostedKnows(['beijing', 'xian', 'shanghai']), true);
  assert.equal(hostedKnows(['beijing', 'lhasa']), false);
  assert.deepEqual(citiesNamed('How many days do I need in Lhasa and Beijing?').sort(), ['beijing', 'lhasa']);
  assert.equal(hostedKnows(citiesNamed('去拉萨要办什么手续？')), false);
  assert.equal(hostedKnows(citiesNamed('How do I pay in China?')), true);
});
