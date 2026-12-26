import { cities,type CityId } from './catalog';
import {durationText} from './durationText';
import { cityPoint } from './mapCities';
import {addedStations} from './moreCityGuides';

export type Rail = { from: CityId; to: CityId; leaving: string; arriving: string; estimate: string; long: boolean; compareFlights?: boolean; ferry?: boolean; sameDayReturn?: boolean };
const stations: Record<CityId, string> = {
  beijing: 'Beijing West · 北京西站', xian: 'Xi’an North · 西安北站', shanghai: 'Shanghai Hongqiao · 上海虹桥站',
  suzhou: 'Suzhou · 苏州站', hangzhou: 'Hangzhou East · 杭州东站', chengdu: 'Chengdu East · 成都东站',
  chongqing: 'Chongqing West · 重庆西站', guilin: 'Guilin West · 桂林西站', zhangjiajie: 'Zhangjiajie West · 张家界西站',
  lijiang: 'Lijiang · 丽江站', guangzhou: 'Guangzhou South · 广州南站', shenzhen: 'Shenzhen North · 深圳北站',
  hongkong: 'Hong Kong West Kowloon · 香港西九龙站', nanjing: 'Nanjing South · 南京南站', xiamen: 'Xiamen North · 厦门北站',
  harbin: 'Harbin West · 哈尔滨西站', dunhuang: 'Dunhuang · 敦煌站', urumqi: 'Ürümqi · 乌鲁木齐站',
  ...addedStations,
};
const beijingSouth = 'Beijing South · 北京南站';
const guilinNorth = 'Guilin North · 桂林北站';
const suzhouNorth = 'Suzhou North · 苏州北站';
const futian = 'Futian · 福田站';
const beijingChaoyang = 'Beijing Chaoyang · 北京朝阳站';
const hankou = 'Hankou · 汉口站';
const beijingNorth = 'Beijing North · 北京北站';
type Corridor = [CityId, CityId, string, number, [string?, string?]?];
const corridors: Corridor[] = [
  ['beijing', 'xian', 'about 4–6 hours', 6],
  ['beijing', 'shanghai', 'about 4–6 hours', 6, [beijingSouth]],
  ['beijing', 'nanjing', 'about 3½–5 hours', 5, [beijingSouth]],
  ['beijing', 'hangzhou', 'about 4½–6 hours', 6, [beijingSouth]],
  ['beijing', 'suzhou', 'about 4–5½ hours', 5.5, [beijingSouth, suzhouNorth]],
  ['beijing', 'harbin', 'about 4½–6 hours', 6, [beijingChaoyang]],
  ['xian', 'shanghai', 'about 6–8 hours', 8],
  ['xian', 'chengdu', 'about 3–4½ hours', 4.5],
  ['xian', 'chongqing', 'about 4½–6 hours', 6],
  ['xian', 'nanjing', 'about 5–6½ hours', 6.5],
  ['xian', 'dunhuang', 'allow 10–13 hours with connections', 13],
  ['shanghai', 'suzhou', 'about 25–60 minutes', 1],
  ['shanghai', 'hangzhou', 'about 45–90 minutes', 1.5],
  ['shanghai', 'nanjing', 'about 1–2 hours', 2],
  ['shanghai', 'xiamen', 'about 5–7 hours', 7],
  ['shanghai', 'guilin', 'about 8½–10 hours', 10, [undefined, guilinNorth]],
  ['suzhou', 'hangzhou', 'about 1½–2½ hours', 2.5],
  ['suzhou', 'nanjing', 'about 45–100 minutes', 1.7, [suzhouNorth]],
  ['hangzhou', 'nanjing', 'about 1–2 hours', 2],
  ['hangzhou', 'xiamen', 'about 4–6 hours', 6],
  ['nanjing', 'xiamen', 'about 6–8 hours', 8],
  ['chengdu', 'chongqing', 'about 1–2 hours', 2, [undefined, 'Chongqing North · 重庆北站']],
  ['chengdu', 'guilin', 'about 5½–7 hours', 7],
  ['chengdu', 'zhangjiajie', 'about 4–6 hours, check connections', 6],
  ['chongqing', 'guilin', 'about 4–5½ hours', 5.5],
  ['chongqing', 'zhangjiajie', 'about 3–5 hours, check connections', 5, ['Chongqing East · 重庆东站']],
  ['guilin', 'zhangjiajie', 'about 7–9 hours, check connections', 9, [guilinNorth]],
  ['guilin', 'guangzhou', 'about 2–3½ hours', 3.5],
  ['guilin', 'shenzhen', 'about 3–4 hours', 4],
  ['guilin', 'hongkong', 'about 3–4½ hours', 4.5],
  ['zhangjiajie', 'guangzhou', 'about 5½–7 hours', 7],
  ['zhangjiajie', 'shenzhen', 'about 6–7½ hours', 7.5],
  ['zhangjiajie', 'hongkong', 'about 6½–8 hours', 8],
  ['guangzhou', 'shenzhen', 'about 30–60 minutes', 1],
  ['guangzhou', 'hongkong', 'about 45–90 minutes', 1.5],
  ['shenzhen', 'hongkong', 'about 15–30 minutes', .5, [futian]],
  ['guangzhou', 'xiamen', 'about 3½–5½ hours', 5.5],
  ['shenzhen', 'xiamen', 'about 2½–4 hours', 4],
  ['hongkong', 'xiamen', 'about 3½–5 hours', 5],
  ['beijing', 'tianjin', 'about 30–40 minutes', 0.7, [beijingSouth]],
  ['beijing', 'chengde', 'about 1–1½ hours', 1.5, [beijingChaoyang]],
  ['beijing', 'datong', 'about 2–2½ hours', 2.5, [beijingNorth]],
  ['beijing', 'hohhot', 'about 2–3 hours', 3, [beijingNorth]],
  ['beijing', 'pingyao', 'about 3½–4½ hours', 4.5],
  ['beijing', 'luoyang', 'about 3½–4½ hours', 4.5],
  ['beijing', 'shenyang', 'about 2½–4 hours', 4, [beijingChaoyang]],
  ['beijing', 'qingdao', 'about 3–4½ hours', 4.5, [beijingSouth]],
  ['beijing', 'wuhan', 'about 4–5½ hours', 5.5],
  ['beijing', 'changsha', 'about 5½–7 hours', 7],
  ['datong', 'pingyao', 'about 2½–3½ hours', 3.5],
  ['datong', 'hohhot', 'about 1–2 hours', 2],
  ['pingyao', 'xian', 'about 2½–3½ hours', 3.5],
  ['xian', 'luoyang', 'about 1½–2 hours', 2],
  ['xian', 'xining', 'about 4½–5½ hours', 5.5],
  ['xian', 'yinchuan', 'about 3–4 hours', 4],
  ['xian', 'wuhan', 'about 4–5½ hours', 5.5],
  ['luoyang', 'wuhan', 'about 3½–5 hours, check connections', 5],
  ['luoyang', 'shanghai', 'about 5–6½ hours', 6.5],
  ['huangshan', 'shanghai', 'about 2½–4 hours', 4],
  ['huangshan', 'hangzhou', 'about 1½–2½ hours', 2.5],
  ['huangshan', 'suzhou', 'about 3–4 hours', 4],
  ['huangshan', 'nanjing', 'about 2½–4 hours', 4],
  ['huangshan', 'jingdezhen', 'about 1–1½ hours', 1.5],
  ['jingdezhen', 'hangzhou', 'about 2½–3½ hours', 3.5],
  ['jingdezhen', 'shanghai', 'about 3½–5 hours', 5],
  ['shanghai', 'wuhan', 'about 4–6 hours', 6],
  ['shanghai', 'qingdao', 'about 5–7 hours', 7],
  ['nanjing', 'wuhan', 'about 2½–4 hours', 4],
  ['wuhan', 'changsha', 'about 1½–2 hours', 2],
  ['wuhan', 'chongqing', 'about 4–6 hours', 6, [hankou, 'Chongqing North · 重庆北站']],
  ['chengdu', 'wuhan', 'about 5¼–7 hours', 7, [undefined, hankou]],
  ['changsha', 'zhangjiajie', 'about 2½–3½ hours', 3.5],
  ['changsha', 'guangzhou', 'about 2½–3½ hours', 3.5],
  ['changsha', 'shenzhen', 'about 3–4 hours', 4],
  ['changsha', 'guilin', 'about 3–4½ hours', 4.5],
  ['changsha', 'guiyang', 'about 3–4 hours', 4],
  ['chongqing', 'guiyang', 'about 2–3 hours', 3],
  ['chengdu', 'guiyang', 'about 3–4 hours', 4],
  ['guilin', 'guiyang', 'about 2½–3 hours', 3],
  ['guiyang', 'guangzhou', 'about 4½–6 hours', 6],
  ['guiyang', 'kunming', 'about 2–3 hours', 3],
  ['kunming', 'dali', 'about 2–2½ hours', 2.5],
  ['kunming', 'lijiang', 'about 3–4 hours', 4],
  ['dali', 'lijiang', 'about 1½–2 hours', 2],
  ['harbin', 'shenyang', 'about 2–3 hours', 3],
  ['harbin', 'yanji', 'about 4–6 hours, check connections', 6],
  ['shenyang', 'yanji', 'about 4–5½ hours', 5.5],
  ['tianjin', 'qingdao', 'about 4–5½ hours', 5.5],
  ['tianjin', 'shenyang', 'about 3½–4½ hours', 4.5],
  ['xining', 'dunhuang', 'allow 7–9 hours, check connections', 9],
  ['xining', 'lhasa', 'about 21–22 hours by sleeper train', 22],
  ['guangzhou', 'macao', 'about 1½–2½ hours to Zhuhai, then the border', 2.5],
  ['hongkong', 'macao', 'about 1–2 hours by ferry or bridge bus', 2, ['Hong Kong Macau Ferry Terminal · 香港上環港澳碼頭', 'Macao Outer Harbour Ferry Terminal · 澳門外港客運碼頭']],
  ['dunhuang', 'urumqi', 'allow 8–11 hours with connections', 11],
];
const routes = new Map(corridors.map(route => [route[0] + ':' + route[1], route]));
const distant = new Set<CityId>(['urumqi', 'dunhuang', 'harbin', 'lijiang', 'sanya', 'lhasa', 'kashgar', 'taipei', 'yanji', 'xining', 'dali', 'kunming']);

type Segment={to:CityId;leaving:string;arriving:string;minutes:number};
type Connection={leaving:string;arriving:string;minutes:number;hubs:CityId[]};
const railFrom=new Map<CityId,Segment[]>();
const connections=new Map<string,Connection|null>();

export const defaultStation=(city:CityId)=>stations[city];
function station(city:CityId,other:CityId){
  return city==='beijing'&&['nanjing','suzhou','shanghai','hangzhou','xiamen'].includes(other)?beijingSouth:stations[city];
}

// Only listed rail legs are edges. Never build another change on top of an
// estimate, or treat the ferry, a border crossing or a flight as a rail hub.
function buildNetwork(){
  for(const [a,b,,hours,overrides] of corridors){
    if(a==='hongkong'&&b==='macao')continue;
    const start=overrides?.[0]??station(a,b),end=overrides?.[1]??station(b,a);
    const minutes=Math.round(hours*60);
    if(!railFrom.has(a))railFrom.set(a,[]);
    if(!railFrom.has(b))railFrom.set(b,[]);
    railFrom.get(a)!.push({to:b,leaving:start,arriving:end,minutes});
    railFrom.get(b)!.push({to:a,leaving:end,arriving:start,minutes});
  }
}

function via(from:CityId,to:CityId){
  if(from===to||flightOnly({from,to}))return;
  const key=from+':'+to;
  if(connections.has(key))return connections.get(key);
  if(!railFrom.size)buildNetwork();
  const best=shortestConnection(railFrom,from,to);
  connections.set(key,best);
  return best;
}

// Kept independent of the cache so both limits can be checked on a small network.
export function shortestConnection(network:ReadonlyMap<CityId,readonly Segment[]>,from:CityId,to:CityId):Connection|null{
  let best:Connection|null=null;
  function walk(city:CityId,path:CityId[],minutes:number,first?:string,last?:string){
    for(const edge of network.get(city)??[]){
      if(edge.to===from||path.includes(edge.to))continue;
      const change=!last?0:last===edge.leaving?60:120;
      const total=minutes+change+edge.minutes;
      if(total>480||best&&total>best.minutes)continue;
      if(edge.to===to){
        if(!best||total<best.minutes||path.length<best.hubs.length)
          best={leaving:first??edge.leaving,arriving:edge.arriving,minutes:total,hubs:path};
      }else if(path.length<2&&edge.to!=='macao'){
        walk(edge.to,[...path,edge.to],total,first??edge.leaving,edge.arriving);
      }
    }
  }
  walk(from,[],0);
  return best;
}

function connectionText(route:Connection,border:boolean){
  const hubs=route.hubs.map(id=>cities[id].name).join(' → ');
  return 'Est. '+durationText(route.minutes,false)+' · via '+hubs+
    (route.hubs.length===1?', one change':', two changes')+
    (border?' · Allow extra time at the Macao border':'');
}

export function train(from: CityId, to: CityId): Rail {
  const onward = routes.get(from + ':' + to);
  const corridor = onward ?? routes.get(to + ':' + from);
  const [x1, y1] = cityPoint(from);
  const [x2, y2] = cityPoint(to);
  // A map-distance check only selects a planning hint for unlisted connections.
  const far = Math.hypot(x1 - x2, y1 - y2) > 115 || distant.has(from) || distant.has(to);
  const compareFlights = corridor ? corridor[3] >= 9 && !(from === 'guilin' && to === 'zhangjiajie' || from === 'zhangjiajie' && to === 'guilin') : far;
  const overrides = corridor?.[4];
  const ferry = from === 'hongkong' && to === 'macao' || from === 'macao' && to === 'hongkong';
  const connection=corridor?undefined:via(from,to);
  return {
    from, to,
    leaving: overrides?.[onward ? 0 : 1] ?? connection?.leaving ?? station(from, to),
    arriving: overrides?.[onward ? 1 : 0] ?? connection?.arriving ?? station(to, from),
    estimate: flightOnly({ from, to }) ? 'about 1½–4 hours by air, plus airport time' : connection ? connectionText(connection,from==='macao'||to==='macao') : corridor?.[2] ?? (far ? 'allow a full travel day and check connections' : 'allow roughly 3–8 hours, including possible changes'),
    long: corridor ? corridor[3] >= 6 : connection ? connection.minutes>=360 : true,
    ...(compareFlights ? { compareFlights } : {}),
    ...(ferry ? { ferry } : {}),
  };
}

// Rank alternatives without presenting these weights as journey times.
export function connectionWeight(from: CityId, to: CityId) {
  const hours=corridorHours(from,to);
  if (hours!==undefined) return hours;
  const [x,y] = cityPoint(from);
  const [u,v] = cityPoint(to);
  return 9 + Math.min(10, Math.hypot(x-u,y-v)/25);
}

export function corridorHours(from: CityId, to: CityId) {
  const direct=routes.get(from + ':' + to)??routes.get(to + ':' + from);
  if(direct)return direct[3];
  const connection=via(from,to);
  return connection?connection.minutes/60:undefined;
}

// Taiwan has no rail link with the other guide cities.
export const flightOnly = (leg: Pick<Rail, 'from' | 'to'>) => leg.from === 'taipei' || leg.to === 'taipei';

export function isShortRail(from: CityId, to: CityId) {
  const corridor = routes.get(from + ':' + to) ?? routes.get(to + ':' + from);
  // These two direct routes start at 90 minutes. Budget the full range
  // when fitting visits. A connection via Zhuhai still needs the border leg.
  return !!corridor && (corridor[3] <= 2 || corridor[0]==='suzhou' && corridor[1]==='hangzhou' ||
    corridor[0]==='huangshan' && corridor[1]==='hangzhou');
}
