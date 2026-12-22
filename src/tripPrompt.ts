import { cities, cityIds, places, type CityId } from './catalog';
import { sightsInText, splitRequests } from './sightNames';
import {partyNote,partyQuestion,travelParty,type Party} from './requestRules';
import { regions } from './regions';
import { toChinese } from './language';
import {requestedStays,bookedBlocks,stayQuestion} from './stayRequest';
import {tripTiming,windowMessages} from './dateRequest';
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
  lijiang: /\b(?:lijiang|dali)\b|丽江|大理/iu,
  guangzhou: /\b(?:guangzhou|canton)\b|广州/iu,
  shenzhen: /\b(?:shenzhen|shum chun)\b|深圳/iu,
  hongkong: /\b(?:hong[\s-]?kong|hk|hksar)\b|香港/iu,
  nanjing: /\b(?:nanjing|nanking)\b|南京/iu,
  xiamen: /\b(?:xiamen|amoy|gulangyu)\b|厦门|鼓浪屿/iu,
  harbin: /\b(?:harbin|haerbin)\b|哈尔滨/iu,
  dunhuang: /\b(?:dunhuang|mogao)\b|敦煌|莫高窟/iu,
  urumqi: /(?<![a-z])(?:[uü]r[uü]mqi|urumchi|wulumuqi|xinjiang|kashgar|kashi)\b|乌鲁木齐|烏魯木齊|新疆|喀什/iu,
};

const overview = [...new Set(regions.flatMap(region => region.cities))]
  .filter(name => !cityIds.some(city => cities[city].name === name))
  .flatMap(name => [name, toChinese(name), ...(name === 'Macao' ? ['Macau'] : [])]
    .map(label => ({ name, match: new RegExp(/^[a-z]/i.test(label) ? '\\b' + label + '\\b' : label, 'iu') })));


export function parseTripPrompt(text: string): TripPromptResult {
  const { positive: query, negative } = splitRequests(text.normalize('NFKC'));
  const notes: string[] = [];
  const guide = overview.find(item => item.match.test(query))?.name;
  let issue = guide ? 'This destination has a guide only. Choose a supported city for a day-by-day plan.' : undefined;
  const excluded = [...new Set(negative.flatMap(part => sightsInText(part, places)))];
  if (negative.some(part => !sightsInText(part, places).length)) {
    issue = 'I could not verify every exclusion. List the cities you want and use specific sight names to skip.';
  }
  const matches = cityIds.flatMap(city => {
    const index = query.search(cityPatterns[city]);
    return index === -1 ? [] : [{ city, index }];
  }).sort((a, b) => a.index - b.index);
  const returnTo = query.match(/\breturn to\s+|\bround[\s-]?trip\s+from\s+|回到|返回|回(?=[\u3400-\u9fff])/iu);
  const returnCity = returnTo && cityIds.map(city => ({ city, index: query.slice(returnTo.index! + returnTo[0].length).search(cityPatterns[city]) }))
    .filter(({ index }) => index >= 0).sort((first, second) => first.index - second.index)[0]?.city;
  const named = new Set(matches.map(item => item.city));
  const requested = new Set(sightsInText(query, places));
  places.forEach(place => { if (requested.has(place.id)) named.add(place.city); });
  const selected = named.size ? [...named].slice(0, maxCities) : undefined;
  if (!selected && !issue && !/\b(?:classic|china|first[- ]timer)\b|中国|经典/iu.test(query)) {
    issue = 'Choose a guide city or try an example to get started.';
  }
  if (named.size > maxCities) issue = 'Choose up to 6 cities.';
  if (selected && returnCity && !selected.includes(returnCity)) selected.splice(-1, 1, returnCity);
  if (!selected) notes.push('The classic route is selected. Name any of the 18 guide cities to customize it.');
  if (matches.length > maxCities) notes.push('A trip can include up to 6 cities. Some destinations were left out.');
  const dates=tripTiming(text);
  const preferences = defaultPreferences(dates.length??7, selected);
  const {party,ambiguous}=travelParty(text);
  if(ambiguous)issue=partyQuestion;
  if(party){
    if(party.people<1||party.people>20)issue='Choose between 1 and 20 travelers.';
    else preferences.people=party.people;
    if(party.children||party.seniors)notes.push(partyNote);
  }
  if (excluded.length) preferences.excluded = excluded;
  const request=requestedStays(dates.rest);
  const loop=request.stays.length>1&&request.stays[0]!.city===request.stays.at(-1)!.city;
  const roundTrip = !!returnCity||loop || /\bround[\s-]?trip\b|往返|环线/iu.test(query);
  if (roundTrip) {
    if (returnCity) preferences.arrival = returnCity;
    preferences.departure = preferences.arrival;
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
  const minimum = minimumTripDays(preferences);
  if(blocks&&(blocks.days<minimum||blocks.days>30))issue=windowMessages.fit;
  const adjustedDays = Math.min(30, Math.max(minimum, preferences.days));
  if (adjustedDays !== preferences.days) notes.push('The duration was adjusted to fit this route and the 30-day limit.');
  preferences.days = adjustedDays;
  preferences.pace = /\b(relaxed|slow|easy|leisurely)\b|轻松|休闲|慢节奏/iu.test(query) ? 'Relaxed'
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
  }
  const summary = tripRoute(preferences).map(city => cities[city].name).join(' → ');
  return { preferences, summary, notes, issue, guide, party };
}
