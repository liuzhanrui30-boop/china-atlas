import {cities,type Place} from './catalog';
import type {Preferences,resolvePins} from './planner';
import {withDuration} from './planner';
import {sightTitle} from './sightTitle';
import {toChinese} from './language';

// Only describe a remedy that was tested with all the requested visits.
// The same preferences go directly to the review form on press.
export function outingReview(pref:Preferences,fit:ReturnType<typeof resolvePins>,catalog:Place[],zh:boolean){
  const place=fit.missing.length===1&&catalog.find(p=>p.id===fit.missing[0]);
  if(!place||!place.outing||(!fit.move&&!fit.suggestion))return;
  const name=zh?toChinese(sightTitle(place.name)):sightTitle(place.name);
  const city=(id:Place['city'])=>zh?cities[id].chinese:cities[id].name;
  const base=city(place.city),move=fit.move;
  const plan=move?.plan??withDuration(pref,fit.suggestion!);
  const added=plan.days-pref.days;
  const reason=pref.cities.length===1&&place.outing.stay?
    (zh?name+'含往返交通，'+base+'行程需 '+plan.days+' 天。':name+' needs '+plan.days+' days in '+base+', including travel.'):
    place.outing.stay?(zh?name+'需要在'+base+'行程中留出游览和往返时间。':name+' needs time for the visit and both journeys from '+base+'.'):
    (zh?name+'需要从'+base+'出发，留出一整天。':name+' needs a full day from '+base+'.');
  const label=move?(zh?'从'+city(move.from)+'移一晚到'+city(move.to):'Move one night from '+city(move.from)+' to '+city(move.to)):
    zh?'增加 '+added+' 天':'Add '+added+(added===1?' day':' days');
  return {reason,label,plan};
}
