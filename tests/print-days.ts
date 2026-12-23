import {mkdirSync,writeFileSync} from 'node:fs';
import {cities as catalogCities,cityIds,places,type CityId} from '../src/catalog';
import {signatures} from '../src/signatures';
import {toChinese} from '../src/language';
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
  const dir='dist/review/R4c';
  mkdirSync(dir,{recursive:true});
  const table=['# First visits by city','',
    'The suggested range comes from each city guide. The check uses its upper end, starting Wednesday, April 7, 2027, at Balanced pace and Comfort budget. D1 is arrival day. A dash means the sight is absent from the timeline. Harbin’s ice park is seasonal. Datong’s two excursions need separate full days.','',
    '| City | Suggested | Days tested | Signature sights in order | Days in that order |','|---|---|---:|---|---|'];
  for(const id of cityIds){
    const c=catalogCities[id],days=Number(c.stay.match(/\d+/g)!.at(-1));
    const trip=buildTrip({...defaultPreferences(days,[id]),start:'2027-04-07',pace:'Balanced'});
    const guides=await loadSightGuides(id);
    const views=trip.days.map((_,i)=>dayTimeline({trip,catalog:places},i,'en',guides));
    const names=signatures[id].map(key=>places.find(p=>p.id===key)!.name);
    const visits=signatures[id].map(key=>views.findIndex(v=>v.visited.some(s=>s.id===key))+1);
    table.push('| '+[c.name+' '+c.chinese,c.stay,days,names.map(s=>s+' '+toChinese(s)).join(' → '),visits.map(n=>n?'D'+n:'—').join(' · ')].join(' | ')+' |');
  }
  writeFileSync('docs/signature-coverage.md',table.join('\n')+'\n');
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
