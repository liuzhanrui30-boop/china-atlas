import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {compileFunction} from 'node:vm';
import ts from 'typescript';
import React from 'react';
import {cities,cityIds,places,hotelSearch,hotelWebsite,sources} from '../src/catalog.ts';
import {knowHow} from '../src/knowHow.ts';
import {stayLinks,stayUrl,pairing} from '../src/services.ts';
import {defaultRegionPlan,regionalIds,regionalGuide,trainsFor} from '../src/regionPlan.ts';
import {availableStopsForDay,buildTrip,defaultPreferences,train,tripTasks} from '../src/planner.ts';
import {hotelStays,hotelFor} from '../src/overnights.ts';
import {guide} from '../server/knowledge.mjs';
import {partnerLinks} from '../src/partnerLinks.ts';
import {bookingPolicy} from '../src/partnerPolicy.js';
import {testPartners,testPartnerScript} from './partner-fixture.mjs';

const config=createRequire(import.meta.url)('../src/publicConfig.json');
const start='2040-02-29',end='2040-03-03';
const sight=id=>places.find(p=>p.id===id);
const panda=sight('panda-base');
const queries=links=>[
  links.hotel('Wangfujing, Beijing',start,end,3,2,'beijing'),
  links.ticket(panda,start),links.train('Beijing','Xi’an',start),links.transfer('Beijing','PEK',start),
];

test('untracked booking and source URLs are byte-identical to 76f2cf9',()=>{
  const urls=[sources.train,sources.railHelp];
  for(const city of cityIds){
    const {name,hotels}=cities[city],h=hotelSearch(city,name);
    urls.push(h.booking,h.trip);
    for(const hotel of [...hotels,undefined]){
      const links=stayLinks(city,hotel,start,end,3,2);
      urls.push(links.booking,links.trip);
      if(hotel)urls.push(hotel.url,links.example);
    }
  }
  for(const r of regionalIds){
    const {data,region}=regionalGuide(r);
    urls.push(data.reference.url);
    const rail=trainsFor(r);
    if(rail)urls.push(rail);
    for(const base of data.bases)urls.push(stayUrl(base.en+', '+region.name,start,end,3,2));
  }
  urls.push(...places.filter(p=>!p.outing).map(p=>p.url));
  const official=places.filter(p=>p.outing).flatMap(p=>[p.url,...(p.outing.links??[]).map(s=>s.url)]);
  assert.equal(official.length,40);
  assert.equal(createHash('sha256').update(JSON.stringify(official)).digest('hex'),
    'f963c3ea1de53f0b569c9d15f31c4b9cde1e969d3ee955017c61ba83717c895a');
  assert.equal(urls.length,1054);
  assert.equal(createHash('sha256').update(JSON.stringify(urls)).digest('hex'),
    '13e5d01c1aeaa9ac88c84f1d4030e9d344d3bab980b718b7a1314f8059466aaa');
  assert.equal(knowHow.trains.links[0][2],'https://www.12306.cn/en/index.html');
  assert.equal(hotelWebsite('beijing','Novotel Beijing Peace'),'https://all.accor.com/hotel/0572/index.en.shtml');
  assert.equal(hotelWebsite('beijing','The Peninsula Beijing'),undefined);
});

test('empty settings, an unapproved platform, a missing template or an empty ID keep all offers off',()=>{
  for(const platform of ['web','ios','android']){
    for(const settings of [{},config.partners,{trip:{[platform+'Id']:'id'},booking:{[platform+'Id']:'id'}},
      ...['','  ','bad&id=other'].map(id=>({booking:{...testPartners.booking,[platform+'Id']:id},trip:{...testPartners.trip,[platform+'Id']:id}}))])
      assert.deepEqual(queries(partnerLinks(platform,settings)),Array(4).fill(undefined));
  }
  assert.deepEqual(queries(partnerLinks('unknown',testPartners)),Array(4).fill(undefined));
  assert.equal(bookingPolicy(false,'web'),undefined);
  assert.equal(bookingPolicy(false,'ios',{trip:{...testPartners.trip,iosId:''}}),undefined);
});

test('searches encode only visible fields, the correct platform and provider ID, and a fixed screen value',()=>{
  for(const platform of ['web','ios','android']){
    const links=partnerLinks(platform,testPartners);
    const [hotel,ticket,rail,transfer]=queries(links);
    const ref='trip-'+platform+'-test';
    for(const [item,path,params] of [
      [hotel,'www.booking.com/searchresults.html',{ss:'Wangfujing, Beijing',checkin:start,checkout:end,group_adults:'3',no_rooms:'2',group_children:'0',aid:'booking-'+platform+'-test',label:'hotel'}],
      [ticket,'www.trip.com/tickets/panda-base',{sight:panda.name,date:start,ref,source:'ticket'}],
      [rail,'www.trip.com/trains/test',{from:'Beijing',to:'Xi’an',date:start,ref,source:'train'}],
      [transfer,'www.trip.com/transfer/test',{city:'Beijing',airport:'PEK',date:start,ref,source:'transfer'}],
    ]){
      const url=new URL(item.url);
      assert.equal(url.origin+url.pathname,'https://'+path);
      assert.deepEqual(Object.fromEntries(url.searchParams),params);
      assert.equal(url.searchParams.size,Object.keys(params).length);
      assert.equal(item.samePrice,item.provider==='booking');
    }
    const area='北京 & Xi’an + 50% # / ?a=b';
    const other=partnerLinks(platform,{trip:testPartners.trip}).hotel(area,start,end,3,2,'xian');
    assert.deepEqual(Object.fromEntries(new URL(other.url).searchParams),{
      city:'10',searchWord:area,checkin:start,checkout:end,adult:'3',crn:'2',ref,source:'hotel',
    });
    assert.equal(other.samePrice,false);
    assert.equal(links.train('Xi’an','Beijing',end).screen,rail.screen);
  }
});

test('wrong hosts, unsafe substitutions, ambiguous dates and incomplete searches fail closed',()=>{
  const {trainTemplate}=testPartners.trip;
  for(const value of ['http://www.trip.com/test','https://www.trip.com.evil.example/test','https://www.trip.com@evil.example/test',
    'https://www.booking.com/test','https://www.trip.com:99/test','https://user@www.trip.com/test','https://www.trip.com/../path']){
    const train=partnerLinks('web',{trip:{webId:'a',trainTemplate:value+'?'+trainTemplate.split('?')[1]}});
    assert.equal(train.train('A','B',start),undefined);
  }
  for(const template of [trainTemplate.replace('{id}','fixed'),trainTemplate.replace('{date}','today'),
    trainTemplate.replace('{to}','{from}'),trainTemplate+'#secret',trainTemplate+'&who={userId}',trainTemplate+'&account={account}',
    trainTemplate+'&detail={trip}',trainTemplate+'&again={date}',trainTemplate+'&ref=other',trainTemplate+'&next=https://elsewhere.example']){
    assert.equal(partnerLinks('web',{trip:{webId:'a',trainTemplate:template}}).train('A','B',start),undefined);
  }
  const links=partnerLinks('web',testPartners);
  for(const date of ['2020-05-15','2040-02-30','2040-13-01','2040-3-2','2040-03-03&private=yes']){
    assert.equal(links.ticket(panda,date),undefined);
    assert.equal(links.transfer('Beijing','PKX',date),undefined);
    assert.equal(links.train('A','B',date),undefined);
    assert.equal(links.hotel('A',date,end,1,1),undefined);
  }
  assert.equal(links.transfer('Beijing','PEK T2',start),undefined);
  assert.equal(links.train('A','A',start),undefined);
  for(const args of [[' ',start,end,1,1],['A',start,start,2,1],['A',start,end,3,1],['A',start,end,2,3],['A',start,end,21,12]])
    assert.equal(links.hotel(...args),undefined);
});

test('a ticket needs a specific approved product, paid admission and a visible source, even at museums requiring reservations',()=>{
  const ticket=partnerLinks('web',testPartners).ticket;
  assert.ok(ticket(panda,start));
  assert.equal(ticket(sight('army'),start),undefined);
  for(const id of ['west-lake','sh-museum','shaanxi-museum'])assert.equal(ticket(sight(id),start),undefined,id);
  for(const change of [{free:true},{url:''},{ticketCny:'Free, exhibition ¥40'},{ticketCny:'Included in pass'},{ticketCny:'Check with venue'},{ticketCny:'¥0'}])
    assert.equal(ticket({...panda,...change},start),undefined);
});

test('switching partners on changes links only, leaving hotel, area, sight and Helper results in the same order',async t=>{
  const initial=structuredClone(config.partners);
  t.after(()=>Object.assign(config.partners,initial));
  const rank=async()=>{
    const trip=buildTrip({...defaultPreferences(9,['beijing','xian','chengdu']),start});
    return {
      areas:cityIds.map(id=>cities[id].hotels.map(h=>[h.area,h.tier,h.example])),
      stays:hotelStays(trip).map(base=>hotelFor(trip,base)),
      stops:trip.days.map(d=>d.stops),
      choices:trip.days.map((d,i)=>availableStopsForDay(trip,i,places).map(p=>p.id)),
      nearby:places.map(p=>pairing(p,places).map(q=>q.id)),
      tasks:tripTasks(trip),helper:await Promise.all(['beijing','chengdu','trains'].map(topic=>guide({topic,date:start},'en'))),
    };
  };
  const before=await rank();
  assert.ok(queries(partnerLinks('web')).every(x=>!x));
  Object.assign(config.partners,testPartners);
  assert.ok(queries(partnerLinks('web')).every(Boolean));
  const after=await rank();
  assert.deepEqual(after,before);
  assert.doesNotMatch(JSON.stringify(after),/trip-web-test|booking-web-test/);
});

function screen(file,bindings){
  const url=new URL('../src/'+file,import.meta.url),local=createRequire(url),result={};
  const {outputText}=ts.transpileModule(readFileSync(url,'utf8'),{fileName:file,compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,
  }});
  compileFunction(outputText,['exports','require','fetch'])(result,
    id=>Object.hasOwn(bindings,id)?bindings[id]:local(id),()=>assert.fail('Unexpected request'));
  return result;
}

const elements=node=>Array.isArray(node)?node.flatMap(elements):React.isValidElement(node)?[node,...elements(node.props.children)]:[];
const content=node=>Array.isArray(node)?node.map(content).join(''):React.isValidElement(node)?content(node.props.children):node??'';

test('all four controls disclose in both languages, charge wording is opt-in and navigation happens only on press',()=>{
  for(const lang of ['en','zh']){
    const opened=[],openUrl=url=>opened.push(url),zh=lang==='zh';
    const bindings={
      'react-native':{Platform:{OS:'ios'},View:'View'},
      './language':{useLanguage:()=>lang,useTranslate:()=>s=>s},
      './ui':{Button:'Button',T:'Text',common:{}},
      './partnerLinks':{partnerLinks:platform=>partnerLinks(platform,testPartners)},
    };
    const buttons=screen('PartnerButton.tsx',bindings);
    for(const link of queries(buttons.partners)){
      const view=buttons.PartnerButton({link,openUrl});
      const [button,notice]=view.props.children;
      assert.equal(button.type,'Button');
      assert.match(content(button),zh?/在 .+ 查/:/ on .+\.com$/);
      assert.equal(content(notice),(zh?'China Atlas 可能会获得佣金。':'China Atlas may earn a commission.')+
        (link.provider==='booking'?zh?'你支付的价格不变。':' Your price stays the same.':''));
      assert.deepEqual(opened,[]);
      button.props.onPress();
      assert.deepEqual(opened.splice(0),[link.url]);
    }
    assert.equal(buttons.PartnerButton({openUrl}),null);
    for(const pair of [['taipei','shanghai'],['macao','hongkong'],['guangzhou','macao']])
      assert.equal(buttons.TrainPartner({leg:train(...pair),date:start,openUrl}),null);
    const settings={trip:{...testPartners.trip,samePriceConfirmed:'true'}};
    assert.equal(partnerLinks('web',settings).ticket(panda,start).samePrice,false);
    settings.trip.samePriceConfirmed=true;
    assert.equal(partnerLinks('web',settings).ticket(panda,start).samePrice,true);

    let wide=false;
    const {StaySearch}=screen('StaySearch.tsx',{...bindings,'./PartnerButton':buttons,
      react:{useState:()=>[wide,next=>{wide=next}]}});
    const props={city:'beijing',hotel:cities.beijing.hotels[1],start,end,guests:3,rooms:2,openUrl};
    const controls=()=>elements(StaySearch(props)).filter(n=>n.type==='Button'||n.type===buttons.PartnerButton);
    const row=controls();
    assert.equal(row.filter(item=>item.type===buttons.PartnerButton).length,1);
    assert.equal(row[0].props.children,zh?'Novotel Beijing Peace 官网':'Novotel Beijing Peace website');
    assert.equal(row[1].props.children,'Trip.com');
    assert.equal(row[2].type,buttons.PartnerButton);
    assert.deepEqual(opened,[]);
    for(const i of [0,1,4])row[i].props.onPress();
    assert.equal(opened[0],hotelWebsite('beijing',props.hotel.example));
    assert.equal(opened[1],stayLinks('beijing',props.hotel,start,end,3,2).trip);
    assert.equal(new URL(opened[2]).searchParams.get('ss'),'Novotel Beijing Peace, Beijing');
    assert.doesNotMatch(opened.join(' '),/ios-test/);
    row[3].props.onPress();
    const citywide=controls().find(n=>n.type===buttons.PartnerButton);
    assert.equal(new URL(citywide.props.link.url).searchParams.get('ss'),'Beijing');
  }
});

test('Terms and Privacy include bilingual booking notices only for enabled platforms',async t=>{
  const initial=structuredClone(config.partners);
  t.after(()=>Object.assign(config.partners,initial));
  Object.assign(config.partners,{trip:{...testPartners.trip,webId:'',androidId:''}});
  const {buildHelp}=await import('../deploy/store-pages.mjs');
  const output='dist/g1/partner-policy';
  buildHelp(output);
  for(const zh of [false,true]){
    assert.equal(bookingPolicy(zh,'web'),undefined);
    const {privacy,terms}=bookingPolicy(zh,'ios');
    for(const text of [privacy,terms]){
      assert.match(text,zh?/China Atlas 可能会获得佣金。/:/China Atlas may earn a commission/);
      assert.doesNotMatch(text,/price stays|价格不变|ios-test/);
    }
    const html=readFileSync(output+'/privacy/'+(zh?'zh/':'')+'index.html','utf8');
    assert.ok(html.includes(privacy));
    assert.doesNotMatch(html,/trip-ios-test|www\.trip\.com/);
  }
});

test('browser fixtures replace an empty Metro config in memory only',()=>{
  const raw=JSON.stringify(config);
  for(const source of [raw,raw.replace(/"(\w+)":/g,'$1:').replaceAll('false','!1')]){
    const modified=testPartnerScript(source);
    assert.ok(modified.includes(JSON.stringify(testPartners)));
    assert.equal(testPartnerScript(modified),modified);
  }
  assert.equal(testPartnerScript('a.ticketTemplates[b]'),'a.ticketTemplates[b]');
});

test('airport and regional searches follow the selected public place and day, never a saved address',()=>{
  const state=[];
  let cursor=0;
  const hooks={useState(initial){
    const i=cursor++;
    if(!(i in state))state[i]=typeof initial==='function'?initial():initial;
    return [state[i],v=>{state[i]=v}];
  }};
  const show=(fn,props)=>{cursor=0;return elements(fn(props))};
  const links=view=>view.filter(el=>el.type==='PartnerButton').map(el=>new URL(el.props.link.url).searchParams);
  const bindings={
    react:hooks,'react-native':{View:'View',Pressable:'Pressable',Platform:{OS:'ios'}},
    './language':{useLanguage:()=>'en',useTranslate:()=>s=>s,toChinese:s=>s},
    './PartnerButton':{PartnerButton:'PartnerButton',partners:partnerLinks('ios',testPartners)},
    './TravelDates':{TravelDates:'TravelDates'},'./ui':{Chip:'Chip',T:'Text',common:{},palette:{},radius:{}},
  };
  const {AirportTransfer}=screen('AirportTransfer.tsx',bindings);
  const airport=()=>show(AirportTransfer,{city:cities.beijing,date:start});
  const choices=airport().filter(el=>el.type==='Chip');
  assert.deepEqual(choices.map(c=>c.props.label),['PEK','PKX']);
  choices[1].props.onPress();
  assert.deepEqual(Object.fromEntries(links(airport())[0]),{city:'Beijing',airport:'PKX',date:start,ref:'trip-ios-test',source:'transfer'});
  assert.equal(links(show(AirportTransfer,{city:cities.lijiang,date:start}))[0].get('airport'),'LJG');
  assert.equal(links(show(AirportTransfer,{city:cities.suzhou,date:start})).length,0);
  state.length=0;
  const {TravelNotes,RegionalHotels}=screen('RegionalItinerary.tsx',{...bindings,
    './VisitNotices':{},'./GovernmentNote':{},'./CostSummary':{nightLabel:String,groupLabel:String},
    './Postcard':{},'./RegionalMap':{},'./StopArt':{},'./StayCard':{},'./Navigate':{},
    './regionStore':{addressKey:()=>'base'},
  });
  const trains=()=>show(TravelNotes,{plan:defaultRegionPlan('yn',start)});
  const legs=trains().filter(el=>el.type==='Chip');
  assert.equal(legs.length,2);
  assert.equal(links(trains()).length,1);
  assert.equal(links(trains())[0].get('from'),'Kunming');
  legs[1].props.onPress();
  assert.deepEqual(Object.fromEntries(links(trains())[0]),{from:'Dali',to:'Lijiang',date:'2040-03-04',ref:'trip-ios-test',source:'train'});
  assert.equal(links(show(TravelNotes,{plan:defaultRegionPlan('tw',start)})).length,0);
  state.length=0;
  const stay=(area,id='bj')=>links(show(RegionalHotels,{plan:defaultRegionPlan(id,start),areas:{[start]:area},
    addresses:{base:'PRIVATE ADDRESS'},done:[]}));
  assert.equal(stay('Wangfujing')[0].get('ss'),'Wangfujing, Beijing');
  assert.equal(stay('PRIVATE ADDRESS').length,0);
  assert.equal(stay(undefined,'xz').length,0);
});
