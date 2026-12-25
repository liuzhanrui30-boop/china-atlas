import type {City,CityId,Hotel,Place} from './catalogTypes';
import {chinaDate,nextDate} from './dateText';
import more from './moreCities.json';
import config from './publicConfig.json';

// Official and untracked links never enter a partner template. Preserve their
// original spelling, parameter order and escaping, including the two 12306 paths.
export const railLinks = {
  train: 'https://www.12306.cn/en/',
  help: 'https://www.12306.cn/en/faq.html?item=1',
  guide: 'https://www.12306.cn/en/index.html',
  taiwan: 'https://www.railway.gov.tw/tra-tip-web/tip/tip001/tip112/gobystation?lang=EN_US',
};

const tripHotelDestinations: Record<CityId, string> = {
  beijing: 'beijing-hotels-list-1', xian: 'xi-an-hotels-list-10', shanghai: 'shanghai-hotels-list-2', suzhou: 'suzhou-hotels-list-14', hangzhou: 'hangzhou-hotels-list-17',
  chengdu: 'chengdu-hotels-list-28', chongqing: 'chongqing-hotels-list-4', guilin: 'guilin-hotels-list-33', zhangjiajie: 'zhangjiajie-hotels-list-27', lijiang: 'lijiang-hotels-list-37',
  guangzhou: 'guangzhou-hotels-list-32', shenzhen: 'shenzhen-hotels-list-30', hongkong: 'hong-kong-hotels-list-58', nanjing: 'nanjing-hotels-list-12', xiamen: 'xiamen-hotels-list-25',
  harbin: 'harbin-hotels-list-5', dunhuang: 'dunhuang-hotels-list-11', urumqi: 'urumqi-hotels-list-39',
  ...more.trip,
};

export function tripCityId(city:CityId){
  return tripHotelDestinations[city].split('-').pop()!;
}

export function bookingSearch(destination: string) {
  return 'https://www.booking.com/searchresults.html?ss=' + encodeURIComponent(destination);
}

export function hotelSearch(city: CityId, name: string) {
  return {
    trip: 'https://www.trip.com/hotels/' + tripHotelDestinations[city] + '/',
    booking: bookingSearch(name),
  };
}

function realDate(date:string){
 if(!/^\d{4}-\d\d-\d\d$/.test(date))return false;
 try{return nextDate(date,0)===date}catch{return false}
}

function validStay(area:string,start:string,end:string,adults:number,rooms:number){
 return !!area.trim()&&realDate(start)&&realDate(end)&&start>=chinaDate()&&start<end
   &&Number.isInteger(adults)&&adults>=1&&adults<=20
   &&Number.isInteger(rooms)&&rooms>=Math.ceil(adults/2)&&rooms<=adults;
}

export function stayUrl(area:string,start:string,end:string,adults:number,roomInput?:number){
 // Large groups must specify the room split. Never fall back to an undated query.
 if(adults>8&&roomInput===undefined)return;
 const rooms=roomInput??Math.ceil(adults/2);
 if(!validStay(area,start,end,adults,rooms))return;
 return 'https://www.booking.com/searchresults.html?ss='+encodeURIComponent(area)+'&checkin='+start+'&checkout='+end+'&group_adults='+adults+'&no_rooms='+rooms+'&group_children=0';
}

// Trip.com emits these filters in shareable search URLs. Only use location IDs
// observed on the platform. Elsewhere, searchWord is a hint, not a boundary.
const wangfujing='50~50~4189410*50*39.9148241~116.4111919~Wangfujing~4189410~2';
const stars={Value:[2,3],Comfort:[3,4],Premium:[4,5]};
export function plainStayLinks({id:city,name}:Pick<City,'id'|'name'>,hotel:Hotel|undefined,start:string,end:string,adults:number,rooms:number){
 const tier=hotel?.tier;
 const area=hotel?.area;
 const query=area?area+', '+name:name;
 const booking=stayUrl(query,start,end,adults,rooms);
 if(!booking)return;
 const diamond=tier?{Value:3,Comfort:4,Premium:5}[tier]:undefined;
 const tripFilters=diamond?['16~'+diamond+'*16*'+diamond]:[];
 if(city==='beijing'&&area==='Wangfujing')tripFilters.push(wangfujing);
 const classes=tier?stars[tier]:[];
 const filters=classes.map(s=>'class='+s).join(';');
 const trip='https://www.trip.com/hotels/list?city='+tripCityId(city)+'&searchWord='+encodeURIComponent(query)
   +'&checkin='+start.replace(/-/g,'/')+'&checkout='+end.replace(/-/g,'/')+'&adult='+adults+'&crn='+rooms+'&children=0'
   +(tripFilters.length?'&listFilters='+encodeURIComponent(tripFilters.join(',')):'');
 return {query,booking:booking+(filters?'&nflt='+encodeURIComponent(filters):''),trip,diamond,classes,
   example:hotel?stayUrl(hotel.example+', '+name,start,end,adults,rooms):undefined};
}

type Provider = 'booking'|'trip';
type Screen = 'hotel'|'train'|'transfer'|'ticket';
type Programme = {
  webId?:string; iosId?:string; androidId?:string;
  samePriceConfirmed?:boolean; hotelTemplate?:string;
};
export type PartnerSettings = {
  booking?:Programme;
  trip?:Programme & {trainTemplate?:string;transferTemplate?:string;ticketTemplates?:Record<string,string>};
};
export type PartnerLink = {url:string;provider:Provider;screen:Screen;samePrice:boolean};

const hosts = {booking:'www.booking.com',trip:'www.trip.com'};

// Only complete query values may vary. No URL wrappers, user-supplied paths,
// arbitrary substitutions or general-purpose "tag this URL" API.
function build(provider:Provider,screen:Screen,programme:Programme|undefined,platform:string,
  template:string|undefined,fields:Record<string,string>,optional:Record<string,string>={}):PartnerLink|undefined {
  const id=platform==='web'?programme?.webId:platform==='ios'?programme?.iosId:platform==='android'?programme?.androidId:undefined;
  if(!id||typeof id!=='string'||!/^[\w.-]{1,128}$/.test(id)||!template||typeof template!=='string')return;
  const [path,query,extra]=template.split('?');
  const origin='https://'+hosts[provider]+'/';
  if(!path?.startsWith(origin)||!/^[-\w./]+$/.test(path.slice(origin.length))||path.includes('..')||
    !query||extra!==undefined)return;
  const required={id,...fields};
  const values:Record<string,string>={...required,screen,...optional};
  const used=new Set<string>(),keys=new Set<string>(),params=[];
  for(const part of query.split('&')){
    const match=/^([\w.-]+)=(?:\{(\w+)\}|([\w.-]+))$/.exec(part);
    if(!match||keys.has(match[1]!))return;
    const [,key,field]=match;
    keys.add(key!);
    if(!field){params.push(part);continue}
    if(!Object.hasOwn(values,field)||!values[field]||used.has(field))return;
    used.add(field);
    params.push(key+'='+encodeURIComponent(values[field]));
  }
  if(Object.keys(required).some(key=>!used.has(key)))return;
  return {url:path+'?'+params.join('&'),provider,screen,samePrice:programme?.samePriceConfirmed===true};
}

// The UI supplies catalogue names, never saved addresses, notes, station text,
// trip objects, account keys or Helper messages. Selection happens before this call.
export function partnerLinks(platform:string,settings:PartnerSettings=config.partners){
  const {booking,trip}=settings??{};
  const validDay=(date:string)=>realDate(date)&&date>=chinaDate();
  return {
    hasTransfers:!!trip?.transferTemplate,
    hasTrains:!!trip?.trainTemplate,
    hotel(place:string,checkin:string,checkout:string,guests:number,rooms:number,city?:CityId){
      if(!booking?.hotelTemplate&&!trip?.hotelTemplate)return;
      if(!validStay(place,checkin,checkout,guests,rooms))return;
      const fields={place,checkin,checkout,guests:String(guests),rooms:String(rooms)};
      // Stable choice of one search provider, independent of rates or user history.
      return build('booking','hotel',booking,platform,booking?.hotelTemplate,fields)
        ??build('trip','hotel',trip,platform,trip?.hotelTemplate,fields,city?{cityId:tripCityId(city)}:{});
    },
    ticket(place:Place,date:string){
      const templates=trip?.ticketTemplates;
      if(!templates||!Object.hasOwn(templates,place.id)||!place.url||place.free)return;
      // Some free museums have reservations and a legacy "Ticket" category.
      // A priced add-on alone must never turn free admission into a paid offer.
      const admission=place.ticketCny??'';
      if(/\b(?:free|included|complimentary)\b|no charge|免费/i.test(place.price+' '+admission)
        ||!/(?:[¥￥]|HK\$|NT\$|MOP)\s*[1-9]/.test(admission)||!validDay(date))return;
      return build('trip','ticket',trip,platform,templates[place.id],{date},{place:place.name});
    },
    train(from:string,to:string,date:string){
      if(!trip?.trainTemplate||!from||!to||from===to||!validDay(date))return;
      return build('trip','train',trip,platform,trip.trainTemplate,{from,to,date});
    },
    transfer(place:string,airport:string,date:string){
      if(!trip?.transferTemplate||!place||!/^[A-Z]{3}$/.test(airport)||!validDay(date))return;
      return build('trip','transfer',trip,platform,trip.transferTemplate,{place,airport,date});
    },
  };
}
