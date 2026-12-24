import {cities} from './catalog';
import {tripRoute,type Trip} from './planner';
import type {ChatSession} from './agent';
import type {TripSource} from './tripHub';
import type {SavedTrip} from './tripsStore';

export const nameLimit=48;
export function cleanName(text:string){
  return text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g,' ').trim();
}

// Before names had a marker, the only generated variants were the exact
// route in either language and numbered copies starting at " (2)".
export function automaticSuffix(item:{name?:string;customName?:boolean},english:string,chinese:string){
  const name=item.name;
  if(!name)return '';
  if(item.customName)return;
  const suffix=name.match(/ \((?:[2-9]|[1-9]\d+)\)$/)?.[0]??'';
  if(name===english+suffix||name===chinese+suffix)return suffix;
}

const route=(trip:Trip,zh=false)=>tripRoute(trip.preferences).map(id=>zh?cities[id].chinese:cities[id].name).join(' → ');
export function citySuffix(item:SavedTrip){
  return automaticSuffix(item,route(item.trip),route(item.trip,true));
}
export function cityName(trip:Trip,previous?:SavedTrip){
  const base=route(trip);
  if(!previous)return {name:base};
  const suffix=citySuffix(previous);
  if(suffix===undefined)return {name:previous.name,customName:true};
  return {name:base+(base===route(previous.trip)?suffix:'')};
}

export function renameTrip(row:TripSource,value:string,now=Date.now()){
  const name=cleanName(value);
  if(!name||Array.from(name).length>nameLimit)throw Error('invalid name');
  const city=row.kind==='city';
  const key=city?'city/'+row.item.id:'region/'+row.item.plan.id;
  const expected=city?Date.parse(row.item.updatedAt):row.item.updated;
  const updated=Math.max(expected+1,now);
  const title={name,customName:true};
  function titled<T extends TripSource>(source:T):T{
    return {...source,item:{...source.item,...title}};
  }
  const next:TripSource=city?
    {kind:'city',item:{...row.item,...title,updatedAt:new Date(updated).toISOString()}}:
    {kind:'region',item:{...row.item,...title,updated}};

  // A local title edit changes no part of a proposal. Only advance a chat
  // that actually matched the old revision. Undo must retain the new name.
  function renameChat(chat:ChatSession):ChatSession{
    if(chat.source?.key!==key||chat.source.updated!==expected)return chat;
    const applied=chat.applied;
    const result={...chat,source:{key,updated}};
    if(applied?.key!==key||applied.updated!==expected)return result;
    const before=titled(applied.before);
    return {...result,applied:{...applied,before,after:next,updated}};
  }
  return {next,expected,renameChat};
}
