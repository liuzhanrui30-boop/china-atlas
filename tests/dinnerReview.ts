import {mkdirSync,writeFileSync} from 'node:fs';
import {cities,places} from '../src/catalog';
import {dayTimeline} from '../src/dayTimeline';
import {templates,type Trip} from '../src/planner';
import type {Guides} from '../src/sightGuides';

export const reviewDir='dist/review/R4e';

export function writeMealReview(trips:Trip[],records:Guides){
  const header='Trip\tDay\tCity\tChoice\tDish\tOrigin\tReason if common';
  const lines=[header],mornings=[header+'\tService\tPinyin'];
  let breakfasts=0,localBreakfasts=0,toGo=0;
  let dinners=0,localDinners=0,lunches=0,localLunches=0,packed=0,localPacked=0;
  for(const [i,trip] of trips.entries()){
    const title=(i<templates.length?'Sample '+(i+1):'Generated '+(i+1-templates.length))+
      ' · '+trip.preferences.cities.map(c=>cities[c].name).join(' → ');
    for(const [j,d] of trip.days.entries()){
      const view=dayTimeline({trip,catalog:places},j,'en',records);
      for(const item of view.items){
        const primary=item.dishes?.[0];
        const local=primary&&!primary.common?1:0;
        if(item.kind==='journey'&&item.waiter){packed++;localPacked+=local}
        if(item.kind==='lunch'){lunches++;localLunches+=local}
        const morning=item.kind==='breakfast';
        if(!morning&&item.kind!=='dinner')continue;
        if(morning){breakfasts++;localBreakfasts+=local;if(item.packed)toGo++}
        else{dinners++;localDinners+=local}
        const out=morning?mornings:lines;
        const service=(pinyin='')=>morning?[item.packed?'To go':'Sit-down',pinyin]:[];
        const city=morning&&d.rail?d.rail.from:d.city;
        const prefix=[title,j+1,cities[city].name];
        if(!primary)out.push([...prefix,1,'Ask the waiter','—','Food needs',...service()].join('\t'));
        for(const [k,dish] of (item.dishes??[]).entries()){
          const reason=!dish.common?'':trip.preferences.foodNeeds?.length?'Food needs':
            morning?(k===0?'No eligible local breakfast':'Second choice · avoid a repeat or save a local breakfast for later'):
            k===0?'No eligible local main':'Second choice · keep local mains for later meals or avoid a repeat';
          out.push([...prefix,k+1,dish.name+' · '+dish.chinese,dish.common?'common':'local',reason,
            ...service(dish.pinyin)].join('\t'));
        }
      }
    }
  }
  mkdirSync(reviewDir,{recursive:true});
  const stats={localBreakfasts,breakfasts,toGo,localDinners,dinners,localLunches,lunches,localPacked,packed};
  writeFileSync(reviewDir+'/dinners.txt',lines.join('\n')+'\n');
  writeFileSync(reviewDir+'/breakfasts.txt',mornings.join('\n')+'\n');
  console.log('Local first choices',stats);
  return stats;
}
