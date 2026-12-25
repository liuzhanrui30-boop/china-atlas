import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock,reviewStart} from './browser-clock.mjs';
// node tests/partners-browser.mjs [--webkit] against the normal, unconfigured Pages export.
import {chromium,webkit} from 'playwright';
import {existsSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {pagesBuild,root} from './gesture-input.mjs';
import config from '../src/publicConfig.json' with {type:'json'};
import {testPartnerScript} from './partner-fixture.mjs';

const wall=browserClock(reviewStart);
const useWebKit=process.argv.includes('--webkit');
if(useWebKit&&!existsSync(webkit.executablePath())){
  console.error('Cannot run --webkit because the Playwright WebKit browser is not installed.');
  process.exit(2);
}
const {fileFor}=pagesBuild('dist/github-pages');
const browser=useWebKit?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const lang of ['en','zh'])for(const enabled of [false,true]){
    const zh=lang==='zh',t=(en,cn)=>zh?cn:en;
    const context=await wall.context(browser,{serviceWorkers:'block',reducedMotion:'reduce',timezoneId:'Asia/Shanghai',
      viewport:{width:zh?320:390,height:844},hasTouch:true});
    const p=await context.newPage(),errors=[],requests=[];
    context.setDefaultTimeout(10000);
    p.on('pageerror',e=>errors.push(e.message));
    await p.addInitScript(l=>localStorage.setItem('china-atlas:language',l),lang);
    let injected=false,expecting=false;
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.href===config.cloud+'/api/plan/status')return route.fulfill({
        headers:{'Access-Control-Allow-Origin':'*'},json:planStatusFixture(req),
      });
      const file=fileFor(url);
      if(file&&req.method()==='GET'){
        if(enabled&&file.endsWith('.js')){
          const old=readFileSync(file,'utf8'),body=testPartnerScript(old);
          if(body!==old){
            injected=true;
            return route.fulfill({contentType:'application/javascript',body});
          }
        }
        return route.fulfill({path:file});
      }
      // A real window.open, but even the first navigation is intercepted.
      if(!expecting||!req.isNavigationRequest()||req.method()!=='GET'){
        errors.push('Unexpected request '+url.href);
        return route.abort();
      }
      requests.push({url,headers:await req.allHeaders()});
      return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Destination</title>'});
    });
    const go=async path=>{
      await p.goto(new URL(path+'/',root).href);
      await p.getByTestId('atlas-ready').waitFor();
      if(enabled)assert.ok(injected,'No empty partner configuration found in the exported JS');
    };
    const control=name=>p.getByRole('button',{name,exact:typeof name==='string'}).first();
    const click=name=>control(name).click();
    const open=async button=>{
      await p.evaluate(()=>history.replaceState(history.state,'',location.pathname+'?private=trip-note-test'));
      assert.deepEqual(requests,[]);
      expecting=true;
      const [tab]=await Promise.all([context.waitForEvent('page'),button.click()]);
      await tab.waitForLoadState('domcontentloaded');
      expecting=false;
      assert.equal(requests.length,1);
      const {url,headers}=requests.pop();
      assert.equal(headers.referer,undefined);
      assert.equal(await tab.evaluate(()=>document.referrer),'');
      assert.equal(await tab.evaluate(()=>window.opener===null),true);
      assert.doesNotMatch(url.href,/trip-note-test|ios-test|android-test/);
      await tab.close();
      return url;
    };
    const none=async()=>{
      assert.equal(await p.locator('[data-testid^="partner-"]').count(),0);
      assert.doesNotMatch(await p.locator('body').innerText(),/may earn a commission|可能会获得佣金/);
    };
    const partner=async(kind,official,index=0)=>{
      const card=p.getByTestId('partner-'+kind).nth(index);
      await card.waitFor();
      assert.equal(await card.getByRole('button').count(),1);
      const button=card.getByRole('button',{name:/Booking\.com|Trip\.com/});
      const box=await button.boundingBox(),first=await official.boundingBox();
      assert.ok(box&&first&&first.y+first.height<=box.y+1,kind+' official option first');
      assert.ok(box.width>=44&&box.height>=44,kind+' target');
      const text=await card.innerText();
      assert.ok(text.includes(t('China Atlas may earn a commission.','China Atlas 可能会获得佣金。')));
      assert.equal(text.includes(t('Your price stays the same.','你支付的价格不变。')),kind==='hotel');
      assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth+1));
      const url=await open(button);
      assert.equal(url.protocol,'https:');
      const booking=kind==='hotel';
      assert.equal(url.hostname,booking?'www.booking.com':'www.trip.com');
      assert.equal(url.searchParams.get(booking?'aid':'ref'),booking?'booking-web-test':'trip-web-test');
      assert.equal(url.searchParams.get(booking?'label':'source'),kind);
      assert.ok(!url.href.includes(booking?'trip-web-test':'booking-web-test'));
      return url;
    };
    let step='Beijing hotel search';
    try{
      await go('city/beijing');
      await click(t('Where to stay','住宿推荐'));
      await click(t('One more traveller','多一人'));
      await click(t('One more room','增加一个房间'));
      if(!enabled){
        step='Beijing plain Booking.com link';
        await none();
        const plain=await open(control(t('Booking.com','Booking.com 缤客')));
        assert.equal(plain.href,'https://www.booking.com/searchresults.html?ss=Wangfujing%2C%20Beijing&checkin=2030-05-20&checkout=2030-05-22&group_adults=3&no_rooms=3&group_children=0&nflt=class%3D3%3Bclass%3D4');
      }else{
        step='Beijing direct hotel website';
        const direct=control(t('Novotel Beijing Peace website','北京和平诺富特宾馆 官网'));
        assert.equal((await open(direct)).href,'https://all.accor.com/hotel/0572/index.en.shtml');
        step='Wangfujing hotel search';
        assert.equal(await p.getByTestId('partner-hotel').count(),1);
        const url=await partner('hotel',direct);
        // UI labels are translated. Outgoing searches use the same catalogue names in both languages.
        assert.deepEqual(Object.fromEntries(url.searchParams),{ss:'Wangfujing, Beijing',checkin:'2030-05-20',
          checkout:'2030-05-22',group_adults:'3',no_rooms:'3',group_children:'0',aid:'booking-web-test',label:'hotel'});
        step='Beijing citywide hotel search';
        await click(t('Search citywide without stars','不限星级搜全城'));
        const city=await partner('hotel',control(t('Trip.com','Trip.com 携程国际版')));
        assert.equal(city.searchParams.get('ss'),'Beijing');
      }
      step='Beijing plain Trip.com link';
      const other=await open(control(t('Trip.com','Trip.com 携程国际版')));
      assert.equal(other.hostname,'www.trip.com');
      assert.doesNotMatch(other.href,/web-test/);
      const tickets=async id=>{
        await go('place/'+id);
        if(id==='palace')await p.getByRole('heading',{level:1,name:t('Forbidden City','故宫'),exact:true}).waitFor();
        await click(t(/^Tickets and booking/,/^门票与预约/));
        await control(t('Visit date','参观日期')).waitFor();
      };
      step='Shanghai Museum free admission';
      await tickets('sh-museum');
      await click(t('Visit date','参观日期'));await click(t('Tomorrow','明天'));
      await p.getByText(t(/Free general admission/,/基本陈列免费/)).first().waitFor();
      await none();
      step='Forbidden City Monday closure';
      await tickets('palace');
      await none();
      step='Chengdu Panda Base visitor information';
      await tickets('panda-base');
      const venue=control(t('Open visitor information','查看参观信息'));
      assert.equal((await open(venue)).href,'https://m.panda.org.cn/en/service/ticket/');
      if(enabled){
        step='Chengdu Panda Base ticket search';
        await click(t('Visit date','参观日期'));await click(t('Tomorrow','明天'));
        const ticket=await partner('ticket',venue);
        assert.equal(ticket.pathname,'/tickets/panda-base');
        assert.equal(ticket.searchParams.get('sight'),'Chengdu Panda Base');
        assert.equal(ticket.searchParams.get('date'),'2030-05-07');
      }else await none();
      step='Classic China official 12306 link';
      await go('route/classic-china');
      await p.getByRole('heading',{level:1,name:t('Classic China','初见中国'),exact:true}).waitFor();
      await click(t('Getting around','交通指南'));
      const official=control(t('Check 12306','查 12306 车次'));
      assert.equal((await open(official)).href,'https://www.12306.cn/en/');
      if(enabled){
        step='Beijing to Xi’an train search';
        const rail=await partner('train',official);
        assert.deepEqual(['from','to','date'].map(k=>rail.searchParams.get(k)),['Beijing','Xi’an','2030-05-23']);
        step='Beijing PKX airport transfer';
        await click('PKX');
        await p.getByText(t('Beijing Daxing (PKX) to Beijing','北京大兴机场（PKX） 至 北京'),{exact:true}).waitFor();
        const transfer=await partner('transfer',control(t('City visitor information','城市旅行指南')));
        assert.deepEqual(['city','airport','date'].map(k=>transfer.searchParams.get(k)),['Beijing','PKX','2030-05-20']);
      }else await none();
      step='Beijing regional Stays tab';
      await go('region/bj');
      await click(t(/See the day-by-day plan/,/查看每日行程/));
      await p.getByRole('tab',{name:t('Stays','住宿'),exact:true}).click();
      if(enabled){
        step='Dongcheng regional hotel search';
        await p.getByText(t('Dongcheng near a metro stop','东城地铁沿线'),{exact:true}).waitFor();
        const direct=p.getByText(t('You can also book directly with the hotel.','也可以直接向酒店预订。'),{exact:true});
        const stay=await partner('hotel',direct);
        assert.equal(stay.searchParams.get('ss'),'Dongcheng near a metro stop, Beijing');
        assert.ok(stay.searchParams.get('checkin')<stay.searchParams.get('checkout'));
      }else{
        step='Beijing regional plain Booking.com link';
        await control(t('Search on Booking.com','在 Booking.com 查住宿')).waitFor();
        await none();
      }
      step='page errors and unexpected requests';
      assert.deepEqual(errors,[]);
      assert.deepEqual(requests,[]);
      console.log(lang,enabled?'test partners':'empty settings','passed');
    }catch(error){
      console.error(`[partners] language=${lang} configuration=${enabled?'enabled':'empty'} step=${step}`);
      throw error;
    }finally{await context.close()}
  }
}finally{await browser.close()}
