import {cities,places,type CityId,type Place} from './catalog';
import {buildTrip,cityBlocks,openOn,preferencesError,seasonFits,signatureIds,tripRoute,visitLimit,type Preferences,type Trip} from './planner';
import {isShortRail} from './rail';
import {winterNote} from './routeGuide';
import {sightTitle} from './sightTitle';

export type SightGap={place:Place;choice?:ReturnType<typeof visitLimit>;winter?:boolean;plan?:Preferences;from?:CityId;extra?:number;overnight?:CityId};

// Only offer changes that really schedule the missing visit. Rebuild using
// the same catalogue and closure policy as the plan being reviewed.
export function signatureAdvice(trip:Trip,catalog=places,isOpen=openOn):SightGap[]{
  const p=trip.preferences,route=tripRoute(p);
  const scheduled=new Set(trip.days.flatMap(d=>d.stops));
  const goals=signatureIds(p,trip.mustSee);
  const keep=[...trip.mustSee??[],...goals.filter(id=>scheduled.has(id))];
  const counts=cityBlocks(trip.days);
  const gaps:SightGap[]=[];
  for(const id of goals){
    if(scheduled.has(id))continue;
    const place=catalog.find(s=>s.id===id);
    if(!place)continue;
    const gap:SightGap={place};
    gaps.push(gap);
    if(place.id==='ice-snow-world'&&!trip.days.some(d=>d.city===place.city&&seasonFits(place,d.date))){
      gap.winter=true;
      continue;
    }
    const choice=visitLimit(place,p);
    if(choice){gap.choice=choice;continue}
    const works=(plan:Preferences)=>{
      if(preferencesError(plan))return false;
      const next=buildTrip(plan,catalog,trip.mustSee,[],[],isOpen);
      const ids=new Set(next.days.flatMap(d=>d.stops));
      return ids.has(id)&&keep.every(pin=>ids.has(pin));
    };
    const targets=route.flatMap((city,i)=>city===place.city?[i]:[]);
    if(!p.dayTrip)for(const to of targets){
      for(const [from,n] of counts.entries()){
        if(n<=1||route[from]===place.city||from===route.length-1&&p.arrival===p.departure&&n===2)continue;
        const allocation=counts.map((v,i)=>v+Number(i===to)-Number(i===from));
        const plan={...p,allocation};
        if(works(plan)){gap.plan=plan;gap.from=route[from];break}
      }
      if(gap.plan)break;
    }
    // An evening or a full-day excursion may require staying overnight.
    // Never convert the outing until the traveller accepts this change.
    if(p.dayTrip&&place.city!==p.arrival){
      for(let extra=0;extra<=3&&p.days+extra<=30;extra++){
        const plan={...p,dayTrip:undefined,allocation:undefined,days:p.days+extra};
        if(works(plan)){gap.plan=plan;gap.overnight=place.city;gap.extra=extra;break}
      }
    }
    for(let extra=1;!gap.plan&&extra<=7&&p.days+extra<=30;extra++){
      for(const to of targets){
        const allocation=p.dayTrip?undefined:counts.map((n,i)=>i===to?n+extra:n);
        const plan={...p,days:p.days+extra,allocation};
        if(works(plan)){gap.plan=plan;gap.extra=extra;break}
      }
    }
  }
  return gaps;
}

export function sightWarnings(trip:Trip,catalog:Place[],saved:boolean){
  return signatureAdvice(trip,catalog).filter(gap=>!saved||!gap.choice);
}

export function choiceText(name:string,choice:NonNullable<SightGap['choice']>,zh:boolean){
  switch(choice){
    case 'limited':return zh?'因步行受限，未安排'+name+'。':name+' is left out because of limited walking.';
    case 'wheelchair':return zh?'你选择了使用轮椅，未安排'+name+'。':'We left out '+name+' because you selected Wheelchair.';
    case 'children':return zh?'为方便年幼的孩子，每天行程较短，未安排'+name+'。':'We left out '+name+' to keep days short for young children.';
    case 'seniors':return zh?'为方便年长旅客，每天行程较短，未安排'+name+'。':'We left out '+name+' to keep days short for older travellers.';
    case 'start':return zh?'按你选择的出发时间，来不及游览'+name+'。':'Your chosen start time leaves too little time for '+name+'.';
  }
}

export function gapText(gap:SightGap,zh:boolean,translate:(s:string)=>string){
  if(gap.winter)return {message:winterNote(zh),action:undefined};
  const name=translate(sightTitle(gap.place.name));
  if(gap.choice)return {message:choiceText(name,gap.choice,zh),action:undefined};
  const message=zh?name+'排不下。':name+(/Grottoes$/.test(name)?' don’t fit.':' doesn’t fit.');
  if(gap.overnight){
    const city=cities[gap.overnight];
    const duration=gap.extra?zh?'增加 '+gap.extra+' 天，':gap.extra===1?'Add a day · ':'Add '+gap.extra+' days · ':'';
    return {message,action:duration+(zh?'在'+city.chinese+'过夜':'Stay overnight in '+city.name)};
  }
  const action=gap.from?zh?'从'+cities[gap.from].chinese+'调一晚':'Move a night from '+cities[gap.from].name:
    gap.extra===1?zh?'增加一天':'Add a day':
    gap.extra?zh?'增加 '+gap.extra+' 天':'Add '+gap.extra+' days':
    zh?'查看日期和偏好':'Review dates and preferences';
  return {message,action};
}

// An outing requires two nights in the same base. A booked split or
// an onward connection in the second city cannot silently become a loop.
export function dayTripOption(p:Preferences,explicitEnd=false){
  const other=p.cities.find(c=>c!==p.arrival);
  if(!other||p.cities.length!==2||p.dayTrip||p.allocation||!isShortRail(p.arrival,other))return;
  if(p.departure!==p.arrival&&(explicitEnd||p.departureTime||p.departurePoint))return;
  const plan={...p,days:Math.max(3,p.days),dayTrip:true,departure:p.arrival};
  if(!preferencesError(plan))return {other,plan};
}
