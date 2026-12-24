import {mkdirSync,writeFileSync} from 'node:fs';
import {cities,places} from '../src/catalog';
import {dayTimeline} from '../src/dayTimeline';
import {templates,type Trip} from '../src/planner';
import type {Guides} from '../src/sightGuides';

export function writeDinnerReview(trips:Trip[],records:Guides){
  const lines=['Trip\tDay\tCity\tChoice\tDish\tOrigin\tReason if common'];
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
        if(item.kind!=='dinner')continue;
        dinners++;localDinners+=local;
        const prefix=[title,j+1,cities[d.city].name];
        if(!primary)lines.push([...prefix,1,'Ask the waiter','—','Food needs'].join('\t'));
        for(const [k,dish] of (item.dishes??[]).entries()){
          const reason=!dish.common?'':trip.preferences.foodNeeds?.length?'Food needs':
            k===0?'No eligible local main':'Second choice · keep local mains for later meals or avoid a repeat';
          lines.push([...prefix,k+1,dish.name+' · '+dish.chinese,dish.common?'common':'local',reason].join('\t'));
        }
      }
    }
  }
  const dir='dist/review/R4d';
  mkdirSync(dir,{recursive:true});
  const stats={localDinners,dinners,localLunches,lunches,localPacked,packed};
  writeFileSync(dir+'/dinners.txt',lines.join('\n')+'\n');
  console.log('Local first choices',stats);
  return stats;
}
