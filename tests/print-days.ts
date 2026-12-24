import {mkdirSync,writeFileSync} from 'node:fs';
import {cities as catalogCities,cityIds,places} from '../src/catalog';
import {signatures} from '../src/signatures';
import {toChinese} from '../src/language';
import {clock} from '../src/dayDetails';
import {printedNotices,totals} from '../src/dayPrint';
import {dayTimeline} from '../src/dayTimeline';
import {buildTrip,defaultPreferences,formatDayTitle,templates} from '../src/planner';
import {loadSightGuides} from '../src/sightGuides';

import {dayCases} from './dayCases';
import {reviewDir,writeMealReview} from './dinnerReview';

async function main(){
  if(process.argv.includes('--closures')){
    const trips=([['luoyang','2027-01-13'],['qingdao','2027-02-20']] as const).map(([city,start])=>
      buildTrip({...defaultPreferences(3,[city]),start,pace:'Balanced'}));
    const records=Object.assign({},...await Promise.all(trips.map(t=>loadSightGuides(t.preferences.cities[0]!))));
    return printTrips('dist/review/R5c',trips,records);
  }
  if(process.argv.includes('--signatures'))await writeSignatures();
  const records=Object.assign({},...await Promise.all(cityIds.map(loadSightGuides)));
  const trips=dayCases();
  writeMealReview(trips,records);
  const excursions=trips.filter(t=>t.days.some(d=>d.stops.some(id=>
    ['yj-changbai','dali-old-town','gy-huangguoshu','gy-xijiang'].includes(id))));
  printTrips(reviewDir,[...trips.slice(templates.length,templates.length+6),...excursions],records);
}

async function writeSignatures(){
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
}

function printTrips(dir:string,trips:ReturnType<typeof dayCases>,records:Awaited<ReturnType<typeof loadSightGuides>>){
  mkdirSync(dir,{recursive:true});
  for(const trip of trips){
    const {cities,days}=trip.preferences;
    for(const lang of ['en','zh'] as const){
      const lines:string[]=[];
      for(const [i,d] of trip.days.entries()){
        const v=dayTimeline({trip,catalog:places},i,lang,records);
        lines.push(formatDayTitle(i,d.date,lang)+' · '+v.summary,totals(v,lang));
        for(const line of printedNotices(v,lang))lines.push('  '+line.label+' · '+line.value.replaceAll('\n','\n    '));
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
