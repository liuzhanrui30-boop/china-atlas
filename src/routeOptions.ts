import type { CityId } from './catalogTypes';
import { tripRoute, type Preferences } from './planner';
import { train, connectionWeight } from './rail';

// Order is a suggestion. Never change airports, remove a stop or apply it without a tap.
export function connectionProfile(route: readonly CityId[]) {
  return route.slice(1).reduce((acc,to,i)=>{
    const from = route[i]!;
    const {long} = train(from,to);
    return {long:acc.long+Number(long), score: acc.score + connectionWeight(from,to)};
  },{long:0,score:0});
}
export function easierOrder(pref: Preferences) {
  const order = tripRoute(pref);
  if (order.length < 4 || order.length>7) return;
  let best = order;
  const current = connectionProfile(order);
  let quality = current;
  function permute(middle: CityId[], rest: CityId[]) {
    if (rest.length) {
      rest.forEach((id,i)=>permute([...middle,id], rest.filter((_,j)=>j!==i)));
      return;
    }
    const route = [pref.arrival,...middle,pref.departure];
    const candidate = connectionProfile(route);
    if (candidate.long < quality.long || (candidate.long===quality.long && candidate.score < quality.score)) {
      best = route;
      quality = candidate;
    }
  }
  permute([],order.slice(1,-1));
  if (best === order || (quality.long === current.long && current.score-quality.score < 1)) return;
  return {cities:[...new Set(best)],route:best, fewerLong:current.long-quality.long};
}
