import assert from 'node:assert/strict';
import {test} from 'node:test';
import {buildTrip,chinaDate,defaultPreferences} from '../src/planner.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {places} from '../src/catalog.ts';
import {reviewStart} from './browser-clock.mjs';
import {host,all,load} from './ios-host.mjs';
import {service} from './service-fixture.mjs';
import {planStatusFixture} from './plan-status-fixture.mjs';

// Render the actual Prepare tabs. A test of DepartureReminder alone cannot
// catch an enclosing condition that hides the whole component.
function checklists(zh,status,platform='web'){
  const {bindings,mount,native}=host(zh);
  native.Platform.OS=platform;
  const storage=new Map();
  const routes=load('providerChoice.ts',bindings);
  routes.updateProviders(status.providers,status.dailyQuestionLimit,status);
  assert.equal(routes.useHiddenHelper(),true);
  const account=load('account.ts',{...bindings,'./endpoints':{syncURL:'/api/sync'},
    './keyStore':{readKey:async()=>null},'./consentStore':{},'../modules/atlas-google-sign-in':{}});
  const reminder=load('DepartureReminder.tsx',{...bindings,'./account':account,
    './storage':{read:key=>storage.get(key),write:(key,value)=>storage.set(key,value)},
    './helperStatus':{useHelperStatus:()=>assert.fail('A guest does not need a membership lookup')}});
  const children=['AirportTransfer','VisitNotices','SightWarnings','GovernmentNote','TravelArt','StopArt','TripExport','Navigate',
    'DiscoverPhoto','SightArt','Dining','StayCard','JourneyMap','BookingWallet','Tiles','JourneySteps','Postcard',
    'RenameTrip','TripPlanner','LiveTools','SpendingSheet','TripBudget','Shell','MoneyDisplay','OfflineGuide',
    'LinkSheet','RegionalNow','RegionalItinerary','diagnostics','tripHub','preview'];
  const deps={...bindings,...Object.fromEntries(children.map(name=>['./'+name,{}])),
    './DepartureReminder':reminder,'./providerChoice':routes,'./useChinaDate':{useChinaDate:chinaDate},
    './DayCompass':{useChinaClock:()=>600},'./useDayPage':{useDayPage:()=>[]},'./tripReview':{useTripReview:()=>()=>{}},
    './lazyPage':{lazyPage:()=>null},'./motion':{...bindings['./motion'],usePast:()=>[false,()=>{}]},
    './regionStore':{readRegionPlans:()=>({}),readRegionFragment:()=>undefined},
    './RegionOptions':{regionalDuration:()=>''},'./CostSummary':{groupLabel:()=>''}};
  const {TripViews}=load('TripViews.tsx',deps),{RegionalJourney}=load('RegionalJourney.tsx',deps);
  const find=view=>all(view).find(node=>node.type===reminder.DepartureReminder);
  const city=start=>find(mount(TripViews)({tab:'checklist',catalog:places,trip:buildTrip(defaultPreferences(5,['beijing'],start))}));
  const region=start=>find(mount(RegionalJourney)({id:'yn',initialTab:'Prepare',hash:'',onDraft:()=>{},preview:defaultRegionPlan('yn',start)}));
  return {city,region,storage,account,mount};
}

for(const kind of ['local','worker'])test(kind+' guest can see the one-time web export reminder with Helper closed',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse(reviewStart)});
  const api=service(t,kind),headers={accept:'application/vnd.atlas.status+json'};
  const response=await api.send('/api/plan/status',undefined,{headers});
  assert.equal(response.status,200);
  const status=await response.json();
  assert.deepEqual(status,planStatusFixture({headers:()=>headers}));
  assert.equal(status.signedIn,false);
  const start='2030-05-08';
  for(const zh of [false,true])for(const first of ['city','region']){
    const views=checklists(zh,status),{account,storage,mount}=views;
    assert.equal(views[first](chinaDate()),undefined);
    const item=views[first](start);
    assert.ok(item,first+' Prepare should include the reminder');
    const show=mount(item.type);
    assert.equal(show(item.props),null);
    assert.equal(storage.size,0);
    await account.restoreAccount();
    assert.equal(show(item.props).props.children,zh?'出发前请导出一份行程，方便离线查看。':
      'Export a copy of your trip before you leave so you can read it offline.');
    assert.deepEqual([...storage],[['departure-reminder-v1','yes']]);
    const other=views[first==='city'?'region':'city'](start);
    assert.equal(mount(other.type)(other.props),null);
  }
  // A local export tip is web-only. Keep the existing native visibility rules.
  for(const platform of ['android','ios']){
    const views=checklists(false,status,platform);
    assert.equal(views.city(start),undefined);
    assert.equal(views.region(start),undefined);
  }
});
