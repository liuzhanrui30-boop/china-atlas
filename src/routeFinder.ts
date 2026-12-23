import {type Place} from './catalog';
import {templates,type Preferences,type RouteTemplate} from './planner';
import {connectionCaution,previewRoute,seasonalWarning} from './routeGuide';
import {regionEstimate} from './regionBudget';
import {defaultRegionPlan,regionalDays,regionalIds,regionalStays,visitIssues,type RegionalPreferences,type RegionId} from './regionPlan';
import {capsByCurrency,defaultMoney,type MoneyCode,type MoneyState,type LocalCurrency} from './money';
import type {Band} from './estimate';

type Theme=RouteTemplate['category'];
export type FinderInput={
  start:string;dated?:boolean;days:number;people:number;budget:Preferences['budget'];theme:Theme;
  oneHotel:boolean;limit?:number;limitCurrency?:MoneyCode;
};
export type RouteMatch={
  choice:{kind:'featured';template:RouteTemplate;cover:string|null;unpriced:string[]}|{kind:'region';plan:RegionalPreferences;highlight:number};
  days:number;moves:number;currency:LocalCurrency;total:Band;preliminary:boolean;priority:number;
};

// Editorial categories describe each whole route, not every individual stop.
const interests:Record<RegionId,Theme[]>={
  bj:['Classic','Culture'],sh:['Classic','Food & City'],sn:['Classic','Culture'],sc:['Classic','Food & City'],
  gx:['Classic','Nature'],yn:['Nature','Culture'],js:['Culture','Classic'],zj:['Nature','Culture'],
  ah:['Nature','Culture'],cq:['Food & City','Culture'],fj:['Food & City','Culture'],gs:['Culture','Nature'],
  gd:['Food & City'],gz:['Nature','Food & City'],hi:['Nature'],he:['Culture'],hl:['Food & City'],
  ha:['Culture'],hb:['Food & City'],hn:['Nature','Food & City'],jl:['Nature','Food & City'],jx:['Culture'],
  ln:['Culture'],nm:['Nature','Culture'],nx:['Nature','Culture'],qh:['Nature'],sd:['Nature'],
  sx:['Culture'],tj:['Food & City','Culture'],xz:['Culture'],xj:['Nature','Culture'],
  hk:['Classic','Food & City'],mo:['Food & City','Culture'],tw:['Nature','Food & City'],
};

// Prefer a scene from this theme, and only from the stops on this itinerary.
const themeCovers:Record<Theme,Partial<Record<RegionId,number>>>={
  Nature:{gx:0,ah:0,gs:1,gz:0,hi:0,hn:0,jl:0,nm:1,nx:2,qh:0,sd:2,xj:2,tw:2,yn:1,zj:0},
  Classic:{bj:2,sh:0,sn:0,sc:0,gx:0,js:0,hk:0},
  Culture:{bj:0,sn:0,yn:0,ah:1,cq:2,js:0,zj:2,ln:0,nm:0,tw:1,xj:1},
  'Food & City':{sh:0,hk:2,cq:0,sc:1,tw:0,hb:1,hn:1,hl:0,tj:2},
};
export function regionalHighlight(plan:RegionalPreferences,theme:Theme){
  const preferred=themeCovers[theme][plan.id];
  return preferred!==undefined&&plan.order.includes(preferred)?preferred:plan.order[0]!;
}

// Single highlights that work without changing bases. A short break is always
// a separate itinerary with its own dates and estimate, never a truncated total.
const compact:Record<Theme,readonly [RegionId,number][]>={
  Classic:[['sh',0],['bj',1],['sn',1],['sc',0]],
  Nature:[['gx',1],['ah',0],['gz',0],['yn',1],['zj',0],['hi',0],['hb',0]],
  Culture:[['bj',0],['js',0],['sn',1],['yn',0]],
  'Food & City':[['sc',1],['gz',2],['cq',0],['sh',0],['hk',2]],
};

export function findRoutes(q:FinderInput,catalog:Place[],money:MoneyState=defaultMoney):RouteMatch[]{
  const {start,people,budget}=q;
  const results:RouteMatch[]=[];
  const ceilings=q.limit===undefined?undefined:q.limitCurrency?capsByCurrency(money,q.limitCurrency,q.limit):{CNY:q.limit};
  function add(candidate:RouteMatch){
    if(candidate.days>q.days||q.oneHotel&&candidate.moves>0)return;
    // Cover the upper bound. An unknown conversion or partial estimate can
    // never pass a hard ceiling. Old CNY-only saved searches keep their scope.
    if(ceilings){
      const max=ceilings[candidate.currency];
      if(candidate.preliminary||max===undefined||candidate.total[1]>max)return;
    }
    results.push(candidate);
  }
  for(const t of templates){
    if(t.category!==q.theme||t.days>q.days)continue;
    const {trip,estimate,bases,cover}=previewRoute(t,catalog,{start,people,budget});
    if(seasonalWarning(t,trip,false))continue;
    add({choice:{kind:'featured',template:t,cover,unpriced:estimate.unpriced},days:trip.days.length,moves:Math.max(0,bases.filter(s=>s.nights>0).length-1),
      total:estimate.total,currency:'CNY',preliminary:!!estimate.preliminary,priority:connectionCaution(trip,false)?1:0});
  }
  for(const id of regionalIds){
    if(!interests[id].includes(q.theme))continue;
    const plan={...defaultRegionPlan(id,start),people,budget};
    const days=regionalDays(plan);
    if(days.length>q.days||visitIssues(plan,days).length)continue;
    const cost=regionEstimate(plan,days);
    // Operator-priced routes stay available via By region. Omit them from priced suggestions.
    if(cost.requiresQuote)continue;
    add({choice:{kind:'region',plan,highlight:regionalHighlight(plan,q.theme)},days:days.length,moves:Math.max(0,regionalStays(days).length-1),
      total:cost.total,currency:cost.currency,preliminary:false,priority:1+interests[id].indexOf(q.theme)});
  }
  if(q.days<=4||q.oneHotel&&results.length<3){
    for(const [id,index] of compact[q.theme]){
      if(results.some(r=>r.choice.kind==='region'&&r.choice.plan.id===id))continue;
      const plan={...defaultRegionPlan(id,start,[index]),people,budget};
      if(q.days>=3)plan.edges='both';
      // A self-guided walk can start on arrival, with the following day free.
      if(regionalDays(plan).length===1)plan.extra=[index];
      const days=regionalDays(plan);
      if(days.length>q.days||visitIssues(plan,days).length||regionalStays(days).length!==1)continue;
      const cost=regionEstimate(plan,days);
      if(!cost.requiresQuote)add({choice:{kind:'region',plan,highlight:regionalHighlight(plan,q.theme)},days:days.length,moves:0,
        total:cost.total,currency:cost.currency,preliminary:false,priority:3});
    }
  }
  // Prefer using the available days, then an exact theme and fewer hotel moves.
  return results.sort((a,b)=>b.days-a.days||a.priority-b.priority||a.moves-b.moves||Number(a.preliminary)-Number(b.preliminary)).slice(0,3);
}
