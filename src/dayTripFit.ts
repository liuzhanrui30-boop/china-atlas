import type {Place} from './catalog';
import {points,ride,terminal,type Location} from './dayTravel';
import {daylightEnd,guideHours} from './guideHours';
import type {Preferences} from './planner';
import {corridorHours,type Rail} from './rail';
import {preferredHotel} from './overnights';
import {shortDays} from './travelPreferences';

export const returnBy=22*60+30;
export const morningArrival=(arrival:number)=>arrival<11*60;

// On the longer hops, leave up to an hour earlier to keep the morning.
export const outingStart=(minutes:number,pref:Preferences)=>
  shortDays(pref)||pref.pace==='Relaxed'?420:420-Math.min(60,Math.max(0,minutes-60));

export function rideToStation(leg:Rail,pref:Preferences,slow:boolean){
  const area=preferredHotel(leg.from,pref.hotel??pref.budget,[]).area;
  return ride({name:area,point:points[leg.from].hotels[area]},
    {name:leg.leaving,...terminal(leg.from,leg.leaving,false)},{slow,answers:pref},'taxi').minutes;
}

// On a two-stop outing plan a focused visit, as on a short family day.
// The pits alone need their full window, including on a return trip.
export const outingVisit=(minutes:number,count:number,journey:number,slow:boolean)=>
  count>1?Math.min(minutes,journey>120||slow?90:120):minutes;

// The station is the base on a day out. Allow for both local rides, lunch,
// the break between visits, boarding and the last ride back to the hotel.
export function fitsDayTrip(leg:Rail,date:string,arrival:number,stops:Place[],pref:Preferences){
  if(stops.length>1&&(pref.pace==='Relaxed'||shortDays(pref)))return false;
  const slow=shortDays(pref)||!!pref.childAges?.length;
  const profile={slow,answers:pref};
  const journey=Math.round(corridorHours(leg.from,leg.to)!*60);
  const hub={name:leg.arriving,...terminal(leg.to,leg.arriving,false)};
  const meal=slow||pref.pace==='Relaxed'?65:pref.pace==='Full'?40:50;
  const rest=slow?35:pref.pace==='Full'?15:20;
  let here:Location=hub, cursor=arrival;
  let lunch=arrival>=780;
  if(!morningArrival(arrival)&&!lunch){cursor=Math.max(cursor,690)+meal;lunch=true}
  for(const stop of stops){
    if(here!==hub){
      cursor+=rest;
      if(!lunch){cursor=Math.max(cursor,675)+meal;lunch=true}
    }
    const next={name:stop.name,id:stop.id,point:points[leg.to].sights[stop.id]};
    const hours=guideHours(stop,date);
    const begin=Math.max(cursor+ride(here,next,profile).minutes,hours?.open??0);
    cursor=begin+outingVisit(stop.minutes,stops.length,journey,slow);
    if(begin>(hours?.entry??1440)||cursor>Math.min(hours?.close??1440,daylightEnd({place:stop,...hours})??1440))return false;
    here=next;
  }
  if(!lunch)cursor=Math.max(cursor,690)+meal;
  const home=ride(here,hub,profile).minutes+(slow?90:75)+journey+(slow?45:35);
  return cursor+home<=returnBy;
}
