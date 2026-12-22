import {requestedArrival,tripTiming,windowMessages} from '../src/dateRequest.ts';
import {requestedStays,bookedBlocks,stayQuestion} from '../src/stayRequest.ts';
import {fitNights,regionalNights,nightsConflict} from '../src/regionalNights.ts';
import {groupEdit,partyQuestion,partyNote,regionalPartyNote,travelParty} from '../src/requestRules.ts';
import {regionalDays,isRegionId,validRegionPreferences,visitIssues} from '../src/regionPlan.ts';
import {toChinese} from '../src/language.ts';

const translate=(s,lang)=>lang==='zh'?toChinese(s):s;
const problem=message=>{throw Object.assign(new Error(message),{guidance:message})};

// Only itinerary-level dates are locked. A question about a museum on
// Tuesday, or adding one night to an existing trip, is not a new arrival.
export function planRules(q,draft,regional,lang){
  const current=draft??regional;
  const shift=current&&requestedArrival(q);
  const explicit=/\b(?:arrive|arriving|arrival|starting|start|begin|reschedule|move the trip)\b|抵达日|出发日|到达日|开始日期/iu.test(q);
  const timing=tripTiming(q);
  const {party,ambiguous}=travelParty(q);
  const groupOnly=!!current&&groupEdit(q)!==undefined;
  const relevant=!current||!!shift||explicit;
  const requested=shift??timing;
  const start=relevant?requested.start:undefined;
  const count=shift?shift.days:!current||timing.end&&explicit?timing.length:undefined;
  const stays=current?'':timing.rest;
  const context={arrival:start,requiredDays:count,party,onlyMoveDates:!!shift,onlyChangeParty:groupOnly};
  const hint='Constraints extracted from the latest message. Recheck tool results. Day counts include departure. The last city block has one more day than nights. '+JSON.stringify(context);

  function check(){
    if(ambiguous)problem(partyQuestion);
    if(party&&(party.people<1||party.people>20))problem('Choose between 1 and 20 travelers.');
    if(relevant&&requested.issue)problem(windowMessages[requested.issue]);
    const duration=draft?.days??(regional?regionalDays(regional).length:undefined);
    if(shift&&count!==undefined&&count!==duration)problem(windowMessages.length);
  }
  function city(plan){
    check();
    if(shift)return {...draft,start};
    if(count!==undefined&&plan.days!==count)problem(windowMessages.fit);
    const next=start?{...plan,start}:plan;
    const request=requestedStays(stays);
    if(request.ambiguous)problem(stayQuestion);
    if(!request.stays.length)return next;
    const route=next.roundTrip&&next.cities.length>1?[...next.cities,next.cities[0]]:next.cities;
    const blocks=bookedBlocks(request.stays,route);
    if(!blocks)problem(stayQuestion);
    if(blocks.days!==next.days)problem(windowMessages.end);
    return {...next,allocation:blocks.allocation};
  }
  function form(args){
    check();
    if(shift)return {id:regional.id,start};
    if(groupOnly)return {id:regional.id,people:party.people};
    const next={...args};
    if(start)next.start=start;
    // Match each hotel night after reading the base visit sequence. The
    // model need not guess which keys must be repeated to add rest days.
    if(isRegionId(args.id)&&stays){
      const nights=regionalNights(stays,args.id);
      if(nights.stays.length)delete next.days;
    }
    if(party)next.people=party.people;
    else if(regional)next.people=regional.people;
    return next;
  }
  function region(input){
    let next=input;
    const request=regionalNights(stays,next.id);
    if(request.ambiguous)problem(stayQuestion);
    if(request.stays.length){
      next=fitNights(input,request.stays);
      if(!next||!validRegionPreferences(next)||visitIssues(next).some(i=>i.season))problem(nightsConflict);
    }
    if(count!==undefined&&regionalDays(next).length!==count)problem(windowMessages.fit);
    return next;
  }
  function notes(area){
    return [requested.inferred&&relevant?windowMessages.inferred:'',
      party?.children||party?.seniors?(area?regionalPartyNote:partyNote):''].filter(Boolean).map(line=>translate(line,lang));
  }
  function fallback(error){
    if(error.message===partyQuestion)return translate(partyQuestion,lang);
    if(error.guidance)return translate(error.guidance,lang);
    if(shift)return translate(windowMessages.closed,lang);
    return lang==='zh'?'没有更改行程。日期、景点或交通无法全部排下，请核对需求或减少一个景点。':
      'Your trip is unchanged. I could not fit those dates, stops and transfers together. Check the dates or try one fewer stop.';
  }
  return {city,form,region,notes,fallback,hint};
}
