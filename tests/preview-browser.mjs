import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
import {signedHelperVisit} from './helper-browser-fixture.mjs';
import {chromium,webkit} from 'playwright';
import {existsSync,mkdirSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import settings from '../src/publicConfig.json' with {type:'json'};


const wall=browserClock();
const safari=process.argv.includes('--webkit');
const base=settings.web+'/',dir=resolve('dist/github-pages'),out=resolve('dist/preview'+(safari?'-webkit':''));
mkdirSync(out,{recursive:true});
const b=safari?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const width of [320,390,1366]){
    const p=await wall.page(b,{viewport:{width,height:width<350?680:width<=390?844:900},hasTouch:width<500,
      isMobile:safari&&width<500,serviceWorkers:'block',timezoneId:'America/Los_Angeles'});
    p.setDefaultTimeout(8000);
    const errors=[],external=[];
    const messages=[];
    const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type, X-Atlas-Providers'};
    p.on('pageerror',e=>errors.push(e.message));
    await p.route(/^https?:\/\//,async route=>{
      const req=route.request(),url=new URL(req.url());
      // No requests leave this browser context. Simulate the consent boundary,
      // then inspect the would-be model payload for personal itinerary data.
      if(url.origin===new URL(settings.cloud).origin){
        if(req.method()==='OPTIONS')return route.fulfill({headers,status:204});
        if(url.pathname==='/api/plan/status'&&req.method()==='GET')
          return route.fulfill({headers,json:planStatusFixture(req)});
        if(url.pathname==='/api/plan'&&req.method()==='POST'){
          messages.push(req.postDataJSON());
          const {messages:history,draft}=messages.at(-1);
          const text=history.at(-1).content;
          const json=text.startsWith('Plan 3 nights')?{content:'Nine days in three cities.',draft:{
            allocation:[3,2,4],people:3,children:1,cities:['beijing','xian','shanghai'],days:9,start:'2032-04-04',
            roundTrip:false,budget:'Comfort',pace:'Balanced',interests:['History','Food'],mustSee:[],excluded:[],startHour:9,details:[]}}
            :text==='Start on 2 May 2032'?{content:'Start on 2 May.',draft:{...draft,start:'2032-05-02'}}
            :text==='Start on 05/06/2032'?{content:'Which day do you mean, May 6 or June 5?'}
            :text.startsWith('Yunnan.')?{content:'Eight days in Yunnan.',regional:{id:'yn',start:'2032-04-10',
              order:[2,1,0],people:1,budget:'Comfort',edges:'both',relaxed:false,extra:[0]}}:undefined;
          assert.ok(json,text);
          return route.fulfill({headers,json});
        }
      }
      if(req.method()!=='GET'){external.push(url.pathname);return route.abort()}
      if(!url.href.startsWith(base)){external.push(url.pathname);return route.abort()}
      let file=resolve(dir,decodeURIComponent(url.pathname.slice(new URL(base).pathname.length)));
      if((file!==dir&&!file.startsWith(dir+sep))||!existsSync(file))return route.fulfill({status:404});
      if(statSync(file).isDirectory())file=resolve(file,'index.html');
      return route.fulfill({path:file});
    });
    await p.addInitScript(()=>{
      window.openedTrips=[];
      window.open=url=>{window.openedTrips.push(String(url));return null};
    });
    const go=async name=>{await p.goto(base+(name?name+'/':''));await p.getByTestId('atlas-ready').waitFor()};
    const button=name=>p.getByRole('button',{name,exact:typeof name==='string'});
    const click=name=>button(name).first().click();
    const has=name=>p.getByText(name,{exact:typeof name==='string'}).first().waitFor();
    const tab=name=>p.getByRole('tab',{name,exact:typeof name==='string'}).first().click();
    const shot=async name=>{
      assert.ok(await p.evaluate(()=>document.body.scrollWidth<=window.innerWidth+1),name+' exceeds viewport');
      if(process.env.ATLAS_SHOTS||name.endsWith('fail'))await p.screenshot({path:name+'-'+width+'.png'});
    };
    const save=async n=>{
      await shot(out+'/'+n);
      const clipped=await p.evaluate(()=>[...document.querySelectorAll('input,textarea,div')].filter(d=>{
        const b=d.getBoundingClientRect(),s=getComputedStyle(d);
        if(!b.width||!b.height||d.closest('[inert],[aria-hidden="true"]'))return false;
        if(d.tagName!=='DIV')return b.left< -2||b.right>innerWidth+2;
        return /auto|scroll/.test(s.overflowY)&&!(/auto|scroll/.test(s.overflowX))&&(d.scrollWidth>d.clientWidth+2||Math.abs(d.scrollLeft)>2);
      }).map(d=>[d.tagName,d.getAttribute('aria-label'),d.scrollWidth,d.clientWidth,d.scrollLeft]));
      assert.deepEqual(clipped,[],n+' clipped controls');
    },input=(name,v)=>p.getByRole('textbox',{name,exact:true}).fill(v);
   const ask=async s=>{await input('Your trip or question',s);await click('Send')};
   const txt=()=>p.locator('body').innerText();
   let action='draft';
   try{
     await go('');await signedHelperVisit(p);
     await go('assistant');await has('AI-generated answers can be wrong. Check tickets and opening hours.');await has('Try asking');
     await ask('Plan 3 nights in Beijing, 2 nights in Xi’an and 3 nights in Shanghai, April 4–12, 2032, for two adults and a child.');
     await has('Agree');assert.deepEqual(messages,[]);
     await click('Agree');await has('View plan');await save('draft');
     await tab(/Xi.an · Day 4/);await click(/Open itinerary · Xi.an/);
     await has('Day 4 of 9');await has('Check trains on 12306');await save('transfer');
     action='stay';
     await click('Where to stay tonight');await has('Search hotels');await save('stays');
     await click('Search hotels');await has('Trip.com');await save('search');
     await click('Booking.com');await click('Trip.com');
     const links=(await p.evaluate(()=>window.openedTrips)).map(u=>new URL(u));
     assert.equal(links.length,2);
     const [booking,trip]=links.map(url=>url.searchParams);
     assert.deepEqual(['checkin','checkout','group_adults','no_rooms'].map(k=>booking.get(k)),
       ['2032-04-07','2032-04-09','3','2']);
     assert.deepEqual(['checkin','checkout','adult','crn'].map(k=>trip.get(k)),
       ['2032/04/07','2032/04/09','3','2']);
     assert.match(booking.get('ss'),/Xi.an/);
     await tab('Budget');await has('Group estimate · ¥');await save('budget');
     await tab('Prepare');await has('Check your entry requirements');await save('prepare');
     action='edit';
     await tab('Days');await click('Next day');await has('Day 5 of 9');await save('day');
     await click('Terracotta Army');await has('Copy address');await save('sight');
     await click('Previous day');await click('Choose day');await has('Choose day');await save('list');
     await click(/Day 2 · Beijing/);await has('Day 2 of 9');
     await click('Change this day');await click('09:30');await has('Undo');await has(/09:30/);await save('adjust');
     await click('Undo');await has(/09:00/);
     await click('Change this day');await click(/Replace or remove/);await save('alternatives');
     await click('Remove this sight');await has('Flexible time');await has('Undo');await click('Undo');
     await has('Mutianyu Great Wall');
     await tab('Stays');await click('Add a night in Shanghai');await has('Confirm extra night');await save('add-night');
     await click('Confirm extra night');await has('Undo');await has(/9 nights/);await save('longer');
     await click('Undo');await has(/8 nights/);await click('Close');
     action='reschedule';
     await ask('Start on 2 May 2032');await has('Undo change');await save('shifted');await click('Undo change');
     await ask('Start on 05/06/2032');await has(/Which day do you mean/);
     await click('Preview itinerary');await click('Save to My trip');await has('Day by day');await save('saved');
     await click('Trip options');await has('Trip budget');await click('Close');
     const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items[0].trip);
     assert.equal(saved.days[0].date,'2032-04-04');
     assert.equal(saved.days.at(-1).date,'2032-04-12');
     assert.equal(saved.preferences.people,3);assert.equal(saved.costs.children,1);
     action='region';
     await go('assistant');await has('AI-generated answers can be wrong. Check tickets and opening hours.');
     await click('Remove trip');assert.equal(messages.length,3);await ask('Yunnan. Two nights in Kunming, two nights in Dali and three nights in Lijiang');
     await has('View plan');assert.equal(await button('Agree').count(),0);await save('regional');
     await tab(/Dali · Day 3/);await click(/Open itinerary · Dali/);await has(/Day 3 ·/);await save('arrival');
     assert.equal(messages.length,4);
     assert.ok(messages.every(m=>!m.trip&&!m.draft?.details.some(d=>d.note)));
     assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
     await p.close();console.log(width,'draft, overnight dates, hotel links, edits, undo, saved costs and regional jump passed');
   }catch(e){console.log(width,action,external,(await txt()).slice(-450));await save('fail');throw e}
 }
}finally{await b.close()}
