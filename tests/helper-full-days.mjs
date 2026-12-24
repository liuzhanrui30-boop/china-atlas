// Run with tsx outside the unit-test glob. Use --details to list short days.
import assert from 'node:assert/strict';
import {savedTool} from '../server/trip-tools.mjs';
import {daysOf,timelines} from '../server/trip-view.mjs';
import {byId} from '../server/knowledge.mjs';
import {hasInterest} from '../server/second-interests.mjs';
import {signatures} from '../src/signatures.ts';
import {saved} from './helper-replan-cases.mjs';
import {checkDay} from './helper-round-two.mjs';
import {rainSight} from '../server/rain-sights.mjs';

const cities='beijing shanghai xian chengdu hangzhou guilin suzhou guangzhou chongqing nanjing hongkong kunming qingdao xiamen'.split(' ');
const routes=[['beijing','xian','shanghai'],['shanghai','suzhou','hangzhou'],['chengdu','chongqing'],['guangzhou','guilin']];
const cases=[
  ...cities.flatMap(city=>[[3,'2027-05-12'],[4,'2027-07-04'],[6,'2027-10-22']].map(([n,start])=>saved(city,n,start))),
  ...routes.map(route=>saved(route,9,'2027-09-13'))
];
const requests=['History','Food','Nature','Modern city','Food + History','Rain'];
const failures=[];
const schedule=async trip=>(await timelines(trip,trip.days.length-1))('en');
// Count the actual occupied intervals. A visit split by lunch has two rows.
const minutes=v=>v.items.reduce((n,r)=>n+(r.stop&&['visit','evening'].includes(r.kind)?r.end-r.start:0),0);
const suggestions=v=>v.items.flatMap(r=>r.stop?.suggested||r.kind==='evening'&&r.to?[r.stop?.id??r.to]:[]);
const originals=await Promise.all(cases.map(schedule));
const table=[];
for(const request of requests){
  const rain=request==='Rain',args=rain?{rain:true}:{interests:request.split(' + ')};
  let before=0,after=0,days=0,thin=0,lower=0;
  const details=[];
  for(const [j,trip] of cases.entries()){
    const label=[...new Set(trip.days.map(d=>d.city))].join('+')+' '+trip.plan.start;
    try{
      const {trip:next}=await savedTool(trip,'replan_trip',args);
      assert.ok(next,'no proposal');
      const savedDays=daysOf(trip),views=await schedule(next),ids=new Set(next.days.flatMap(d=>d.stops));
      const visits=views.flatMap(v=>v.items.filter(r=>r.stop&&!r.continuation).map(r=>r.stop.id));
      if(new Set(visits).size!==visits.length)failures.push([request,label,'duplicate visit',visits]);
      if(!rain)for(const d of trip.days)for(const id of d.stops){
        if((signatures[d.city][0]===id||args.interests.some(k=>hasInterest(byId.get(id),k)))&&!ids.has(id))
          failures.push([request,label,'lost',id]);
      }
      for(const [i,v] of originals[j].entries()){
        const view=views[i];
        const d=savedDays[i],keys=next.days[i].stops;
        try{
          checkDay(view,label+' '+(i+1));
          for(const [key,choice] of Object.entries(next.times[d.date]??{}))if(key.startsWith('extra:')){
            const visit=view.items.find(r=>r.outing===key);
            assert.ok(visit,'missing '+key);
            if(choice.at!==undefined)assert.equal(visit.start,choice.at,'replayed time for '+key);
          }
          if(!rain){
            const same=d.stops.join()===keys.join()&&!next.times[d.date];
            if(same)assert.deepEqual(suggestions(view),suggestions(v),'unchanged suggestions');
            const lost=d.stops.filter(id=>!ids.has(id));
            const added=keys.filter(id=>!trip.days.some(x=>x.stops.includes(id))&&args.interests.some(k=>hasInterest(byId.get(id),k)));
            assert.ok(lost.length<=added.length,'lost a saved sight without a matching replacement');
          }else{
            for(const id of d.stops)if(rainSight.get(id)==='covered'||
              signatures[d.city].slice(0,2).includes(id)&&rainSight.get(id)!=='avoid')assert.ok(keys.includes(id),'lost '+id);
            const stops=view.items.filter(r=>r.kind==='visit'&&!r.continuation);
            for(const [k,r] of stops.entries())if(r.outing?.startsWith('extra:rain:')&&r.stop.night)
              assert.equal(k,1,'shopping centre must be second');
          }
        }catch(e){failures.push([request,label,i+1,e.message])}
        if(savedDays[i].kind!=='explore')continue;
        const a=minutes(v),b=minutes(view);
        days++;before+=a;after+=b;
        if(a>=180&&b<150)thin++;
        if(a>=150&&b<150)lower++;
        if(a>0&&!b||b<150&&a>=(rain?150:180))failures.push([request,label,i+1,a,b]);
        if(b<(rain?150:Math.max(180,.8*a)))details.push([label,i+1,a,b,view.items.filter(r=>r.stop).map(r=>r.stop.id).join('+')]);
      }
    }catch(e){failures.push([request,label,e.message])}
  }
  if(process.argv.includes('--details'))console.log(request,JSON.stringify(details));
  table.push({request,days,before:(before/days).toFixed(1),after:(after/days).toFixed(1),
    retained:(100*after/before).toFixed(1)+'%',thin,lower,belowTarget:details.length});
  if(days!==120||after<before*(rain ? .75 : .85))failures.push([request,days,before,after]);
}
console.table(table);
console.log(cases.length+' trips × '+requests.length+' requests. Thin counts 180+ to under 150. Lower counts 150+ to under 150.');
if(failures.length){
  console.error(failures.length+' failures',JSON.stringify(failures.slice(0,12)));
  process.exitCode=1;
}
