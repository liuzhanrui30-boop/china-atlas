import {cityIds, type CityId, type Place} from './catalog';
import {daysBetween, lastArrival} from './dates';
import {holidaysDuring} from './holidays';
import {
  budgets, interests, maxCities, minimumTripDays, nextDate, paces, planDraftKey, preferencesError, templatePreferences,
  validDate, withDuration, type Preferences, type Trip,
} from './planner';
import {findRoute} from './routeLookup';
import {read, removeKeys, write} from './storage';
import {validAnswers, type DefaultField} from './travelPreferences';

export type Entry = {city?: CityId; place?: string; routeId?: string; start?: string; people?: number; budget?: Preferences['budget']; tripId?: string};
export type Step = 1 | 2 | 3 | 4 | 5 | 6 | 7;
export type Answers = Partial<Preferences> & {cities: CityId[]; pins: string[]};
export type Quiz = {question: 0 | 1 | 2 | 3; choices: number[]};
export type Flow = {
  step: Step; answers: Answers; routeId?: string; quiz?: Quiz;
  // Back from an Edit link cancels only that line.
  beforeEdit?: Answers;
};
export const draftKey = planDraftKey;

export function begin(entry: Entry = {}, trip?: Trip): Flow {
  if (trip) {
    const p = trip.preferences;
    const answers: Answers = {...p, cities:[...p.cities], pins:[...trip.mustSee ?? []],
      childAges:p.childAges ?? (trip.costs?.children ? Array(trip.costs.children).fill(null) : undefined),
      seniors:p.seniors ?? trip.costs?.seniors};
    for (const key of p.defaults ?? []) {
      if (key === 'party') delete answers.people;
      else delete answers[key];
    }
    delete answers.defaults;
    return {step:7, answers};
  }
  const template = entry.routeId && findRoute(entry.routeId);
  if (template) {
    const {cities,days,allocation,arrival,departure,pace,interests} = templatePreferences(template);
    return {step:2,routeId:entry.routeId,answers:{cities,days,allocation,arrival,departure,pace,interests,pins:[],
      start:entry.start,people:entry.people,budget:entry.budget}};
  }
  return {step:1,answers:{cities:entry.city ? [entry.city] : [], pins:[]}};
}

export function endpoints(a: Answers) {
  const arrival=a.arrival ?? a.cities[0];
  const departure=a.departure ?? a.cities.filter(c=>c!==arrival).at(-1) ?? arrival;
  return {arrival,departure};
}

function reroute(a: Answers, next: Answers): Answers {
  const old=endpoints(a), changed=endpoints(next);
  return {...next,allocation:undefined,dayTrip:undefined,
    ...(old.arrival!==changed.arrival ? {arrivalPoint:undefined,arrivalTime:undefined} : {}),
    ...(old.departure!==changed.departure ? {departurePoint:undefined,departureTime:undefined} : {})};
}

export function chooseEndpoint(a:Answers, key:'arrival'|'departure', city:CityId) {
  const next={...a,[key]:a[key]===city?undefined:city};
  const old=endpoints(a), changed=endpoints(next);
  if (old.arrival===changed.arrival && old.departure===changed.departure) return next;
  return reroute(a,next);
}

export function chooseCities(a: Answers, cities: CityId[], catalog: Place[]): Answers {
  if (cities.length > maxCities || new Set(cities).size !== cities.length) return a;
  const keep = (id?: CityId) => id && cities.includes(id) ? id : undefined;
  const arrival = keep(a.arrival), departure = keep(a.departure);
  const pins = a.pins.filter(pin => catalog.some(p => p.id === pin && cities.includes(p.city)));
  return reroute(a,{...a,cities,pins,arrival,departure});
}

export function toggle<T>(list: T[] = [], item: T): T[] {
  return list.includes(item) ? list.filter(v=>v!==item) : [...list,item];
}

export function tentativeStart(month: string | undefined, today: string) {
  if (!month) return nextDate(today,14);
  return month === today.slice(0,7) ? today : month + '-01';
}

// Only materialize defaults when previewing or building. A blank field stays blank in the form.
export function preferences(a: Answers, today: string): Preferences | undefined {
  const {pins, cities, days, flexible, month, ...values} = a;
  const start = a.start ?? (flexible ? tentativeStart(month,today) : undefined);
  if (!cities.length || !days || !start) return;
  const defaults: DefaultField[] = [];
  if (a.people === undefined) defaults.push('party');
  for (const key of ['pace','budget','arrival','departure'] as const) if (!a[key]) defaults.push(key);
  const {arrival,departure}=endpoints(a);
  if (!arrival || !departure) return;
  return {...values,cities,start,days,arrival,departure,flexible,month,defaults,people:a.people ?? 1,
    budget:a.budget ?? 'Comfort',pace:a.pace ?? 'Balanced',interests:a.interests ?? []};
}

export function resize(a: Answers, days: number, today: string): Answers {
  const current = preferences(a,today);
  const allocation = current ? withDuration(current,days).allocation : undefined;
  return {...a,days,allocation,...(a.dayTrip&&days<3?{dayTrip:undefined}:{})};
}

export function selectDate(a: Answers, day: string, route: boolean, today: string): Answers {
  const exact = {...a,flexible:false,month:undefined};
  if (route) return {...exact,start:day};
  if (!a.start || a.days || day < a.start) return {...exact,start:day,days:undefined};
  const days = daysBetween(a.start,day) + 1;
  if (days > 30) return a;
  // An explicit split is an anchor, including while only the first date is selected.
  const anchor = a.allocation?.reduce((sum,n)=>sum+n,0);
  return resize({...exact,days:anchor},days,today);
}

export function quieterStart(start: string, days: number) {
  for (let shift=1; shift<=60; shift++) {
    const next = nextDate(start,shift);
    if (next > lastArrival) return;
    if (!holidaysDuring(next,nextDate(next,days-1)).length) return next;
  }
}

export function canAdvance(flow: Flow, today: string, editing = false) {
  const {step,answers:a} = flow;
  if (step===1) return a.cities.length>0 && a.cities.length<=maxCities;
  if (step===3 && !flow.routeId) return validAnswers(a) && (a.people ?? 1) >= 1 && (a.people ?? 1) <= 20;
  if (step!==2 && step!==7 && !(step===3 && flow.routeId)) return true;
  const p = preferences(a,today);
  return !!p && (editing || p.start>=today) && !preferencesError(p);
}

export function editLine(flow: Flow, step: Step): Flow {
  return {...flow,step,beforeEdit:flow.answers};
}

export function advance(flow: Flow, skip = false): Flow {
  const {step,beforeEdit} = flow;
  let answers = flow.answers;
  if (skip) {
    if (step===3) answers={...answers,people:undefined,childAges:undefined,seniors:undefined,mobility:undefined};
    if (step===4) answers={...answers,interests:undefined,pace:undefined,startTime:undefined,foodNeeds:undefined};
    if (step===5) answers={...answers,hotel:undefined,budget:undefined,arrival:undefined,departure:undefined,
      arrivalTime:undefined,departureTime:undefined,arrivalPoint:undefined,departurePoint:undefined,
      dayTrip:undefined,allocation:answers.arrival || answers.departure ? undefined : answers.allocation};
    if (step===6) answers={...answers,pins:[]};
  }
  return {...flow,answers,beforeEdit:undefined,step:beforeEdit || step===7 || flow.routeId && step===3 ? 7 : (step+1) as Step};
}

export function backStep(flow: Flow, editing = false): Flow | undefined {
  if (flow.quiz) {
    const {question} = flow.quiz;
    return {...flow,quiz:question ? {...flow.quiz,question:(question-1) as Quiz['question']} : undefined};
  }
  if (flow.beforeEdit) return {...flow,answers:flow.beforeEdit,beforeEdit:undefined,step:7};
  if (flow.routeId && flow.step===7) return {...flow,step:3};
  if (flow.step===(flow.routeId ? 2 : 1) || editing && flow.step===7) return;
  return {...flow,step:(flow.step-1) as Step};
}

export function dateProblem(p: Preferences) {
  const min = minimumTripDays(p);
  if (p.days<min) return min;
}

export const themes = [
  ['First visit','初次来华',['beijing','xian','shanghai','chengdu','guilin','hongkong']],
  ['Food','美食',['chengdu','guangzhou','chongqing','xian','changsha','wuhan']],
  ['Nature','自然风景',['guilin','zhangjiajie','huangshan','lijiang','dali','xining']],
  ['History','人文历史',['xian','beijing','nanjing','luoyang','datong','pingyao']],
  ['Beaches','海滨',['sanya','xiamen','qingdao','shenzhen']],
  ['Winter','冬季',['harbin','yanji','shenyang','beijing']],
] as const satisfies readonly (readonly [string,string,readonly CityId[]])[];

export const questions = [
  [['What draws you most?','最想体验什么？'],['Local food','当地美食'],['Scenery','自然风光'],['History','人文历史']],
  [['Which appeals to you?','更喜欢哪种目的地？'],['Big cities','大城市'],['Less familiar places','小众目的地']],
  [['How much moving around?','想换几次住处？'],['One base','住在一处'],['Two cities','去两座城市']],
] as const;

// Each answer changes either the pair of regions or the length of both options.
const pairs: [CityId,CityId][][] = [
  [['chengdu','chongqing'],['guangzhou','hongkong'],['xian','luoyang'],['xiamen','shenzhen']],
  [['hangzhou','shanghai'],['kunming','dali'],['guilin','zhangjiajie'],['dali','lijiang']],
  [['beijing','xian'],['nanjing','shanghai'],['pingyao','datong'],['suzhou','hangzhou']],
];
export function suggestions([interest=0,quiet=0,moving=0]: number[]) {
  return pairs[interest]!.slice(quiet*2,quiet*2+2).map(pair=>pair.slice(0,moving+1));
}

function validDraft(a: Answers) {
  const strings = (list: unknown) => Array.isArray(list) && list.every(v=>typeof v==='string');
  return a && Array.isArray(a.cities) && a.cities.length<=maxCities && new Set(a.cities).size===a.cities.length
    && a.cities.every(c=>cityIds.includes(c)) && strings(a.pins) && validAnswers(a)
    && (a.arrival===undefined || a.cities.includes(a.arrival)) && (a.departure===undefined || a.cities.includes(a.departure))
    && (a.start===undefined || typeof a.start==='string' && validDate(a.start))
    && (a.days===undefined || Number.isInteger(a.days) && a.days>=1 && a.days<=30)
    && (a.people===undefined || Number.isInteger(a.people) && a.people>=1 && a.people<=20)
    && (a.pace===undefined || paces.includes(a.pace)) && (a.budget===undefined || budgets.includes(a.budget))
    && (a.interests===undefined || Array.isArray(a.interests) && a.interests.every(v=>interests.includes(v)))
    && (a.dayTrip===undefined || typeof a.dayTrip==='boolean')
    && (a.excluded===undefined || strings(a.excluded))
    && (a.allocation===undefined || Array.isArray(a.allocation) && a.allocation.every(n=>Number.isInteger(n) && n>0 && n<=30));
}
type Draft = {key: string; flow: Flow};
function validFlow(f:Flow) {
  if (!f || !Number.isInteger(f.step) || f.step<1 || f.step>7 || !validDraft(f.answers)) return false;
  const complete=(a:Answers)=>a.cities.length && a.days && (a.start || a.flexible);
  if (f.beforeEdit && (!validDraft(f.beforeEdit) || !complete(f.beforeEdit))) return false;
  if (f.step>1 && !f.answers.cities.length || f.step>2 && !complete(f.answers)) return false;
  if (f.routeId) {
    const template=findRoute(f.routeId);
    // Resume the two earlier published lengths without extending saved dates.
    const previous=f.routeId==='classic-china'?7:f.routeId==='ancient-capitals'?5:undefined;
    if (!template || ![2,3,7].includes(f.step) || (f.answers.days!==template.days&&(!previous||f.answers.days!==previous)) ||
        f.answers.cities.join()!==template.cities.join()) return false;
  }
  const q=f.quiz;
  return !q || f.step===1 && [0,1,2,3].includes(q.question) && Array.isArray(q.choices)
    && q.choices.length>=q.question && q.choices.length<=3
    && q.choices.every((n,i)=>Number.isInteger(n) && n>=0 && n<(i===0?3:2));
}
function drafts(): Draft[] {
  try {
    const list = JSON.parse(read(draftKey) ?? '[]') as Draft[];
    return list.filter(item=>item && typeof item.key==='string' && validFlow(item.flow));
  } catch { return []; }
}
export function scope(entry: Entry) {
  return entry.routeId ? 'route/'+entry.routeId : entry.place ? 'place/'+entry.place : entry.city ? 'city/'+entry.city : 'new';
}
export function resume(entry: Entry) {
  if (entry.tripId) return;
  const key = scope(entry);
  return drafts().find(item=>key==='new' || item.key===key);
}
export function remember(key: string, flow?: Flow) {
  const list = drafts().filter(item=>item.key!==key);
  if (flow && (flow.answers.cities.length || flow.answers.days || flow.quiz || flow.beforeEdit)) list.unshift({key,flow});
  if (list.length) write(draftKey,JSON.stringify(list));
  else removeKeys([draftKey]);
}
