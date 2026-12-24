// Standalone because this exercises every direction of every intercity leg.
// node node_modules/tsx/dist/cli.mjs tests/helper-route-pairs.mjs
import assert from 'node:assert/strict';
import {cityIds} from '../src/catalog.ts';
import {addedCityIds} from '../src/catalogTypes.ts';
import {afterDaylight,schedule} from '../server/full-days.mjs';
import {savedTool} from '../server/trip-tools.mjs';
import {saved} from './helper-replan-cases.mjs';

const start='2027-09-01';
const main=cityIds.filter(id=>!addedCityIds.includes(id));
const requests={lessWalking:{lessWalking:true},child:{children:1},relaxed:{pace:'Relaxed'},
  history:{interests:['History']},rain:{rain:true}};
const pairs=ids=>ids.flatMap(a=>ids.filter(b=>a!==b).map(b=>[a,b]));
const four=['beijing','xian','chengdu','shanghai'];
const plans=[...pairs(main).map(ids=>[ids,7]),...[12,14,16].map(n=>[four,n])];
assert.equal(main.length,18);
assert.equal(plans.length,309);
const conflicts=[],late=[],refusals=[],issues=[];
const details=process.argv.includes('--details');
const counts={};
for(const ids of pairs(cityIds)){
  const trip=saved(ids,7,start);
  const views=await schedule(trip,'en');
  for(const [i,v] of views.entries()){
    const label=ids.join(' → ')+' day '+(i+1);
    for(const c of v.conflicts)conflicts.push([label,c.id,c.message]);
    for(const row of v.items.filter(afterDaylight))late.push([label,row.stop.id,row.start,row.end,!!row.stop.suggested]);
  }
}
console.log('New ordered pairs',pairs(cityIds).length,'conflicts',conflicts.length,'late visits',late.length);
console.log('Conflicts',JSON.stringify(conflicts));
console.log('Late by sight',JSON.stringify(Object.fromEntries([...new Set(late.map(r=>r[1]))].map(id=>[id,late.filter(r=>r[1]===id).length]))));
if(details)console.log('Late examples',JSON.stringify([...new Map(late.map(r=>[r[1],r])).values()]));
for(const [key,args] of Object.entries(requests)){
  const prior=refusals.length;
  for(const [ids,n] of plans){
    const label=ids.join(' → ')+' '+n;
    try{
      const {trip}=await savedTool(saved(ids,n,start),'replan_trip',args);
      if(!trip){refusals.push([key,label,'no proposal']);continue}
      for(const [i,v] of (await schedule(trip,'en')).entries()){
        for(const c of v.conflicts)issues.push([key,label,i+1,c.id,c.message]);
        for(const r of v.items.filter(afterDaylight))issues.push([key,label,i+1,r.stop.id,r.end]);
      }
    }catch(e){refusals.push([key,label,e.message])}
  }
  counts[key]=refusals.length-prior;
  console.log(key,plans.length,'requests,',counts[key],'refusals');
}
console.log(plans.length*Object.keys(requests).length,'requests,',refusals.length,'refusals,',issues.length,'schedule issues');
if(details||refusals.length)console.log('Refusals',JSON.stringify(refusals.slice(0,30)));
if(issues.length)console.log('Schedule issues',JSON.stringify(issues.slice(0,20)));
if(conflicts.length||late.length||refusals.length||issues.length)process.exitCode=1;
