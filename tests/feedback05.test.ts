import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cities, cityIds, places, type CityId } from '../src/catalog';
import { stayLinks, stayUrl } from '../src/services';
import { diningGuide, diningSearch } from '../src/diningGuide';
import { imageSource } from '../src/imageSource';
import { entryRules } from '../src/entryRules';
import { suggestedTools } from '../src/discovery';
import { guides } from '../src/essentials';
import { buildTrip,defaultPreferences,templates } from '../src/planner';
import { previewRoute } from '../src/routeGuide';
import { estimateTrip,partyBreakdown } from '../src/estimate';
import { isTrip } from '../src/tripsStore';
import { tripCode } from '../src/transfer';
import zh from '../src/zh.json';

const start='2032-12-28',end='2033-01-02';
test('all city tiers carry area, class and dated occupancy separately from reference hotels',()=>{
 for(const id of cityIds){
   const city=cities[id],booking=new Set(),trip=new Set();
   for(const hotel of city.hotels){
     const links=stayLinks(id,hotel,start,end,3,2)!;
     booking.add(links.booking);trip.add(links.trip);
     const b=new URL(links.booking),t=new URL(links.trip);
     assert.equal(b.origin+b.pathname,'https://www.booking.com/searchresults.html');
     assert.equal(t.origin+t.pathname,'https://www.trip.com/hotels/list');
     const area=hotel.area+', '+city.name;
     assert.equal(b.searchParams.get('ss'),area);
     assert.equal(t.searchParams.get('searchWord'),area);
     assert.equal(new URL(links.example!).searchParams.get('ss'),hotel.example+', '+city.name);
     assert(!area.includes(hotel.example));
     assert.equal(b.searchParams.get('nflt'),{Value:'class=2;class=3',Comfort:'class=3;class=4',Premium:'class=4;class=5'}[hotel.tier!]);
     const n={Value:3,Comfort:4,Premium:5}[hotel.tier!];
     assert(t.searchParams.get('listFilters')!.includes('16~'+n+'*16*'+n));
     if(hotel.area==='Wangfujing')assert.match(t.searchParams.get('listFilters')!,/4189410/);
     for(const [key,val] of Object.entries({checkin:start,checkout:end,group_adults:'3',no_rooms:'2'}))
       assert.equal(b.searchParams.get(key),val);
     for(const [key,val] of Object.entries({checkin:'2032/12/28',checkout:'2033/01/02',adult:'3',crn:'2'}))
       assert.equal(t.searchParams.get(key),val);
   }
   assert.equal(booking.size,3);assert.equal(trip.size,3);
 }
});
test('large parties need explicit rooms and broad searches retain dates',()=>{
 for(const people of [9,20]){
   const links=stayLinks('beijing',undefined,start,end,people,Math.ceil(people/2))!;
   assert.equal(new URL(links.booking).searchParams.get('group_adults'),String(people));
   assert.equal(new URL(links.trip).searchParams.get('checkout'),'2033/01/02');
   assert(!links.trip.includes('listFilters')&&!links.booking.includes('nflt'));
 }
 assert.equal(stayLinks('beijing',undefined,end,start,3,2),undefined);
 assert.equal(stayUrl('',start,end,2,1),undefined);
 assert.equal(stayUrl('Beijing',start,end,21,11),undefined);
});
test('41 dining stops have addresses, estimates and native dish searches',()=>{
 assert.deepEqual(Object.keys(diningGuide).sort(),[...cityIds].sort());
 const ids=new Set();
 for(const id of cityIds){
   const spot=diningGuide[id];
   assert(spot.address.includes(spot.district)&&spot.address.includes(spot.zh));
   assert(spot.low>0&&spot.high>spot.low&&spot.dish&&spot.name);
   assert.equal(spot.currency,id==='hongkong'?'HKD':id==='macao'?'MOP':id==='taipei'?'TWD':'CNY');
   if(spot.id!==null)ids.add(spot.id);
   for(const dish of [spot.chinese,...cities[id].dishes!.map(d=>d.chinese),'鱼 & 面']){
     const url=new URL(diningSearch(id,dish).url);
     if(id==='hongkong'){
       assert.equal(url.origin+url.pathname,'https://www.openrice.com/en/hongkong/restaurants');
       assert.equal(url.searchParams.get('what'),dish);
     }else if(spot.id===null){
       // Without a Dianping city number, search a map that works in that place.
       assert.equal(url.origin,id==='macao'||id==='taipei'?'https://www.google.com':'https://uri.amap.com');
       assert.ok((url.searchParams.get('keyword')??url.searchParams.get('query'))?.endsWith(dish));
     }else{
       assert.equal(url.origin,'https://www.dianping.com');
       assert.equal(decodeURIComponent(url.pathname),'/search/keyword/'+spot.id+'/0_'+dish);
     }
   }
 }
 assert.equal(ids.size,17);
});
test('Metro image objects and native IDs pass through while remote URLs wrap once',()=>{
 const metro={uri:'/china-atlas/assets/lake.jpg',width:640,height:400};
 assert.equal(imageSource(metro),metro);
 assert.equal(imageSource(27),27);
 const uri='https://example.com/public/media/123';
 assert.deepEqual(imageSource(uri),{uri});
});
test('four borders have translated tourism and transit guidance and official HTTPS links',()=>{
 assert.deepEqual(entryRules.map(r=>r.name),['Mainland China','Hong Kong','Macao','Taiwan']);
 for(const [i,r] of entryRules.entries()){
   for(const link of [r.entry,r.transfer]){
     const url=new URL(link);
     assert.equal(url.protocol,'https:');
     assert(url.hostname.endsWith(['nia.gov.cn','immd.gov.hk','.gov.mo','boca.gov.tw'][i]!));
   }
   for(const key of [r.name,r.visit,r.transit,r.authority])assert(Object.hasOwn(zh,key),key);
 }
});
test('one payment and SIM result preserves the selected guide section and separate sources',()=>{
 for(const q of ['Alipay','支付','SIM','手机上网','eSIM and cash']){
   const matches=suggestedTools(q).filter(t=>t.label==='Payments & SIM');
   assert.equal(matches.length,1,q);
 }
 assert.equal(new Set(Object.values(guides).map(g=>g.url)).size,4);
 assert.equal(zh['Payments & SIM'],'支付与手机上网');
});
test('local price tiers, shared cars and meal ceilings are bounded',()=>{
 const get=(city:CityId,people=1)=>estimateTrip(buildTrip({...defaultPreferences(3,[city]),start,people}),places);
 const base=get('chongqing'),gz=get('guangzhou'),hk=get('hongkong');
 for(const key of ['hotel','food','local'] as const)assert(base[key][0]<gz[key][0]&&gz[key][0]<hk[key][0]);
 const pair=get('chongqing',2),large=get('chongqing',5);
 assert.deepEqual(pair.taxi,base.taxi);
 assert.equal(pair.transit[0],base.transit[0]*2);
 assert(pair.food[1]<2*base.food[1]);
 assert.equal(pair.saving,4);assert.equal(large.saving,12);
 assert.equal(large.taxi[1],base.taxi[1]*2);
 for(const n of [0,1] as const)assert.equal(large.total[n],large.shared[n]+large.personal[n]);
});
test('concession scenarios preserve full fares, private data and overrides',()=>{
 const trip=previewRoute(templates[0]!,places,{start,people:3}).trip;
 const normal=estimateTrip(trip,places);
 assert.equal(normal.adults,3);
 assert.deepEqual(partyBreakdown(1,{children:1,seniors:1}),{adults:0,children:1,seniors:0});
 const costs={children:1,seniors:1,intercity:0,tickets:0,other:0};
 const e=estimateTrip(trip,places,{costs});
 assert.equal(e.adults,1);
 for(const key of ['tickets','intercity'] as const){
   assert(e[key][0]<normal[key][0]);assert.equal(e[key][1],normal[key][1]);
 }
 assert.deepEqual(estimateTrip(trip,places,{costs:{...costs,children:0}}).intercity,normal.intercity);
 assert.deepEqual(estimateTrip(trip,places,{costs:{...costs,tickets:300}}).tickets,[300,300]);
 assert(isTrip({...trip,costs}));
 assert(!isTrip({...trip,costs:{...costs,children:3}}));
 assert(!isTrip({...trip,costs:{...costs,seniors:-1}}));
 assert.equal(tripCode({...trip,costs}),tripCode(trip));
});
