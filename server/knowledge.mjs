import {z} from 'zod';
import {cities,cityIds,places} from '../src/catalog.ts';
import {guides} from '../src/essentials.ts';
import {entryNotes,entryRoutes,entryVerified,isCountry} from '../src/entryCheck.ts';
import {entryRules} from '../src/entryRules.ts';
import {findKnowHow} from '../src/knowHowIndex.ts';
import {knowHow,knowVerified} from '../src/knowHow.ts';
import {toChinese} from '../src/language.ts';
import {noticesFor,regionalNoticeId} from '../src/notices.ts';
import {needsOwnDay} from '../src/outingPlan.ts';
import {chinaDate,nextDate,openOn} from '../src/planner.ts';
import {possibleClosure} from '../src/regionAccess.ts';
import {regionalDays,regionalGuide} from '../src/regionPlan.ts';

// The local server runs native dynamic imports under Node. The worker
// bundler resolves this same bounded set of files at build time.
export async function loadGuides(city){
  if(!cityIds.includes(city))return {};
  const {default:rows}=await import('../src/sightGuides/'+city+'.json',{with:{type:'json'}});
  return Object.fromEntries(rows.map(row=>[row.id,row]));
}

export const byId=new Map(places.map(p=>[p.id,p]));
export const lookup=z.strictObject({
  topic:z.enum([...new Set([...Object.keys(guides),...cityIds,...Object.keys(knowHow),'visa'])]),
  sight:z.string().max(70).optional(),date:z.iso.date().optional()
});
export const entry=z.strictObject({country:z.string().regex(/^[A-Z]{2}$/),start:z.iso.date(),
  days:z.int().min(1).max(365),onward:z.boolean().describe('Confirmed onward travel to a different country or region.'),
  cities:z.array(z.enum(cityIds)).max(6),entries:z.int().min(1).max(6).optional()});

export function checkEntry(args,lang){
  const input=entry.parse(args),i=+(lang==='zh');
  if(!isCountry(input.country))throw Error('Check the two-letter country code.');
  return {checked:entryVerified,confirmWithAuthority:true,notes:entryNotes(input).map(p=>p[i]),
    routes:entryRoutes(input).map(r=>({title:r.title[i],ok:r.ok,detail:r.detail[i],problems:r.problems.map(p=>p[i]),url:r.url}))};
}
export function notices(id,date,lang){
  const i=+(lang==='zh');
  return noticesFor(id,date).map(n=>({text:n.text[i],detail:n.detail[i],closed:n.closed,from:n.from,until:n.until,
    checked:n.checked,url:n.source}));
}
export async function guide(args,lang){
  const {topic,sight,date=chinaDate()}=lookup.parse(args),i=+(lang==='zh');
  if(topic==='visa')return {checked:entryVerified,confirmWithAuthority:true,rules:entryRules};
  if(Object.hasOwn(guides,topic))return {steps:guides[topic].steps.map(row=>row[i]),url:guides[topic].url};
  if(Object.hasOwn(knowHow,topic)){
    const article=knowHow[topic];
    return {checked:knowVerified,answer:article.answer[i],steps:article.steps.map(p=>p[i]),
      phrases:article.say,links:article.links?.map(p=>[p[i],p[2]])};
  }
  if(sight&&byId.get(sight)?.city!==topic)throw Error('Use a sight ID in this city.');
  const city=cities[topic],detail=sight?(await loadGuides(topic))[sight]:undefined;
  return {city:city.name,chinese:city.chinese,transit:city.transport,airport:city.airport,food:city.food,
    areas:city.hotels.map(h=>h.area),date,
    sights:places.filter(p=>p.city===topic&&(!sight||sight===p.id)).map(p=>({
      id:p.id,name:p.name,area:p.zone,minutes:p.minutes,closureSundayZero:p.closure,availableInPlan:openOn(p,date),
      hours:p.hours,reservation:p.reservation,verified:p.verified,url:p.url,notices:notices(p.id,date,lang),
      ...(p.outing?{standalone:needsOwnDay(p),separateStay:!!p.outing.stay,travelDays:p.outing.stay?2:0,
        transport:p.note,admission:p.ticketCny,sources:p.outing.links?.map(link=>link.url)}:{}),
      ...(sight?{booking:p.bookingTip,tip:p.insiderTip,bestTime:p.bestTime}:{}),
      ...(detail?{why:detail.why[i],entry:detail.entry[i],children:detail.children[i],access:detail.access[i],
        avoid:detail.avoid[i],steps:detail.steps.map(s=>[s.name[i],s.minutes])}:{})
    }))};
}

// Supply matching app advice before the first model turn, even if it never
// asks for a tool. The dates here are local calendar dates, not live checks.
export async function contextFor(question,lang,start){
  const q=question.toLowerCase();
  const date=z.iso.date().safeParse(q.match(/\b20\d\d-\d\d-\d\d\b/)?.[0]).data??start??chinaDate();
  const facts=await Promise.all(findKnowHow(question,2).map(({id})=>guide({topic:id},lang)));
  if(/\b(?:visa|immigration|transit|entry rules)\b|签证|免签|入境|过境/i.test(q))facts.push(await guide({topic:'visa'},lang));
  const matches=s=>s.length>1&&q.includes(s.toLowerCase());
  const sight=places.find(p=>matches(p.name)||matches(toChinese(p.name)));
  if(sight)facts.push(await guide({topic:sight.city,sight:sight.id,date},lang));
  else for(const id of cityIds.filter(id=>matches(cities[id].name)||matches(cities[id].chinese)).slice(0,3)){
    const city=cities[id];
    facts.push({city:city.name,transit:city.transport,airport:city.airport,date,
      notices:places.filter(p=>p.city===id).flatMap(p=>notices(p.id,date,lang))});
  }
  return facts;
}

export class TripConflict extends Error {}
export function checkSight(id,date,lang,regionStop){
  const key=regionStop?regionalNoticeId(regionStop):id,p=byId.get(key);
  const notice=notices(key,date,lang).find(n=>n.closed);
  if(!notice&&(!p||openOn(p,date))&&(!regionStop||!possibleClosure(id,date)))return;
  const zh=lang==='zh',name=regionStop?.[zh?'chinese':'name']??(zh?toChinese(p.name):p.name);
  const reason=notice?.detail??(zh?'这一天通常不开放，请向景区核实。':'Usually closed or out of season on this date. Check with the venue.');
  const alternative=places.find(s=>s.city===p?.city&&s.id!==key&&openOn(s,date));
  const suggestion=notice&&key==='ly-museum'?notice.text:(alternative?(zh?'可以改去'+toChinese(alternative.name)+'。':'Try '+alternative.name+'.'):
    (zh?'可以改选其他日期吗？':'Would a different date work?'));
  const closure=notice&&key!=='ly-museum'?notice.text+' ':'';
  throw new TripConflict(name+' · '+date+' '+closure+reason+' '+suggestion);
}

export function checkRegionalSights(plan,lang){
  const {stops}=regionalGuide(plan.id);
  for(const d of regionalDays(plan))for(const i of d.picks)checkSight(stops[i].key,d.date,lang,stops[i]);
}
export function checkDraftSights(spec,lang){
  for(const d of spec.details)for(const id of d.stops??[])checkSight(id,nextDate(spec.start,d.day-1),lang);
  for(const id of spec.mustSee){
    const p=byId.get(id);
    if(p&&!Array.from({length:spec.days},(_,i)=>nextDate(spec.start,i)).some(date=>openOn(p,date)))checkSight(id,spec.start,lang);
  }
}
