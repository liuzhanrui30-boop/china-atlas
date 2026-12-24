import {z} from 'zod';
import {checkRegionalSights} from './knowledge.mjs';
import {regionalReview,extendRegion} from '../src/regionAgent.ts';
import {regionalIds,regionalGuide,regionalDays,recommendedPlan,defaultRegionPlan,validRegionPreferences,visitIssues} from '../src/regionPlan.ts';
import {budgets,chinaDate} from '../src/planner.ts';

const id=z.enum(regionalIds);
const key=z.string().regex(/^[a-z]{2}[0-3]$/);
export const readRegion=z.strictObject({id});
export const buildRegion=z.strictObject({
  id,
  order:z.array(key).min(1).max(4).optional().describe('Ordered stop keys from read_region, all in this region. Omit to preserve current stops or use the suggested route.'),
  start:z.iso.date().optional(),
  people:z.number().int().min(1).max(20).optional(),
  budget:z.enum(budgets).optional(),
  relaxed:z.boolean().optional().describe('Limit visits to one per day.'),
  edges:z.enum(['smart','both','none']).optional().describe('Arrival/departure buffers. Use smart unless instructed. Never assume early arrival or late departure.'),
  freeAfter:z.array(key).max(29).optional().describe('One free day per stop key, in visit order. Repeat a key for multiple free days at that base. Keep the total within 30 days.'),
  addDayAfter:z.number().int().min(1).max(29).optional().describe('Add one free day after this existing visit day, counted from 1.'),
  days:z.number().int().min(1).max(30).optional().describe('Required total duration if the traveler specified it. The tool rejects mismatches.'),
});
export const regionDirectory=regionalIds.map(id=>id+'='+regionalGuide(id).region.name).join(', ');

export function viewRegion(args,current,lang){
  const {id}=readRegion.parse(args);
  const {stops,data}=regionalGuide(id);
  const plan=current?.id===id?current:recommendedPlan(id);
  return {type:current?.id===id?'current regional draft':'suggested regional route',
    options:stops.map(s=>({key:s.key,name:lang==='zh'?s.chinese:s.name,base:data.bases[s.base].en,
      guidance:lang==='zh'?s.zh:s.en})),...regionalReview(plan,lang)};
}
export function scheduleRegion(input,current,language='en'){
  const args=buildRegion.parse(input);
  const {id,start,order,freeAfter,addDayAfter,days, ...patch}=args;
  if(current&&current.id!==id)throw Error('Start a new chat to switch regions. Keep this draft intact.');
  const index=s=>{if(!s.startsWith(id))throw Error('Use only stops returned by read_region for this region.');return Number(s[2]);};
  const indices=order?.map(index);
  const base=current??(start?defaultRegionPlan(id,start,indices):recommendedPlan(id,indices));
  const picks=indices??base.order;
  const extra=freeAfter?.map(index)??base.extra.filter(n=>picks.includes(n));
  let plan={...base,...patch,start:start??base.start,order:picks,extra};
  if(!validRegionPreferences(plan)||plan.start<chinaDate())throw Error('Check date, duplicate stops and free day keys.');
  if(addDayAfter!==undefined){
    if(order||freeAfter||patch.edges||patch.relaxed!==undefined)throw Error('Add a free day separately from changes to stops, pace or buffers.');
    const longer=extendRegion(plan,addDayAfter);
    if(!longer)throw Error('This day is a transfer, arrival, departure, or outside the 30-day limit. Choose another visit day.');
    plan=longer;
  }
  const computed=regionalDays(plan);
  if(days!==undefined&&days!==computed.length)throw Error('This sequence takes '+computed.length+' days. Keep the requested duration and required stops. Check order, optional stops and freeAfter. Otherwise ask which constraint can change.');
  if(visitIssues(plan,computed).some(x=>x.season))throw Error('Seasonal conflict. Check dates or ask before dropping the ice park.');
  checkRegionalSights(plan,language);
  return plan;
}
