import {mkdirSync,writeFileSync} from 'node:fs';
import {places,type CityId} from '../src/catalog';
import {clock} from '../src/dayDetails';
import {totals} from '../src/dayPrint';
import {dayTimeline} from '../src/dayTimeline';
import {buildTrip,defaultPreferences,formatDayTitle,type Preferences} from '../src/planner';
import {loadSightGuides} from '../src/sightGuides';

const cases:[CityId[],number,Partial<Preferences>?][]=[
  [['beijing','xian','shanghai'],10], [['beijing'],7], [['xian'],4,{pace:'Full'}],
  [['shanghai'],5], [['chengdu','chongqing'],7], [['guilin'],4,{people:3,childAges:[5]}],
];
async function main(){
  const dir='dist/review/R4b';
  mkdirSync(dir,{recursive:true});
  for(const [cities,days,opts] of cases){
    const trip=buildTrip({...defaultPreferences(days,cities),start:'2027-04-07',pace:'Balanced',...opts});
    const guides=Object.assign({},...await Promise.all(cities.map(loadSightGuides)));
    for(const lang of ['en','zh'] as const){
      const lines:string[]=[];
      for(const [i,d] of trip.days.entries()){
        const v=dayTimeline({trip,catalog:places},i,lang,guides);
        lines.push(formatDayTitle(i,d.date,lang)+' · '+v.summary,totals(v,lang));
        for(const c of v.conflicts)lines.push('! '+c.message);
        for(const line of v.notes)lines.push('  '+line.label+' · '+line.value);
        for(const row of v.items){
          lines.push(clock(row.start)+'–'+clock(row.end)+'  '+row.title+' · '+row.context);
          for(const l of row.details)lines.push('    '+l.label+' · '+l.value.replaceAll('\n','\n    '));
          if(row.waiter)lines.push('    '+row.waiter.replaceAll('\n',' '));
        }
        lines.push('');
      }
      const path=dir+'/'+cities.join('-')+'-'+days+'-'+lang+'.txt';
      writeFileSync(path,lines.join('\n')+'\n');
      console.log(path);
    }
  }
}
void main();
