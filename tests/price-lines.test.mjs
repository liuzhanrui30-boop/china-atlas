import assert from 'node:assert/strict';
import {test} from 'node:test';
import {places} from '../src/catalog.ts';
import {durationText} from '../src/durationText.ts';
import {fullyClosed,shortAdmission,sightPriceLines} from '../src/notices.ts';
import {all,host,load,style} from './ios-host.mjs';

for(const zh of [false,true])test('sight and trip prices have their own uncapped native text at large type · '+(zh?'zh':'en'),()=>{
  const {bindings,mount,ui}=host(zh,{width:320,fontScale:2});
  const deps={...bindings,'./DayCompass':{useChinaClock:()=>Date.parse('2030-05-06T02:14:00Z')},
    './endpoints':{},'./PartnerButton':{},'./sightPhotos':{sightAttribution:()=>undefined},
    './sightGuides':{loadSightGuides:async()=>({})},'./SightArt':{},'./GuideHeader':{},'./GuideHeading':{},
    './VisitHours':{},'./VisitNotices':{},'./GatePicker':{},'./LiveTools':{},'./Navigate':{},
    './DiscoverPhoto':{},'./CostSummary':{nightLabel:()=>''},'./TransportFinder':{},'./StaySearch':{},'./AirportTransfer':{}};
  const {PlacePage}=load('PlacePage.tsx',deps);
  const {VisitPicker}=load('VisitPicker.tsx',deps);
  const {DayBlock}=load('JourneySteps.tsx',deps);
  const date='2030-05-06';

  function read(line){
    const text=mount(ui.T)(line.props);
    assert.equal(text.props.numberOfLines,undefined);
    assert.notEqual(text.props.allowFontScaling,false);
    assert.equal(style(text).height,undefined);
    assert.equal(style(text).maxHeight,undefined);
    return text.props.children.join('');
  }
  for(const place of places){
    const page=mount(PlacePage)({place,date,catalog:[place]});
    const rows=all(page).filter(n=>n.props.testID==='sight-price');
    assert.equal(rows.length,fullyClosed(place.id,date)?0:1,place.id);
    for(const row of rows){
      assert.equal(style(row).flexDirection??'column','column');
      const fields=row.props.children;
      assert.ok(fields.every(n=>n.type===ui.T),place.id);
      assert.deepEqual(fields.map(read),sightPriceLines(place,date,zh),place.id);
    }
  }
  for(const id of ['wuzhen','palace','west-lake']){
    const place=places.find(p=>p.id===id),price=shortAdmission(place,date,zh),duration=durationText(place.minutes,zh);
    const picker=mount(VisitPicker)({place,preferred:date,items:[],regions:{},catalog:places});
    const list=mount(ui.ListRow)({title:place.name,tags:[duration],price});
    const route=mount(DayBlock),props={base:{first:0,last:0,city:place.city,nights:1},
      trip:{days:[{date,stops:[id]}]},catalog:places};
    all(route(props)).find(n=>n.props['aria-expanded']===false).props.onPress();
    for(const screen of [picker,list,route(props)]){
      const lines=all(screen).filter(n=>n.type===ui.T).map(read);
      const i=lines.indexOf(price);
      assert.ok(i>0&&lines[i-1].endsWith(duration),id+' '+JSON.stringify(lines));
    }
  }
});
