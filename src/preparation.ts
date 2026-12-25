import {cities,type Place} from './catalog';
import {chinaDate,formatDate,tripTasks,type Task,type Trip} from './planner';
import {flightOnly} from './rail';
import {hotelStays} from './overnights';

export function preparation(trip:Trip,catalog:Place[],lang:'en'|'zh'='en'){
  const tasks=tripTasks(trip,catalog,lang).sort((a,b)=>(a.target??'9999').localeCompare(b.target??'9999'));
  const remaining=tasks.filter(task=>!trip.checked.includes(task.id));
  return {tasks,remaining,next:remaining[0],done:tasks.length-remaining.length};
}
export function taskFor(trip:Trip,task:Task){
  const base=task.id.startsWith('hotel-')?hotelStays(trip).find(b=>b.checkIn===task.forDate):undefined;
  const leg=task.id.startsWith('rail-')?trip.days.find(d=>d.date===task.forDate)?.rail:undefined;
  const sight=task.id.startsWith('book-')?task.id.slice(5):undefined;
  return {base,leg,sight};
}
export function taskDate(task:Task,zh:boolean,today=chinaDate()){
  if(!task.target)return zh?'抵达时':'On arrival';
  const lang=zh?'zh':'en';
  if(task.forDate&&task.forDate<today)return (zh?'行程日期 · ':'Travel date · ')+formatDate(task.forDate,false,lang);
  return task.target<=today?(zh?'现在核对':'Check now'):(zh?'建议核对 · ':'Review by ')+formatDate(task.target,false,lang);
}
export function taskHeading(trip:Trip,task:Task,zh:boolean,translate:(value:string)=>string){
  if(!zh)return task.label;
  const {base,leg,sight}=taskFor(trip,task);
  if(base)return '预订'+(base.away?translate(base.area!):cities[base.city].chinese)+'住宿';
  if(leg)return (leg.ferry?'预订船票或大桥巴士 · ':flightOnly(leg)?'预订航班 · ':leg.compareFlights?'比较航班和火车 · ':'查票 · ')+cities[leg.to].chinese;
  if(sight)return '核对入场要求 · '+translate(task.label.replace('Check entry for ',''));
  if(task.id.startsWith('airport-'))return '抵达'+cities[trip.preferences.arrival].chinese;
  return translate(task.label);
}
