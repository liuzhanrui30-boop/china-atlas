import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {makePlan,schedule} from '../src/agent.ts';
import {cities,places} from '../src/catalog.ts';
import {helperTrip} from '../src/helperTrip.ts';
import {regionalGuide} from '../src/regionPlan.ts';
import {byId} from '../server/knowledge.mjs';
import {daysOf,hhmm,timelines} from '../server/trip-view.mjs';

const directory=new URL('../dist/review/R6c/',import.meta.url);
const cell=text=>text.replaceAll('|','\\|').replaceAll('\n',' ');
const labels={explore:'Explore',arrival:'Arrival',arrive:'Arrival',departure:'Departure',
  leave:'Departure',rail:'Transfer',transfer:'Transfer',free:'Free day',visit:'Visit'};

// Decode only the public itinerary and recorded function calls. Never write a
// request envelope, model prompt, authentication header or database record.
export function reviewEntry(q,source,before,{rounds,result}){
  const tools=rounds.at(-1).messages.flatMap(m=>m.tool_calls??[]).map(c=>({
    name:c.function.name,args:JSON.parse(c.function.arguments)
  }));
  const proposed=result.proposal?.trip??(result.draft?{draft:result.draft}:result.regional?{regional:result.regional}:undefined);
  const outcome=proposed?'Proposed':source.startsWith('Recorded booking')||tools.at(-1)?.name==='read_day'?
    'Advice':/[?？](?:\n|$)/.test(result.content)?'Asked back':'Refused';
  return {q,source,tools,before,after:proposed??before,answer:result.content,outcome,changes:result.proposal?.changes};
}

async function itinerary(state,showMeals,showRides,showMinutes){
  if(!state)return {profile:'No trip supplied',days:[]};
  const draft=state.draft&&makePlan(state.draft);
  const trip=draft?helperTrip({kind:'city',item:{trip:draft}}):state.regional?
    helperTrip({kind:'region',item:{plan:state.regional,done:[]}}):state;
  const {plan,needs}=trip,days=daysOf(trip),region=trip.kind==='region'&&regionalGuide(plan.id);
  const views=(await timelines(trip,days.length-1))('en');
  const location=key=>region?region.data.bases[Number(key.split(':')[1])].en:cities[key].name;
  const sight=id=>region?region.stops[Number(id[2])].name:byId.get(id).name;
  const profile=[region?region.region.name:'City trip',plan.people+(plan.people===1?' traveler':' travelers'),
    needs.children&&needs.children+' child'+(needs.children===1?'':'ren'),plan.budget,
    region?trip.dayPace??(plan.relaxed?'Relaxed':'Balanced'):plan.pace,...needs.interests,...needs.foodNeeds,
    needs.lessWalking&&'less walking',needs.rain&&'rain plan',
    trip.mustSee.length&&'Required — '+trip.mustSee.map(sight).join(', '),
    plan.excluded?.length&&'Excluded — '+plan.excluded.map(sight).join(', ')
  ].filter(Boolean).join(' · ');
  return {profile,days:days.map((d,i)=>{
    const view=views[i],from=d.from&&d.from!==d.city?location(d.from)+' → ':'';
    const route=d.stops.map((id,j)=>{
      const row=view.items.find(item=>item.stop?.id===id),explicit=trip.times[d.date]?.['visit:'+id];
      const time=draft?schedule(draft.days[i],places,state.draft.startHour)[j].when:
        row?hhmm(row.start)+' · '+(row.visitMinutes??row.end-row.start)+' min':explicit?.at!==undefined?hhmm(explicit.at):'';
      return sight(id)+(time?' ('+time+')':'');
    });
    for(const row of view.items)if(row.kind==='visit'&&row.outing&&row.stop&&!d.stops.includes(row.stop.id))
      route.push((row.stop.suggested?'Suggested walk — ':'')+row.stop.name+' ('+hhmm(row.start)+' · '+(row.visitMinutes??row.end-row.start)+' min)');
    if(showMinutes){
      const visits=view.items.filter(r=>r.stop&&(r.kind==='visit'||r.kind==='evening'));
      route.length=0;
      route.push(...visits.map(r=>hhmm(r.start)+'–'+hhmm(r.end)+' · '+r.title));
      route.push(visits.reduce((total,r)=>total+r.end-r.start,0)+' min at sights');
    }
    for(const row of view.items)if(row.outing?.startsWith('extra:rain:'))route.push(...[row.stop.access,row.stop.note].filter(Boolean));
    if(showMeals)for(const r of view.items.filter(r=>['breakfast','lunch','dinner'].includes(r.kind)))
      route.push(r.title+' — '+(r.dishes?.map(d=>d.name).join(' / ')||'Check with the restaurant'));
    if(showRides)route.push('Travel — '+view.items.filter(r=>r.mode&&['move','return'].includes(r.kind))
      .map(r=>r.mode+' '+(r.end-r.start)+' min').join(' → '));
    const area=trip.areas[d.date]??view.day.area;
    const weekday=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][new Date(d.date).getUTCDay()];
    return [weekday+' '+d.date+' · '+from+location(d.city)+' · '+labels[d.kind]+(trip.lockedDates.includes(d.date)?' · Locked':''),route.join(' → '),
      ...view.conflicts.map(c=>'Check — '+c.message),
      i<days.length-1&&area&&(trip.areas[d.date]?'Chosen area — ':'Suggested area — ')+area
    ].filter(Boolean).join('<br>');
  })};
}

function describe({name,args}){
  const fields=Object.entries(args).filter(([,v])=>!Array.isArray(v)||v.length).map(([key,value])=>
    key+' '+(Array.isArray(value)?value.join(', '):value));
  return '`'+name+'`'+(fields.length?' ('+fields.join(' · ')+')':'');
}

export async function writeReview(entries){
  assert.equal(entries.length,282);
  const counts=['Proposed','Asked back','Refused','Advice'].map(label=>label+' '+entries.filter(e=>e.outcome===label).length);
  const lines=['# China Atlas R6c, R6f, R6g, R6i, R6j and R6k · '+entries.length+' helper requests','',counts.join(' · '),'',
    'Requests 1–20 come from existing tests. Requests 21–40 edit saved trips. Both backends returned the same results with recorded model replies.','',
    'Requests 41–60 compare interests in five cities. Requests 61–75 cover access, bookings, older problems, extra nights and weekday changes. Requests 76–135 test English and Chinese booking advice. These recorded sentences are filter examples. Check current rules with the venue.','',
    'Requests 136–191 cover day references, reply filtering and full days in both languages. Requests 192–261 compare seven preferences across ten five-day trips.','',
    'Requests 262–271 cover saved landmarks and interests, indoor outings, departure time, a passing weekday reference and a booking request without a proposal.','',
    'Requests 272–277 compare the scheduled visits, evenings and minutes at sights after interest and rain requests. Split visits exclude the meal break.','',
    'Requests 278–282 show the Xi’an to Chengdu transfer with less walking and with a child, a relaxed week in Lijiang and rainy days in Lhasa and Shanghai.','',
    'Tool arguments are shown as recorded. The server checks them against the request, so the proposed dates or stops can differ from the arguments.',
    'The right column shows the proposal, or the original trip when no change was returned. No saved trip was overwritten. Times are local.',''];
  for(const [index,entry] of entries.entries()){
    const {q,source,tools,answer,outcome,changes}=entry;
    const {foodNeeds,budget}=tools.at(-1)?.args??{};
    const full=source.startsWith('R6j')||source.startsWith('R6k');
    const before=await itinerary(entry.before,foodNeeds,budget,full),after=await itinerary(entry.after,foodNeeds,budget,full);
    lines.push('## '+String(index+1).padStart(2,'0')+' · '+q,'',
      '**'+outcome+'** · '+source,'','**Tools called**','',tools.map(describe).join(' → ')||'None','',
      '| Day | Trip before | Trip after |','| --- | --- | --- |',
      '| Plan | '+cell(before.profile)+' | '+cell(after.profile)+' |');
    for(let i=0;i<Math.max(before.days.length,after.days.length);i++){
      lines.push('| '+(i+1)+' | '+cell(before.days[i]??'—')+' | '+cell(after.days[i]??'—')+' |');
    }
    if(entry.raw)lines.push('','**Recorded reply before filtering**','',entry.raw);
    if(changes)lines.push('','**Changes**','',...changes.map(c=>'- '+c));
    lines.push('','**Answer**','',...answer.split('\n').map(line=>'> '+line),'');
  }
  const text=lines.join('\n');
  assert.equal(text.match(/^## \d{2,3} · /gm)?.length,entries.length);
  assert.equal(text.match(/^\*\*Tools called\*\*$/gm)?.length,entries.length);
  assert.equal(text.match(/^\*\*Answer\*\*$/gm)?.length,entries.length);
  assert.equal(text.match(/^\| Day \| Trip before \| Trip after \|$/gm)?.length,entries.length);
  assert.doesNotMatch(text,/\[object Object\]|\b(?:undefined|NaN)\b/);
  assert.doesNotMatch(text,/private-local-id|PRIVATE_FIXTURE|Bearer |"token"|[a-f\d]{64}/i);
  mkdirSync(directory,{recursive:true});
  writeFileSync(new URL('trip-requests.md',directory),text,'utf8');
}
