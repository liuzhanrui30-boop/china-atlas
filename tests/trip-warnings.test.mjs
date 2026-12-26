import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog.ts';
import {preferences} from '../src/planFlow.ts';
import {buildTrip,chinaDate,defaultPreferences,resolvePins,templatePreferences,templates} from '../src/planner.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {connectionCaution} from '../src/routeGuide.ts';
import {loadSightGuides} from '../src/sightGuides.ts';
import {checkFrame} from '../tools/apple-screens.mjs';
import {reviewStart} from './browser-clock.mjs';
import {host,load,style} from './ios-host.mjs';

// Render the app's itinerary rows and text styles. A frame with a hard-coded
// warning flag would still pass if the app painted every transfer as a warning.
function screens(zh,dark){
  const {bindings,ui,mount}=host(zh,{dark});
  const children=['AirportTransfer','GovernmentNote','TravelArt','StopArt','TripExport','Navigate',
    'DiscoverPhoto','SightArt','Dining','StayCard','JourneyMap','BookingWallet','Tiles','JourneySteps','Postcard',
    'RenameTrip','TripPlanner','LiveTools','SpendingSheet','TripBudget','Shell','MoneyDisplay','OfflineGuide',
    'LinkSheet','RegionalNow','RegionalItinerary','diagnostics','tripHub','preview','DepartureReminder'];
  const {SightWarnings}=load('SightWarnings.tsx',{...bindings,'./externalLink':{}});
  const deps={...bindings,...Object.fromEntries(children.map(name=>['./'+name,{}])),
    './SightWarnings':{SightWarnings},'./providerChoice':{useHiddenHelper:()=>true},'./useChinaDate':{useChinaDate:chinaDate},
    './DayCompass':{useChinaClock:Date.now},'./useDayPage':{useDayPage:()=>[]},'./tripReview':{useTripReview:()=>()=>{}},
    './lazyPage':{lazyPage:()=>null},'./motion':{...bindings['./motion'],usePast:()=>[false,()=>{}]},
    './regionStore':{readRegionPlans:()=>({}),readRegionFragment:()=>undefined},
    './TravelDates':{},'./CostSummary':{groupLabel:()=>'',nightLabel:()=>''}};
  deps['./VisitNotices']=load('VisitNotices.tsx',deps);
  const {VisitNotices}=deps['./VisitNotices'];
  deps['./RegionOptions']=load('RegionOptions.tsx',deps);
  const {RegionWarnings}=deps['./RegionOptions'];
  const {TripViews,DayCard}=load('TripViews.tsx',deps),{RegionalJourney}=load('RegionalJourney.tsx',deps);
  function lines(node,inside=false){
    if(Array.isArray(node))return node.flatMap(child=>lines(child,inside));
    if(!node?.props)return [];
    const {type,props}=node;
    if([SightWarnings,RegionWarnings,VisitNotices,ui.Button].includes(type))return lines(mount(type)(props),inside);
    const alert=inside||props.accessibilityRole==='alert'||['sight-warnings','outing-fix'].includes(props.testID);
    if(type!==ui.T)return lines(props.children,alert);
    const rendered=mount(ui.T)(props),{color}=style(rendered);
    return [{text:rendered.props.children.join(''),kind:props.kind,color,warning:alert||color===ui.palette.warning}];
  }
  return {
    city:trip=>lines(mount(TripViews)({tab:'itinerary',trip,catalog:places,title:zh?'我的行程':'My trip'})),
    card:trip=>lines(mount(DayCard)({trip,index:1,catalog:places})),
    region:preview=>lines(mount(RegionalJourney)({id:preview.id,preview,hash:'',onDraft:()=>{}})),
    async day(trip,index){
      let guides;
      const {DayPage}=load('DayPage.tsx',{...deps,'./RegionalOutlook':{},'./sendFile':{},
        './sightGuides':{loadSightGuides:city=>guides=loadSightGuides(city)}});
      const page=mount(DayPage),props={index,source:{trip,catalog:places}};
      page(props);
      await guides;
      const timeline=page(props);
      return lines(mount(timeline.type)(timeline.props));
    },
    review(form,pins){
      const {PlanReview}=load('PlanReview.tsx',{...deps,'./PlanDates':load('PlanDates.tsx',deps),
        './PlanOptions':load('PlanOptions.tsx',deps),'./StayEditor':{}});
      return lines(mount(PlanReview)({form,pins,catalog:places,answers:{...form,pins},today:chinaDate(),
        fit:resolvePins(form,pins,places)}));
    },
    palette:ui.palette,
  };
}

for(const zh of [false,true])for(const dark of [false,true]){
  const mode=(zh?'zh':'en')+' '+(dark?'dark':'light');
  const station=zh?'核对票面车站':'Check the station on your ticket';
  const firstVisit=days=>preferences({cities:['beijing','xian','shanghai'],days,flexible:true,pins:[]},chinaDate());
  test('transfer notes are secondary on the store trip, today and regional journeys · '+mode,t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.parse(reviewStart)});
    const {city,region,palette}=screens(zh,dark);
    const trip=buildTrip(firstVisit(8));
    function notes(frame,count){
      const rows=frame.filter(row=>row.text===station);
      assert.equal(rows.length,count);
      checkFrame(mode,frame);
      for(const row of rows){
        assert.equal(row.kind,'small');
        assert.equal(row.color,palette.muted);
        assert.throws(()=>checkFrame(mode,[{...row,warning:true}]),/visible warning/);
      }
    }
    notes(city(trip),2);
    t.mock.timers.setTime(Date.parse('2030-05-23T02:14:00Z'));
    notes(city(trip),3); // Two list rows and the fallback under Open today.
    notes(region(defaultRegionPlan('yn','2030-05-21')),1);
  });

  test('saved stops distinguish transport advice and partial reopening from actual closures · '+mode,()=>{
    const {card,palette}=screens(zh,dark);
    function saved(city,id,start){
      const trip=buildTrip(defaultPreferences(3,[city],start));
      trip.days[1].stops=[id]; // Existing plans can still contain a newly closed sight.
      return card(trip);
    }
    const dali=saved('lijiang','dali-old-town','2030-05-20');
    const note=dali.find(row=>/Arrange transport separately|单独安排从丽江/.test(row.text));
    assert.equal(note.color,palette.muted);
    checkFrame(mode,dali);
    const reopened=saved('qingdao','qd-beer','2027-02-20');
    assert.ok(reopened.some(row=>row.text===(zh?'临时调整':'Temporary change')));
    checkFrame(mode,reopened);
    const closed=saved('qingdao','qd-beer','2027-02-19');
    // The visible body of a closure is still a warning if its heading scrolls offscreen.
    const body=closed.find(row=>/entire beer museum|青岛啤酒博物馆全馆/.test(row.text));
    assert.ok(body?.warning);
    assert.throws(()=>checkFrame(mode,[body]),/visible warning/);
    const monday=saved('xian','shaanxi-museum','2030-05-19');
    for(const [frame,pattern] of [[closed,/Closed for now|暂时关闭/],[monday,/Usually closed on this weekday|该星期通常闭馆/]]){
      const line=frame.find(row=>pattern.test(row.text));
      assert.equal(line.color,palette.warning);
      assert.throws(()=>checkFrame(mode,[line]),/visible warning/);
    }
  });

  test('store frames reject a closure on a rail day, a missing sight and a departure connection · '+mode,t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.parse(reviewStart)});
    const {city,palette}=screens(zh,dark);
    const trip=buildTrip({...firstVisit(8),start:'2030-05-17'});
    const transfer=trip.days.find(d=>d.rail);
    assert.equal(transfer.date,'2030-05-20'); // Monday in Xi’an.
    transfer.stops=['shaanxi-museum'];
    const frame=city(trip);
    assert.equal(frame.filter(row=>row.text===station).length,1);
    const closed=frame.find(row=>row.text===(zh?'请核对开放日期':'Check opening days'));
    assert.equal(closed.color,palette.warning);
    const gap=city(buildTrip(firstVisit(7))).find(row=>/doesn’t fit|排不下/.test(row.text));
    const roundTrip=buildTrip(templatePreferences(templates.find(t=>t.cover==='shantang'),'2030-05-20'));
    const connection=city(roundTrip).find(row=>row.text===connectionCaution(roundTrip,zh));
    for(const row of [closed,gap,connection]){
      assert.ok(row?.warning,row?.text);
      assert.throws(()=>checkFrame(mode,[row]),/visible warning/);
    }
  });

  test('real conflicts on day, regional and review pages stop a capture · '+mode,async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.parse(reviewStart)});
    const {day,region,review}=screens(zh,dark);
    const second=await day(buildTrip(firstVisit(8)),1);
    assert.ok(second.some(row=>row.text.includes(zh?'故宫':'Forbidden City')));
    checkFrame('03-day',second);
    const trip=buildTrip(templatePreferences(templates.find(t=>t.cover==='shantang'),'2030-05-20'));
    trip.preferences.departureTime='08:00';
    const late=await day(trip,trip.days.length-1);
    const winter=region(defaultRegionPlan('hl','2030-05-20',[1]));
    const missing=review({...firstVisit(8),mobility:'limited'},['great-wall']);
    for(const [frame,pattern] of [[late,/terminal too late|来不及赶上/],[winter,/Check seasonal dates|核对开放季节/],
      [missing,/Edit your must-sees|请编辑必去景点/]]){
      const line=frame.find(row=>pattern.test(row.text));
      assert.ok(line?.warning,String(pattern));
      assert.throws(()=>checkFrame(mode,[line]),/visible warning/);
    }
  });
}
