import { cities, cityIds, type CityId } from './catalog';
import {findRoute,routeAliases} from './routeLookup';
import { normalize, placesFor, sightsInText, splitRequests } from './sightNames';
import {partyNote,partyQuestion,travelParty,type Party} from './requestRules';
import { regions } from './regions';
import { toChinese } from './language';
import {daysAsNights,requestedStays,bookedBlocks,stayQuestion} from './stayRequest';
import {looseTiming,windowMessages} from './dateRequest';
import {endpoints,findTheme,paceOnly,regionsNamed,wantsGentle} from './tripIntent';
import {corridorHours,isShortRail} from './rail';
export {requestedDays} from './dateRequest';
import { defaultPreferences, maxCities, minimumTripDays, tripRoute, type Preferences } from './planner';

export type TripPromptResult = { preferences: Preferences; summary: string; notes: string[]; party?: Party; issue?: string; guide?: string };

const cityPatterns: Record<CityId, RegExp> = {
  beijing: /\b(?:beijing|peking|forbidden city|mutianyu|great wall)\b|北京|故宫|长城/iu,
  xian: /\b(?:xi[\s'’\-]?an|terra\s?cotta)\b|西安|兵马俑/iu,
  shanghai: /\bshanghai\b|上海/iu,
  suzhou: /\bsuzhou\b|苏州/iu,
  hangzhou: /\b(?:hangzhou|west lake)\b|杭州|西湖/iu,
  chengdu: /\b(?:chengdu|pandas?)\b|成都|熊猫/iu,
  chongqing: /\b(?:chongqing|chungking)\b|重庆/iu,
  guilin: /\b(?:guilin|yangshuo)\b|桂林|阳朔/iu,
  zhangjiajie: /\b(?:zhangjiajie|wulingyuan|avatar)\b|张家界|武陵源|阿凡达/iu,
  lijiang: /\blijiang\b|丽江/iu,
  guangzhou: /\b(?:guangzhou|canton)\b|广州/iu,
  shenzhen: /\b(?:shenzhen|shum chun)\b|深圳/iu,
  hongkong: /\b(?:hong[\s-]?kong|hk|hksar)\b|香港/iu,
  nanjing: /\b(?:nanjing|nanking)\b|南京/iu,
  xiamen: /\b(?:xiamen|amoy|gulangyu)\b|厦门|鼓浪屿/iu,
  harbin: /\b(?:harbin|haerbin)\b|哈尔滨/iu,
  dunhuang: /\b(?:dunhuang|mogao)\b|敦煌|莫高窟/iu,
  urumqi: /(?<![a-z])(?:[uü]r[uü]mqi|urumchi|wulumuqi)\b|乌鲁木齐|烏魯木齊/iu,
  tianjin: /\b(?:tianjin|tientsin)\b|天津/iu,
  qingdao: /\b(?:qingdao|tsingtao)\b|青岛/iu,
  chengde: /\bchengde\b|承德/iu,
  datong: /\b(?:datong|yungang)\b|大同|云冈/iu,
  pingyao: /\bpingyao\b|平遥/iu,
  hohhot: /\b(?:hohhot|huhhot|huhehaote)\b|呼和浩特/iu,
  luoyang: /\b(?:luoyang|longmen|shaolin)\b|洛阳|龙门石窟|少林/iu,
  wuhan: /\bwuhan\b|武汉/iu,
  huangshan: /\b(?:huang\s?shan|yellow mountains?|hongcun)\b|黄山|宏村/iu,
  jingdezhen: /\b(?:jingdezhen|wuyuan)\b|景德镇|婺源/iu,
  changsha: /\bchangsha\b|长沙/iu,
  guiyang: /\b(?:guiyang|huangguoshu)\b|贵阳|黄果树/iu,
  kunming: /\bkunming\b|昆明/iu,
  dali: /\b(?:dali|erhai)\b|大理|洱海/iu,
  sanya: /\bsanya\b|三亚/iu,
  shenyang: /\b(?:shenyang|mukden)\b|沈阳/iu,
  yanji: /\b(?:yanji|changbai(?:shan)?)\b|延吉|长白山/iu,
  yinchuan: /\byinchuan\b|银川/iu,
  xining: /\b(?:xining|qinghai lake)\b|西宁|青海湖/iu,
  lhasa: /\b(?:lhasa|potala)\b|拉萨|布达拉/iu,
  kashgar: /\b(?:kashgar|kashi)\b|喀什/iu,
  macao: /\bmaca[uo]\b|澳门|澳門/iu,
  taipei: /\btaipei\b|台北|臺北/iu,
};

export const citiesNamed = (text: string) => cityIds.filter(id => cityPatterns[id].test(text));

const overview = [...new Set(regions.flatMap(region => region.cities))]
  .filter(name => !cityIds.some(city => cities[city].name === name))
  .flatMap(name => [name, toChinese(name), ...(name === 'Macao' ? ['Macau'] : [])]
    .map(label => ({ name, match: new RegExp(/^[a-z]/i.test(label) ? '\\b' + label + '\\b' : label, 'iu') })));


export function parseTripPrompt(raw: string): TripPromptResult {
  const text = daysAsNights(raw) ?? raw;
  const { positive: query, negative } = splitRequests(text.normalize('NFKC'));
  const notes: string[] = [];
  let guide = overview.find(item => item.match.test(query))?.name;
  let issue: string | undefined;
  const sights = placesFor(cityPatterns.lijiang.test(text) && !cityPatterns.dali.test(text));
  const excluded = [...new Set(negative.flatMap(part => sightsInText(part, sights)))];
  if (negative.some(part => !sightsInText(part, sights).length && !paceOnly(part))) {
    issue = 'Some exclusions are unclear. Name the cities to visit and sights to skip.';
  }
  const matches = cityIds.flatMap(city => {
    const index = query.search(cityPatterns[city]);
    return index === -1 ? [] : [{ city, index }];
  }).sort((a, b) => a.index - b.index);
  const returnTo = query.match(/\breturn to\s+|\bround[\s-]?trip\s+from\s+|回到|返回|回(?=[\u3400-\u9fff])/iu);
  const returnCity = returnTo && cityIds.map(city => ({ city, index: query.slice(returnTo.index! + returnTo[0].length).search(cityPatterns[city]) }))
    .filter(({ index }) => index >= 0).sort((first, second) => first.index - second.index)[0]?.city;
  const named = new Set(matches.map(item => item.city));
  const requested = new Set(sightsInText(query, sights));
  sights.forEach(place => { if (requested.has(place.id)) named.add(place.city); });
  // In “four days with a day trip”, only the first phrase is the duration.
  const withoutOuting=text.replace(/\ba day trip\b|一日游/giu,' ');
  const timing=looseTiming(withoutOuting);
  const dates=withoutOuting!==text&&timing.length===undefined?looseTiming(text):timing;
  const length = dates.length ?? 7;
  // Provinces and smaller towns map to the guide cities that cover them.
  const mentioned = regionsNamed(query);
  const areas = mentioned.filter(area => !area.cities.some(city => named.has(city)));
  for (const area of mentioned) if (area.town && named.size && !areas.includes(area)) notes.push(area.label[0] + ' has a short guide only. Add it as a day trip or a note on a free day.');
  function suggestedCities(options:readonly CityId[],one=false){
    const chosen:CityId[]=[];
    for(const city of options){
      const route=[...new Set([...named,...chosen,city])];
      if(chosen.length&&(one||route.length>maxCities||minimumTripDays(defaultPreferences(length,route))>length))break;
      chosen.push(city);
    }
    return chosen;
  }
  if (named.size || areas.length > 1) {
    const order = new Map(matches.map(item => [item.city, item.index]));
    for (const area of areas) {
      const chosen=suggestedCities(area.cities,!!area.town);
      chosen.forEach((city, i) => { named.add(city); order.set(city, area.index + i / 10); });
      const label = area.label[0], list = chosen.map(city => cities[city].name).join(', ');
      notes.push(area.town ? label + ' has a short guide only. Base city: ' + list : label + ' · ' + list);
    }
    if (areas.length) {
      const sorted = [...named].sort((a, b) => (order.get(a) ?? 1e6) - (order.get(b) ?? 1e6));
      named.clear(); sorted.forEach(city => named.add(city));
    }
    guide = undefined;
  }
  if (guide) issue = 'This destination has a guide only. Choose a supported city for a day-by-day plan.';
  let sample:ReturnType<typeof findRoute>;
  if (!named.size && !guide) {
    const classic=findRoute('classic-china');
    const key=normalize(query);
    const classicRequest=classic&&[classic.name,toChinese(classic.name),...routeAliases(classic)].some(name=>key.includes(normalize(name)));
    const theme = areas.length ? undefined : findTheme(query);
    const area = areas[0]?.cities;
    if (area) suggestedCities(area).forEach(city => named.add(city));
    else if (classicRequest) {sample=classic;classic.cities.forEach(city=>named.add(city))}
    else if (theme && dates.length !== undefined) {
      const count = Math.min(3, Math.max(1, Math.floor((length - 1) / 3)));
      const [first, ...rest] = theme.picks.map(pick => pick.city);
      const near = rest.filter(city => (corridorHours(first!, city) ?? 99) <= 7);
      [first!, ...near].slice(0, count).forEach(city => named.add(city));
      notes.push('You did not name a city, so I chose places that match your interests.');
    }
  }
  const selected = named.size ? [...named].slice(0, maxCities) : undefined;
  if (!selected && !issue) issue = 'Which city would you like to visit?';
  if (named.size > maxCities) issue = 'Choose up to 6 cities.';
  if (selected && returnCity && !selected.includes(returnCity)) selected.splice(-1, 1, returnCity);
  if (matches.length > maxCities) notes.push('A trip can include up to 6 cities. Some destinations were left out.');
  const preferences = defaultPreferences(dates.length??sample?.days??7, selected);
  const {party,ambiguous}=travelParty(text);
  if(ambiguous)issue=partyQuestion;
  if(party){
    if(party.people<1||party.people>20)issue='Choose between 1 and 20 travellers.';
    else preferences.people=party.people;
    if(party.children||party.seniors)notes.push(partyNote);
  }
  if (excluded.length) preferences.excluded = excluded;
  const ends = endpoints(query, cityPatterns, preferences.cities);
  const request=requestedStays(dates.rest);
  const loop=request.stays.length>1&&request.stays[0]!.city===request.stays.at(-1)!.city;
  const roundTrip = !!returnCity||loop || /\bround[\s-]?trip\b|往返|环线/iu.test(query);
  if (roundTrip) {
    if (returnCity) preferences.arrival = returnCity;
    preferences.departure = preferences.arrival;
  }
  if (!roundTrip) {
    if (ends.arrival && ends.arrival !== ends.departure) preferences.arrival = ends.arrival;
    if (ends.departure && ends.departure !== preferences.arrival) preferences.departure = ends.departure;
    // A single named end leaves the other at the far side of the list.
    if (preferences.arrival === preferences.departure && preferences.cities.length > 1) {
      const others = preferences.cities.filter(city => city !== preferences.arrival);
      if (ends.departure && !ends.arrival) preferences.arrival = others[0]!;
      else preferences.departure = others.at(-1)!;
    }
  }
  const outing=/\b(?:a day trip|same[ -]day return)\b|一日游|当天往返|当日往返/iu.test(query);
  if(outing&&preferences.cities.length===2&&!request.stays.length){
    const [first,second]=preferences.cities;
    if(isShortRail(first!,second!)&&(!ends.departure||ends.departure===preferences.arrival)){
      if(preferences.days<3)issue=windowMessages.fit;
      else {preferences.dayTrip=true;preferences.departure=preferences.arrival}
    }else issue=windowMessages.fit;
  }
  const blocks=bookedBlocks(request.stays,tripRoute(preferences));
  if(request.ambiguous||request.stays.length&&!blocks)issue=stayQuestion;
  if(blocks){
    if(dates.length!==undefined&&dates.length!==blocks.days)issue=windowMessages.end;
    else{
      preferences.days=blocks.days;
      preferences.allocation=blocks.allocation;
      if(preferences.cities.length>1&&request.stays.some(s=>s.nights===1))notes.push('A one-night stop leaves little sightseeing time. Check the arrival and onward train before booking.');
    }
  }
  if(sample?.split&&!blocks&&!roundTrip&&preferences.days===sample.days&&preferences.arrival===sample.cities[0]&&preferences.departure===sample.cities.at(-1))
    preferences.allocation=[...sample.split];
  const minimum = minimumTripDays(preferences);
  if(blocks&&(blocks.days<minimum||blocks.days>30))issue=windowMessages.fit;
  const adjustedDays = Math.min(30, Math.max(minimum, preferences.days));
  if (adjustedDays !== preferences.days) notes.push('The duration was adjusted to fit this route and the 30-day limit.');
  preferences.days = adjustedDays;
  preferences.pace = wantsGentle(text, negative) || /\b(relaxed|slow|easy|leisurely)\b|轻松|休闲|慢节奏/iu.test(query) ? 'Relaxed'
    : /\b(full|fast|packed|busy)\b|紧凑|特种兵/iu.test(query) ? 'Full' : 'Balanced';
  preferences.budget = /\b(luxury|premium|splurge)\b|豪华|高端|奢华/iu.test(query) ? 'Premium'
    : /\b(value|cheap|budget|affordable|economy)\b|省钱|经济|低预算|穷游/iu.test(query) ? 'Value' : 'Comfort';
  const interests: [Preferences['interests'][number], RegExp][] = [
    ['History', /\b(history|historic|historical|museum|museums|culture)\b|历史|博物馆|古迹|文化/iu],
    ['Food', /\b(food|foodie|dining|cuisine)\b|美食|小吃|餐厅/iu],
    ['Nature', /\b(nature|mountains|hiking|parks|gardens)\b|自然|徒步|山水|园林/iu],
    ['Modern city', /\b(modern|skyline|architecture|shopping)\b|现代|天际线|建筑|购物/iu],
  ];
  const found = interests.filter(([, pattern]) => pattern.test(query)).map(([interest]) => interest);
  if (found.length) preferences.interests = found;
  if(dates.issue)issue=windowMessages[dates.issue];
  else if(dates.start){
    if(dates.length!==undefined&&adjustedDays!==dates.length)issue=windowMessages.fit;
    preferences.start=dates.start;
    if(dates.inferred)notes.push(windowMessages.inferred);
    if(dates.about)notes.push(windowMessages.about);
  }
  const summary = selected ? tripRoute(preferences).map(city => cities[city].name).join(' → ') : '';
  return { preferences, summary, notes, issue, guide, party };
}
