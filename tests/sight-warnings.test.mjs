import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cities,places} from '../src/catalog.ts';
import {tokens} from '../src/themeTokens.ts';
import {findHubs,hubNotice} from '../src/transport.ts';
import {guideHours,visitStatus} from '../src/visitFit.ts';
import {checkFrame} from '../tools/apple-screens.mjs';
import {reviewStart} from './browser-clock.mjs';
import {all,host,load,style} from './ios-host.mjs';

const sight=id=>places.find(p=>p.id===id);
const at=(date,time)=>Date.parse(date+'T'+time+':00+08:00');
const monday='2030-05-06',tuesday='2030-05-07';

test('the dated panda entry sessions set the last admission, never a closing time',()=>{
  const panda=sight('panda-base');
  assert.equal(visitStatus(panda,monday,Date.parse(reviewStart)),'open');
  for(const [date,last,after] of [
    ['2030-02-28','16:30','16:31'],['2030-03-01','17:00','17:01'],
    ['2030-10-31','17:00','17:01'],['2030-11-01','16:30','16:31'],
  ]){
    assert.equal(guideHours(panda,date),undefined);
    assert.equal(visitStatus(panda,date,at(date,last)),'open');
    assert.equal(visitStatus(panda,date,at(date,after)),'ended');
    assert.equal(visitStatus(panda,date,at(monday,'22:00')),'open');
  }
  const now=at(monday,'10:14');
  assert.equal(visitStatus({...panda,closure:1},monday,now),'closed');
  assert.equal(visitStatus({...panda,hours:'Choose a session.'},monday,now),'unknown');
  assert.equal(visitStatus({...panda,verified:''},monday,now),'unknown');
});

// Use the same warning colour and alert ancestors as the store capture.
function screens(zh,dark){
  const {bindings,ui,mount,t}=host(zh,{dark});
  let now=Date.parse(reviewStart);
  const deps={...bindings,'./DayCompass':{useChinaClock:()=>now},'./TravelDates':{},'./endpoints':{},
    './PartnerButton':{partners:{ticket:()=>undefined}},'./sightPhotos':{sightAttribution:()=>undefined},
    './sightGuides':{loadSightGuides:async()=>({})},'./SightArt':{},'./GuideHeader':{},'./GuideHeading':{},
    './GatePicker':{},'./LiveTools':{},'./Navigate':{}};
  deps['./VisitHours']=load('VisitHours.tsx',deps);
  deps['./VisitNotices']=load('VisitNotices.tsx',deps);
  const {PlacePage}=load('PlacePage.tsx',deps);
  const components=[deps['./VisitHours'].VisitHours,deps['./VisitNotices'].VisitNotices,ui.ListRow,ui.Button];
  function lines(node,inside=false){
    if(Array.isArray(node))return node.flatMap(n=>lines(n,inside));
    if(!node?.props)return [];
    const {type,props}=node;
    if(components.includes(type))return lines(mount(type)(props),inside);
    const alert=inside||props.accessibilityRole==='alert';
    if(type!==ui.T)return lines(props.children,alert);
    const rendered=mount(ui.T)(props),{color}=style(rendered);
    return [{text:rendered.props.children.join(''),color,warning:alert||color===ui.palette.warning}];
  }
  return {
    page(id,section,date=monday,time='10:14'){
      now=at(date,time);
      return lines(mount(PlacePage)({place:sight(id),date,section,catalog:places}));
    },
    hub(seed){
      const {TransportFinder}=load('TransportFinder.tsx',{...deps,'./externalLink':{},'expo-clipboard':{},'./BookingArt':{}});
      const render=mount(TransportFinder);
      const row=all(render({seed})).find(n=>n.props.accessibilityLabel?.includes(' · '+seed+' · '));
      assert.ok(row,seed);
      row.props.onPress();
      return lines(render({seed}));
    },
    food(){
      const {CityPage}=load('CityPage.tsx',{...deps,'./AirportTransfer':{},'./Dining':{},'./StopArt':{},'./LocalMedia':{},
        './cityReading':{hasReading:()=>false,topicKeys:[]},'./CityReadingSheet':{},'./cityPhotos':{},'./regionMedia':{}});
      return lines(mount(CityPage)({destination:{city:cities.chengdu,name:'Chengdu'},section:'Food',catalog:places}));
    },
    palette:ui.palette,t,
  };
}

for(const zh of [false,true])for(const dark of [false,true]){
  const mode=(zh?'zh':'en')+' '+(dark?'dark':'light');
  const label=(en,cn)=>zh?cn:en;
  function problem(frame,text){
    const line=frame.find(row=>row.text.includes(text));
    assert.equal(line?.color,tokens.warning[dark?1:0],text);
    assert.ok(line?.warning,text);
    assert.throws(()=>checkFrame(mode,[line]),/visible warning/);
  }
  test('panda base, uncertain hours and ticket directions are ordinary guide text · '+mode,()=>{
    const {page,palette,t}=screens(zh,dark);
    const panda=page('panda-base');
    checkFrame('04-panda-base',panda);
    assert.ok(panda.some(row=>row.text===label('May 6 · Usually open','5月6日 · 通常开放')&&row.color===palette.ink));
    for(const id of ['panda-base','gulangyu','li-river']){
      const frame=page(id);
      const advice=id==='panda-base'?label('Match the entrance to your ticket','按票面核对入口'):
        label('Match the pier to your ticket','按票面核对码头');
      assert.equal(frame.find(row=>row.text===advice)?.color,palette.muted);
      if(id!=='panda-base')assert.equal(frame.find(row=>row.text===label('May 6 · Check hours','5月6日 · 请核实开放时间'))?.color,palette.muted);
      checkFrame(mode,frame);
      const tickets=page(id,'Tickets');
      assert.ok(tickets.some(row=>row.text===t(sight(id).hours)));
      checkFrame(mode,tickets);
      for(const section of ['Directions','Notes'])checkFrame(mode,page(id,section));
    }
  });
  test('closed, ended, late and permit warnings still block a store frame · '+mode,()=>{
    const {page}=screens(zh,dark);
    const ended=label('Entry has ended','已过入场时间');
    const late=label('Check last entry','核对最晚入场时间');
    for(const [id,date,time,summary,tickets] of [
      ['palace',monday,'10:14',label('Usually closed','通常闭馆'),label('Check for a closure','可能闭馆或不在开放季')],
      ['palace',tuesday,'15:59',late,label('It may be too late today','今天可能来不及了')],
      ['palace',tuesday,'16:01',ended,ended],
      ['panda-base',monday,'17:01',ended,ended],
    ]){
      problem(page(id,undefined,date,time),summary);
      problem(page(id,'Tickets',date,time),tickets);
    }
    problem(page('ls-potala',undefined,tuesday),label('Check permit requirements','请核对旅行许可要求'));
    problem(page('tiananmen-square','Notes'),label('Check for a closure on','可能闭馆'));
    problem(page('tiananmen-square','Notes',tuesday,'15:59'),late);
    problem(page('tiananmen-square','Notes',tuesday,'16:01'),ended);
    checkFrame(mode,page('tiananmen-square','Notes',tuesday,'10:14'));
    problem(page('qd-beer','Tickets','2027-01-13'),label('Closed for now','暂时关闭'));
  });
  test('ordinary pier, entrance and spice descriptions stay distinct from transport risks · '+mode,()=>{
    const {hub,food,t,palette}=screens(zh,dark);
    const notice=name=>hubNotice(findHubs(name).find(h=>h.zh===name),zh).text;
    for(const name of ['厦门东渡客运码头','鼓浪屿三丘田码头','上海虹桥站','上海虹桥机场']){
      const rows=hub(name);
      assert.equal(rows.find(row=>row.text===notice(name))?.color,palette.muted);
      checkFrame(mode,rows);
    }
    for(const name of ['南京站','南靖站','广州白云机场','厦门高崎机场'])problem(hub(name),notice(name));
    const dishes=food();
    assert.ok(dishes.some(row=>row.text===t('Spice level: Spicy')));
    checkFrame(mode,dishes);
  });
}
