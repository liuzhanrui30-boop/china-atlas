import {openSignInPage,stubGoogleButton} from './google-button-fixture.mjs';
import {fixtureNow} from './browser-clock.mjs';
import {waitForTabAnswer} from './helper-tab-fixture.mjs';
import {planStatusFixture} from './plan-status-fixture.mjs';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync,readdirSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {capabilities,storeOffers} from './store-fixture.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type, X-Atlas-Providers',
  'Access-Control-Allow-Methods':'GET, POST, OPTIONS'};
const origin=config.cloud+'/api/',sync=origin+'sync',status=origin+'plan/status',tab='china-atlas.signin.tab.v1';
const remembered='china-atlas.signin.session.v1';
const room={room:'fixture',owner:true,revision:0,temporary:true};
const success=(route,json)=>route.fulfill({headers,json});
const preflight=route=>route.fulfill({headers,status:204});
export function helperStatus(request,{member=false,pass,...options}={}){
  return planStatusFixture(request,{enabled:true,email:true,verified:true,play:true,playPasses:true,
    subscriptions:member&&!pass?['play']:[],memberUntil:member?(pass?.endsAt??Date.UTC(2034,3,10)):null,
    pass,...options});
}

// A verified account for suites that already have their own recorded answers.
// No changes to the browser's persistent credentials or the app's sign-in code.
export async function signedHelper(page,online=()=>true,member=true){
  const token=randomBytes(32).toString('hex');
  // The current document can still finish guest discovery. The next one
  // restores this tab's credential with a sync read before requesting status.
  let restored=false;
  const intercept=async route=>{
    const req=route.request();
    if(req.method()==='OPTIONS')return preflight(route);
    if(req.url()===status){
      if(req.headers().accept==='application/vnd.atlas.providers+json'){
        assert.equal(req.headers().authorization,undefined);return success(route,helperStatus(req));
      }
      assert.equal(req.headers().accept,'application/vnd.atlas.status+json');
      assert.equal(req.headers().authorization,restored?'Bearer '+token:undefined);
      if(!online())return route.abort();
      return success(route,helperStatus(req,{member:restored&&member}));
    }
    const body=req.postDataJSON();
    if(body.action!=='read'||body.token!==token)return route.fallback();
    if(!online())return route.abort();
    restored=true;
    return success(route,room);
  };
  await page.route(status,intercept);
  await page.route(sync,intercept);
  await page.evaluate(({tab,sync,token})=>sessionStorage.setItem(tab,JSON.stringify({api:sync,key:token,temporary:true})),{tab,sync,token});
  return async()=>{
    await page.unroute(status,intercept);
    await page.unroute(sync,intercept);
    await page.evaluate(tab=>sessionStorage.removeItem(tab),tab);
  };
}

export async function signedHelperVisit(page,online,member){
  const release=await signedHelper(page,online,member);
  // Restore the account on an ordinary page before following a Helper link.
  // The guest page may have confirmed Translate just before the sign-in.
  await page.goto(config.web+'/trips/');
  await page.getByTestId('atlas-ready').waitFor();
  await waitForTabAnswer(page,true);
  return release;
}

export function checkHelperCopy(build){
  let permission=0,privacy=0;
  for(const file of readdirSync(build,{recursive:true})){
    if(!/\.(js|html)$/i.test(file)||file.split(sep).includes('privacy'))continue;
    const source=readFileSync(resolve(build,file),'utf8').replace(/\\u([0-9a-f]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)));
    assert.doesNotMatch(source,/Request human travel specialist|Request tailored help|预约人工定制师|申请定制协助|Request saved on this device/i,file);
    for(const {index} of source.matchAll(/deepseek/gi)){
      // The sole default name on each surface is now the fallback for a
      // server-supplied recipient. Reject extra occurrences even in that chunk.
      assert.match(source.slice(index-1,index+9),/^['"]DeepSeek['"]$/);
      const nearby=source.slice(index+9,index+6400).split(/deepseek/i,1)[0];
      if(/question, this trip and up to 10 recent messages to /.test(nearby)&&nearby.includes('最近最多 10 条消息发给第三方 AI 服务 '))permission++;
      else if(nearby.includes('the trip you ask about to ')&&nearby.includes('你询问的行程发送给 '))privacy++;
      else assert.fail('Unexpected service name in '+file);
    }
  }
  assert.deepEqual([privacy,permission],[1,1],'Only privacy and consent may name the default provider');
}

// Modal transforms affect both size and position. Wait for finite ancestor
// animations, then require two unchanged frame intervals (also covers RN layout).
async function settledBoxes(locator){
  await locator.first().waitFor();
  return locator.evaluateAll(async nodes=>{
    const animations=new Set();
    for(const node of nodes)for(let el=node;el;el=el.parentElement){
      for(const a of el.getAnimations())if(Number.isFinite(a.effect?.getComputedTiming().endTime))animations.add(a);
    }
    await Promise.all([...animations].map(a=>a.finished.catch(()=>{})));
    const sample=()=>nodes.map(el=>el.getBoundingClientRect().toJSON());
    let previous=sample(),stable=0;
    for(let i=0;i<180;i++){
      await new Promise(requestAnimationFrame);
      const current=sample();
      stable=JSON.stringify(current)===JSON.stringify(previous)?stable+1:0;
      if(stable===2)return current;
      previous=current;
    }
    throw Error('Helper layout did not settle');
  });
}

async function fullWidthOnPhone(locator){
  const [box]=await settledBoxes(locator);
  assert.ok(box.width>=44&&box.height>=44);
  assert.ok(await locator.evaluate(el=>{
    if(innerWidth>=720)return true;
    const parent=el.parentElement,style=getComputedStyle(parent),r=parent.getBoundingClientRect();
    const button=el.getBoundingClientRect();
    return Math.abs(button.left-r.left-parseFloat(style.paddingLeft))<1&&
      Math.abs(r.right-button.right-parseFloat(style.paddingRight))<1;
  }),'The action should fill the content width on phones');
}

// Playwright serializes this function for the page. A wrapped space can hang
// past the edge in Chrome. A Chinese run can span several lines without spaces.
export function membershipTextFits(el){
  const doc=el.ownerDocument,{innerWidth,NodeFilter}=doc.defaultView;
  const rect=el.getBoundingClientRect();
  if(!(innerWidth===390&&rect.left>=-1&&rect.right<=innerWidth+1&&
    el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1))return false;
  const walker=doc.createTreeWalker(el,NodeFilter.SHOW_TEXT),range=doc.createRange();
  let measured=false;
  for(let node; (node=walker.nextNode());){
    for(const word of node.data.matchAll(/\S+/gu)){
      range.setStart(node,word.index);
      range.setEnd(node,word.index+word[0].length);
      for(const r of range.getClientRects()){
        if(!(r.left>=rect.left-1&&r.right<=rect.right+1))return false;
        measured=true;
      }
    }
  }
  return measured;
}

// Run directly with node --test tests/helper-browser-fixture.mjs.
if(import.meta.main){
  const {test}=await import('node:test');
  test('membership checks every word and wrapped Chinese fragment within one pixel',()=>{
    const zh='可向小助手提问更多次，每日有上限。';
    function fits({right=371.8,left=16,scrollWidth=358,scrollHeight=186}={}){
      const nodes=[{data:'Daily limits apply. '},{data:'\n '},{data:zh}];
      const seen=[];
      let start,word;
      const range={
        setStart(node,i){start=i},
        setEnd(node,i){word=node.data.slice(start,i)},
        getClientRects(){
          seen.push(word);
          if(/\s/u.test(word))return [{left:371.8,right:376.95}];
          if(word===zh)return [{left:16,right:374},{left,right:200}];
          return [{left:16,right}];
        },
      };
      const ownerDocument={defaultView:{innerWidth:390,NodeFilter:{SHOW_TEXT:4}},
        createTreeWalker:()=>({nextNode:()=>nodes.shift()}),createRange:()=>range};
      const ok=membershipTextFits({ownerDocument,getBoundingClientRect:()=>({left:16,right:374}),
        scrollWidth,clientWidth:358,scrollHeight,clientHeight:186});
      if(ok)assert.deepEqual(seen,['Daily','limits','apply.',zh]);
      return ok;
    }
    assert.equal(fits(),true);
    assert.equal(fits({right:375,left:15,scrollWidth:359,scrollHeight:187}),true);
    assert.equal(fits({right:375.01}),false);
    assert.equal(fits({left:14.99}),false);
    assert.equal(fits({scrollWidth:360}),false);
    assert.equal(fits({scrollHeight:188}),false);
  });
}

// Check the app's own final scroll position. Moving focus or clicking Apply
// before measuring would let the browser scroll the action into view for us.
export async function checkProposalPosition(page){
  await settledBoxes(page.getByTestId(/^helper-(conversation|proposal|composer)$/));
  await page.waitForFunction(()=>{
    const box=id=>document.querySelector('[data-testid="'+id+'"]')?.getBoundingClientRect();
    const body=box('helper-conversation'),card=box('helper-proposal'),composer=box('helper-composer');
    if(!body||!card||!composer||card.top<body.top-1)return false;
    if(card.height>body.height)return card.top<=body.top+14;
    const gap=Math.min(12,body.height-card.height);
    return card.bottom+gap<=Math.min(body.bottom,composer.top)+1;
  });
}

function savedTrip(){
  const days=['arrival','explore','departure'].map((kind,i)=>({kind,date:'2032-04-'+(10+i),city:'beijing',
    stops:[['palace'],['great-wall','beihai'],[]][i]}));
  const preferences={cities:['beijing'],arrival:'beijing',departure:'beijing',budget:'Comfort',people:2,
    start:days[0].date,days:3,pace:'Balanced',interests:['History','Food']};
  days[0].agent={hour:9,note:'Private reminder',original:days[0].stops};
  const id='r7-review';
  return {activeId:id,items:[{id,name:'Beijing · 北京',updatedAt:'2026-04-10T00:00:00.000Z',
    trip:{days,preferences,checked:[],stays:{beijing:'Private address'}},
    bookings:[{id:'train',date:days[0].date,kind:'train',time:'07:30',title:'G123',dayKey:'previous'}],
    spending:{entries:[{id:'e-1',date:days[0].date,category:'food',payer:1,members:[1],amount:1234,title:'Private lunch'}]}
  }]};
}

export const passShots=['unselected','large-text','start','calendar','latest','scheduled','change','pending','ended',
  'active','restore','timed','reminder','delete'];
// Drive the same states in the normal acceptance run and in the screenshot matrix.
export async function exerciseHelper(page,{zh=false,build=resolve('dist/github-pages'),shot=async(_,el)=>el.waitFor(),products=storeOffers(zh).slice(0,2),onChat,playOnly=false}={}){
  const t=(en,cn)=>zh?cn:en;
  const button=(...names)=>page.getByRole('button',{name:t(...names),exact:true}).first();
  const label=(...names)=>page.getByText(t(...names),{exact:true}).first();
  const tap=(...names)=>button(...names).click();
  const close=()=>page.getByRole('button',{name:t('Close','关闭'),exact:true}).last().click();
  const input=page.getByRole('textbox',{name:t('Your trip or question','行程或问题')});
  const report=page.getByRole('button',{name:t('Report this answer','举报此回答'),exact:true});
  const send=()=>tap('Send','发送');
  const ask=async(...names)=>{await input.fill(t(...names));await send()};
  const go=async(path='assistant/')=>{
    await page.goto(config.web+'/'+path);
    await page.getByTestId('atlas-ready').waitFor();
  };
  const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')));
  const initial=savedTrip(),messages=[];
  const openTripOptions=async()=>{
    await go('trips/');
    await page.getByRole('button',{name:zh?/^北京 · 2032年4月10日至12日 · 3 天$/:/^Beijing · 北京/}).first().click();
    await tap('Trip options','行程选项');
  };
  const token=randomBytes(32).toString('hex'),nonce=randomBytes(32).toString('hex');
  let signed=false,offline=false,member=false,free=5,android=false,signOuts=0,configured=true;
  let previewStore=false,accountRequests=0,passState,sales=true,appleSales=false,appStoreURL;
  const checkAllowance=page.viewportSize()?.width===390;
  const recordedLimit=37;
  const numbered=t('Up to 37 Helper questions a day','每天最多可向小助手提问 37 次');
  const fallback=t('More Helper questions. Daily limits apply.','可向小助手提问更多次，每日有上限。');
  let dailyQuestionLimit=recordedLimit;
  const receipt=randomBytes(32).toString('hex'),today=new Date(fixtureNow()+8*3600000).toISOString().slice(0,10),latestDate='2032-05-01';
  assert.equal(today,'2032-04-03');
  const product=products.find(item=>item.type==='pass').product;
  const days=capabilities(products).find(item=>item.product===product).days;
  // The store also returns a valid-looking option with no length on the server.
  const missing={...products.find(item=>item.type==='pass'),product:'unset',name:t('Missing length','未设天数'),duration:'Play'};
  const inventory=[...products,missing];
  const startOn=value=>Date.parse(value+'T00:00:00+08:00');
  const scheduled=value=>({state:'scheduled',product,today,latestDate,startsAt:startOn(value),
    endsAt:startOn(value)+days*86400000});
  const accountId=randomBytes(32).toString('hex');
  const intercept=async route=>{
    const req=route.request();
    if(req.method()==='OPTIONS')return preflight(route);
    if(req.url()===status){
      const reply=()=>helperStatus(req,{member,free,play:sales,apple:appleSales,appStoreURL,
        email:configured,pass:passState,dailyQuestionLimit});
      if(req.headers().accept==='application/vnd.atlas.providers+json'){
        assert.equal(req.headers().authorization,undefined);
        return success(route,reply());
      }
      assert.equal(req.headers().accept,'application/vnd.atlas.status+json');
      assert.equal(req.headers().authorization,signed?'Bearer '+token:undefined);
      if(offline)return route.abort();
      return success(route,reply());
    }
    if(req.url()===origin+'membership/play'){
      const body=req.postDataJSON();
      assert.ok(signed&&previewStore);
      assert.equal(body.token,token);
      if(body.action==='verify'){
        assert.deepEqual(body,{action:'verify',token,language:zh?'zh':'en',purchaseToken:receipt,type:'pass',startDate:'2032-04-10'});
        passState=scheduled(body.startDate);
        return success(route,{member:false,state:'scheduled',passes:[passState]});
      }
      if(body.action==='schedule'){
        assert.deepEqual(body,{action:'schedule',token,language:zh?'zh':'en',product,startsAt:passState.startsAt,startDate:'2032-04-14'});
        passState=scheduled(body.startDate);
        return success(route,{member:false,passes:[passState]});
      }
      assert.equal(body.action,'account');
      accountRequests++;
      return success(route,{obfuscatedAccountId:accountId,supportedProducts:capabilities(inventory).reverse(),
        today,latestDate,passes:passState?[passState]:undefined});
    }
    if(req.url()!==sync&&req.url()!==origin+'plan')return route.fallback();
    const body=req.postDataJSON();
    if(req.url()===sync){
      if(body.action==='challenge'||body.action==='signIn'){
        assert.equal(body.provider,'email');assert.equal(body.email,'visitor@example.org');
        if(body.action==='challenge')return success(route,{nonce});
        assert.equal(body.code,'012345');assert.equal(body.nonce,nonce);
        signed=true;
        return success(route,{token});
      }
      assert.equal(body.token,token);
      if(body.action==='prepareDelete')return success(route,passState?{playMember:false,playPass:true}:{playMember:true});
      if(body.action==='signOutAll'){
        if(++signOuts===1)return success(route,{});
        signed=false;
        return success(route,{signedOut:true});
      }
      assert.equal(body.action,'read');
      assert.equal(body.backup,true);
      if(playOnly)signed=true;
      return success(route,{...room,backupAccount:accountId});
    }
    assert.ok(signed&&!offline&&(member||free>0));
    assert.equal(body.token,token);
    assert.equal(body.trip.kind,'city');
    assert.doesNotMatch(JSON.stringify(body.trip),/Private|Beijing · 北京|G123|address|booking|spending|note/i);
    messages.push(body);
    if(!member)free--;
    if(messages.length===2||messages.length===3){
      const trip=structuredClone(body.trip);
      trip.days[1].stops=['great-wall'];
      trip.days[1].edited=true;
      trip.needs.lessWalking=true;
      trip.times['2032-04-11']={'visit:great-wall':{minutes:90}};
      const locked=t('Day 1 was left unchanged.','第 1 天保持原样。');
      return success(route,{content:locked+' '+t('Leave the afternoon free after the Great Wall.','游览长城后，下午留空。'),
        proposal:{trip,changes:[
          t('Day 2 · Beijing · Mutianyu Great Wall · Beihai Park → Beijing · Mutianyu Great Wall',
            '第 2 天 · 北京 · 慕田峪长城 · 北海公园 → 北京 · 慕田峪长城'),
          t('Day 2 · Mutianyu Great Wall 90 min','第 2 天 · 慕田峪长城 90 分钟'),locked]}});
    }
    return success(route,messages.length===1?{topics:['Payments'],content:t(
      'Link a bank card in Alipay or WeChat before you leave. Check fees with your bank and carry some cash as a backup.',
      '出发前在支付宝或微信绑定银行卡，向银行确认手续费。随身带少量现金备用。')}:
      {content:t('Check the last return bus before heading up the wall.','上长城前先确认末班返程车的时间。')});
  };
  const api=origin+'**';
  await page.route(api,intercept);
  // Test-only platform substitution in local JS responses. No device purchase,
  // server flag, runtime query parameter or alternate production build.
  const scripts=config.web+'/**/*.js*';
  const preview=async route=>{
    const path=decodeURIComponent(new URL(route.request().url()).pathname.slice(new URL(config.web+'/').pathname.length));
    const file=resolve(build,path);
    if(!android||!file.startsWith(build+sep)||!file.endsWith('.js'))return route.fallback();
    const js=readFileSync(file,'utf8');
    if(!js.includes('atlas-web-membership'))return route.fallback();
    const adapter=previewStore?
      `(globalThis.__recordedStore??={available:true,products:async()=>${JSON.stringify(inventory)},owned:async()=>[{product:${JSON.stringify(product)},type:"pass",purchaseToken:${JSON.stringify(receipt)}}],buy:async(item,id)=>{if(item.type!=="pass"||id!==${JSON.stringify(accountId)})throw Error("Unexpected purchase");return ${JSON.stringify(receipt)}}})`:
      '"atlas-device-membership"';
    const body=js.replace(/(["'])atlas-web-membership\1/,()=>adapter);
    assert.notEqual(body,js,'Missing membership channel in the export');
    return route.fulfill({contentType:'application/javascript',body});
  };
  await page.route(scripts,preview);
  const used=label('Free questions used','免费提问次数已用完');
  const membership=button('Membership','会员');
  const backupQuestion=label('Back up your trips?','备份你的行程？');
  async function declineBackup(){
    await backupQuestion.waitFor();
    await label('Bookings and notes are backed up only if you switch that on. Never enter document numbers. Stop backup or delete copies in Settings.',
      '只有你打开开关后，才会备份预订和备注。请勿填写证件号码。可在设置中停止备份或删除副本。').waitFor();
    await button('Back up','备份').waitFor();
    await tap('Not now','暂不');
    await backupQuestion.waitFor({state:'detached'});
  }
  const quiet=async()=>{
    await used.waitFor();
    await settledBoxes(membership);
    assert.equal(await page.getByTestId('atlas-web-membership').count(),0);
    assert.equal(await page.getByTestId('atlas-device-membership').count(),0);
    assert.equal(await page.getByText(zh?/还可免费提问/:/free questions? left/).count(),0);
  };
  async function checkPlay(){
    const settings=async()=>{await go('');await tap('Account and settings','账号与设置');await tap('Settings','设置')};
    android=true;await go();
    if(playOnly)await declineBackup();
    await quiet();await membership.click();
    await shot('R7-membership-android',label('Membership isn’t available yet. No payment is needed.','会员服务暂未开放，无需付款。'),true);
    assert.equal(await button('Join','开通会员').count(),0);
    if(playOnly){
      // Wait for the lazy backup controller on the next load before checking absence.
      await settings();
      await button('Trip backup · Off','行程备份 · 已关闭').waitFor();
      assert.equal(await backupQuestion.count(),0);
    }
    previewStore=true;
    const options=page.getByRole('radio');
    // Simulate larger text on the *rendered* offer sheet. Keep the actual
    // Android font-scale check in the release checklist.
    const scaleText=(large,anchor=options.first())=>anchor.evaluate((row,large)=>{
      const sheet=row.closest('[data-sheet],[data-dialog]');
      if(!sheet)throw Error('Missing membership sheet');
      for(const el of sheet.querySelectorAll('*')){
        if(large&&[...el.childNodes].some(n=>n.nodeType===Node.TEXT_NODE&&n.textContent.trim())){
          const style=getComputedStyle(el),size=parseFloat(style.fontSize),height=parseFloat(style.lineHeight);
          el.dataset.priorSize=el.style.fontSize;
          el.dataset.priorHeight=el.style.lineHeight;
          el.style.fontSize=size*1.4+'px';
          if(Number.isFinite(height))el.style.lineHeight=height*1.4+'px';
        }else if(!large&&el.hasAttribute('data-prior-size')){
          el.style.fontSize=el.dataset.priorSize;el.style.lineHeight=el.dataset.priorHeight;
          delete el.dataset.priorSize;delete el.dataset.priorHeight;
        }
      }
    },large);
    async function offerLayout(benefit,termsLine){
      await options.nth(1).waitFor();
      assert.equal(await options.count(),2);
      await tap('Terms','条款');
      const terms=page.getByText(zh?/会员仅限一个账号使用/:/Membership is for one account/).last();
      await terms.waitFor();
      assert.ok((await terms.innerText()).includes(termsLine));
      const lines=[options.first().getByText(benefit,{exact:true}),options.nth(1).getByText(benefit,{exact:true}),terms];
      const normal=await lines[0].evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
      for(const large of [false,true]){
        if(large)await scaleText(true);
        const boxes=await settledBoxes(options);
        assert.ok(boxes.every(b=>b.width>=44&&b.height>=44&&b.left>=-1&&b.right<=391));
        for(const row of await options.all()){
          const label=await row.getAttribute('aria-label');
          assert.ok(label.includes(benefit));
          assert.ok(!label.includes(benefit===fallback?numbered:fallback));
        }
        if(large)assert.ok(await lines[0].evaluate(el=>parseFloat(getComputedStyle(el).fontSize))>=normal*1.39);
        for(const line of lines){
          await line.scrollIntoViewIfNeeded();
          await settledBoxes(line);
          assert.ok(await line.evaluate(membershipTextFits),'Clipped membership text · '+benefit+' · '+(large?'140%':'100%'));
        }
      }
      await scaleText(false);
      await tap('Terms','条款');
      await terms.waitFor({state:'detached'});
      await label('Membership is optional. You can plan and save trips for free.','会员为可选服务。规划和保存行程免费。').scrollIntoViewIfNeeded();
    }
    // Only the legacy offer layout exercises a response without the daily limit.
    dailyQuestionLimit=null;
    if(checkAllowance){
      await go();await quiet();await membership.click();
      await offerLayout(fallback,t('Daily question limits apply.','每日提问有上限。'));
      dailyQuestionLimit=recordedLimit;
    }
    await go();await quiet();await membership.click();
    await options.nth(1).waitFor();
    await settledBoxes(options);
    assert.equal(await options.count(),2);
    assert.ok(accountRequests>0);
    const byKind=[products.find(p=>p.type==='pass'),products.find(p=>p.type==='subscription')];
    assert.equal(await page.getByText(missing.name,{exact:true}).count(),0);
    await label('Membership is optional. You can plan and save trips for free.','会员为可选服务。规划和保存行程免费。').waitFor();
    await options.nth(1).getByText(byKind[1].renewal,{exact:true}).waitFor();
    await options.nth(1).getByText(t('Renews automatically until you cancel in Google Play.','订阅将自动续订，可随时在 Google Play 取消。'),{exact:true}).waitFor();
    if(checkAllowance)await offerLayout(numbered,numbered);
    await shot('M1-unselected',options.first(),true);
    for(const [i,product] of byKind.entries()){
      const row=options.nth(i);
      assert.equal(await row.getAttribute('aria-checked'),'false');
      assert.ok((await row.getAttribute('aria-label')).includes(product.name));
      assert.ok((await row.getAttribute('aria-label')).includes(checkAllowance?numbered:fallback));
      await row.getByText(checkAllowance?numbered:fallback,{exact:true}).waitFor();
      await row.getByText(product.price,{exact:true}).waitFor();
      if(product.type==='pass'){
        const length=days+t(' days',' 天');
        await row.getByText(length,{exact:true}).waitFor();
        for(const text of [await row.getAttribute('aria-label'),await row.innerText()]){
          assert.ok(text.includes(length)&&text.indexOf(length)<text.indexOf(product.price));
        }
      }
      assert.ok(await row.evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+1&&
          [el,...el.querySelectorAll('*')].every(x=>x.scrollWidth<=x.clientWidth+1||!x.clientWidth);
      }),'Membership option or text exceeds its row');
    }
    dailyQuestionLimit=recordedLimit;
    assert.equal(await button('Join','开通会员').count(),0);
    assert.equal(await button('Get pass','购买通行证').count(),0);
    await options.nth(1).click();
    await fullWidthOnPhone(button('Join','开通会员'));
    await fullWidthOnPhone(button('Restore purchases','恢复购买'));
    await options.first().click();
    const pass=button('Get pass','购买通行证');
    await fullWidthOnPhone(pass);
    assert.equal(await options.first().getAttribute('aria-checked'),'true');
    await label('Ends by itself. No renewal.','到期自动结束，不会续订。').waitFor();
    await shot('R7-membership-products',pass,true);
    await scaleText(true);await settledBoxes(options);
    await options.first().scrollIntoViewIfNeeded();await shot('M1-large-text',options.first(),true);
    await scaleText(false);
    const field=button('Pass start date','通行证生效日期');
    assert.equal(await page.getByRole('textbox',{name:t('Pass start date','通行证生效日期')}).count(),0);
    const selected=(en,cn)=>field.getByText(t(en,cn),{exact:true}).waitFor();
    const todayButton=button('Start today','今天生效'),suggest=button('Use trip start','按行程开始日');
    const tripDate=['Apr 10, 2032','2032年4月10日'];
    await selected(...tripDate);
    await suggest.scrollIntoViewIfNeeded();
    const [a]=await settledBoxes(todayButton),[b]=await settledBoxes(suggest);
    assert.ok([a,b].every(rect=>rect.width>=44&&rect.height>=44));
    assert.ok(b.left>=a.right+4||b.top>=a.bottom+4,'Pass date shortcuts need a gap');
    await shot('M1-start',suggest,true);
    await todayButton.click();await selected('Apr 3, 2032','2032年4月3日');
    await suggest.click();await selected(...tripDate);
    await field.click();
    const picked=button(...tripDate),prev=button('Previous month','上个月'),next=button('Next month','下个月');
    const [cell]=await settledBoxes(picked);
    assert.ok(cell.width>=44&&cell.height>=44);
    assert.equal(await picked.getAttribute('aria-pressed'),'true');
    assert.ok(await prev.isDisabled());
    assert.ok(await button('Apr 2, 2032','2032年4月2日').isDisabled());
    assert.ok(await button('Apr 3, 2032','2032年4月3日').isEnabled());
    await shot('M1-calendar',picked,true);
    await next.click();
    const limit=button('May 1, 2032','2032年5月1日');
    await limit.waitFor();assert.ok(await next.isDisabled());
    assert.ok(await button('May 2, 2032','2032年5月2日').isDisabled());
    await shot('M1-latest',limit,true);
    await limit.click();await selected('May 1, 2032','2032年5月1日');
    await suggest.click();await selected(...tripDate);
    await pass.click();
    const change=button('Change start date','更改生效日期');
    await label('Your pass starts on Apr 10, 2032','通行证将于 2032年4月10日 生效').waitFor();
    const aligned=async control=>{
      const links=[control,button('Restore purchases','恢复购买'),button('Terms','条款')];
      const edges=[];
      for(const link of links){
        const [box]=await settledBoxes(link);
        assert.ok(box.width>=44&&box.height>=44);
        edges.push(await link.evaluate(node=>{
          const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
          const range=document.createRange();
          range.selectNodeContents(walker.nextNode());
          const text=range.getBoundingClientRect(),target=node.getBoundingClientRect();
          if(text.left<target.left-1||text.right>target.right+1||target.left<0||target.right>innerWidth+1)
            throw Error('Membership link text or target is clipped');
          return text.left;
        }));
      }
      assert.ok(Math.max(...edges)-Math.min(...edges)<=1,'Text button left edges: '+edges);
    };
    await aligned(change);
    await scaleText(true,change);
    try{await aligned(change)}finally{await scaleText(false,change)}
    await shot('M1-scheduled',change,true);
    assert.equal(await pass.count(),0);assert.equal(await options.count(),0);
    await change.click();await selected(...tripDate);
    const cancel=button('Cancel','取消');
    await aligned(cancel);
    await scaleText(true,cancel);
    try{await aligned(cancel)}finally{await scaleText(false,cancel)}
    const saveStart=button('Save start date','保存生效日期');
    assert.ok(await saveStart.isDisabled());
    await field.click();await button('Apr 14, 2032','2032年4月14日').click();
    await selected('Apr 14, 2032','2032年4月14日');
    await shot('M1-change',saveStart,true);await saveStart.click();
    await label('Your pass starts on Apr 14, 2032','通行证将于 2032年4月14日 生效').waitFor();
    for(const [state,en,cn] of [
      ['pending','Waiting for Google Play to confirm.','等待 Google Play 确认。'],
      ['ended','Your pass ended. Waiting for Google Play.','通行证已到期，等待 Google Play 确认。']
    ]){
      passState=state==='pending'?{product,state}:
        {product,today,latestDate,state,startsAt:startOn(today)-days*86400000,endsAt:startOn(today)};
      await go();await quiet();await membership.click();
      await shot('M1-'+state,label(en,cn),true);
      for(const control of [pass,options,change])assert.equal(await control.count(),0);
    }
    // A restored midnight pass and a purchase completed during the day.
    const end=startOn('2032-04-10');
    passState={product,today,latestDate,state:'active',startsAt:end-days*86400000,endsAt:end};member=true;
    await settings();
    const last=t('Last day: Apr 9, 2032','最后可用日：2032年4月9日');
    const active=page.getByText(last,{exact:true}).first();
    await active.scrollIntoViewIfNeeded();await shot('M1-active',active,true);
    await tap('Your membership','我的会员');
    await page.getByTestId('atlas-device-membership').waitFor();
    if(checkAllowance){
      await tap('Terms','条款');
      await button('Read full terms','阅读完整使用条款').waitFor();
      await page.getByText(zh?/会员仅限一个账号使用。每天最多可向小助手提问 37 次/:/Membership is for one account. Up to 37 Helper questions a day/).waitFor();
      await tap('Terms','条款');
    }
    await page.getByText(last,{exact:true}).last().waitFor();
    for(const control of [pass,options,change])assert.equal(await control.count(),0);
    const restore=button('Restore purchases','恢复购买');
    const [box]=await settledBoxes(restore);
    assert.ok(box.width>=44&&box.height>=44);
    assert.match(await restore.evaluate(el=>getComputedStyle(el).backgroundColor),/^(transparent|rgba\(0, 0, 0, 0\))$/);
    await shot('M1-restore',restore,true);
    const offset=(12*60+30)*60000;
    passState.startsAt+=offset;passState.endsAt+=offset;
    await settings();
    const timed=t('Ends Apr 10, 2032 at 12:30 China time','通行证有效期至 2032年4月10日 12:30（中国时间）');
    await page.getByText(timed,{exact:true}).first().waitFor();
    await tap('Your membership','我的会员');await restore.waitFor();
    await shot('M1-timed',page.getByText(timed,{exact:true}).last(),true);
    await close();await tap('Delete account','删除账号');
    const restoreNotice=page.getByText(zh?/同一 Google 账号可恢复/:/remaining pass days with the same Google account/);
    await restoreNotice.scrollIntoViewIfNeeded();await shot('M1-delete',restoreNotice,true);
    assert.equal(await page.getByText(zh?/继续扣费/:/keep charging/).count(),0);
    assert.equal(await button('Manage Google Play subscriptions','管理 Google Play 订阅').count(),0);
    await tap('Cancel','取消');
    await page.evaluate(()=>localStorage.removeItem('china-atlas:departure-reminder-v1'));
    await openTripOptions();await tap('Prepare','行前准备');
    const reminder=page.getByText(timed,{exact:true});
    await reminder.scrollIntoViewIfNeeded();await shot('M1-reminder',reminder,true);
    assert.equal(await page.getByText(zh?/出发前购买通行证/:/Buying a pass and signing in/).count(),0);
    passState=undefined;
  }
  try{
    await page.evaluate(({initial,tab,remembered})=>{
      localStorage.removeItem(remembered);
      sessionStorage.removeItem(tab);
      for(const k of ['helper-consent-v1','region-plans-v1','trip-focus-v1','backup-state-v1','backup-copies-v1'])localStorage.removeItem('china-atlas:'+k);
      localStorage.setItem('china-atlas:trips-v2',JSON.stringify(initial));
    },{initial,tab,remembered});
    if(playOnly){
      free=0;
      await page.evaluate(({tab,sync,token})=>sessionStorage.setItem(tab,JSON.stringify({api:sync,key:token,temporary:true})),{tab,sync,token});
      await go('trips/');
      await waitForTabAnswer(page,true);
      await checkPlay();
      return;
    }
    // A guest can exchange a trip and read all notices before sign-in.
    sales=false;
    await openTripOptions();
    await tap('Share this itinerary','分享这份行程');await tap('Show link','查看链接');
    const sharedURL=new URL(await page.getByText(/^https:.*#trip=/).first().innerText());
    assert.match(sharedURL.hash,/^#trip=/);
    assert.equal(sharedURL.search,'');
    assert.ok(sharedURL.href.startsWith(config.web+'/guides/'));
    assert.doesNotMatch(sharedURL.pathname,/2032|Private|G123/);
    assert.doesNotMatch(decodeURIComponent(sharedURL.hash),/Private|G123/);
    await go('');
    await tap('Account and settings','账号与设置');
    await page.getByRole('button',{name:zh?/迁移行程.*无需登录/:/Transfer itinerary.*without signing in/}).click();
    await button('Copy trip code','复制迁移码').waitFor();
    const paste=page.getByRole('textbox',{name:t('Paste trip code','粘贴迁移码')});
    await paste.fill(sharedURL.href);
    await button('Save as new trip','另存为新行程').waitFor();
    await paste.fill('#journey=1.gx.2032-12-30.01.2.Comfort.smart.0.');
    await button('Preview regional trip','预览地区行程').waitFor();
    assert.deepEqual(await data(),initial);
    await go('');
    await tap('Account and settings','账号与设置');
    const [termsBox]=await settledBoxes(button('Terms of use','使用条款'));
    assert.ok(termsBox.width>=44&&termsBox.height>=44);
    // AgencyPrivacy checks the public recipient when this sheet opens. Keep
    // every other visit (including Helper itself) under the external URL check.
    const agencyStatus=origin+'support/agency';
    await page.route(agencyStatus,route=>route.request().method()==='GET'
      ?success(route,{agency:null}):route.fallback(),{times:1});
    const [agency]=await Promise.all([page.waitForResponse(agencyStatus),tap('Privacy and credits','隐私与素材来源')]);
    assert.equal(agency.status(),200);
    assert.equal(agency.request().method(),'GET');
    const publicHeaders=await agency.request().allHeaders();
    for(const name of ['authorization','cookie','referer'])assert.equal(publicHeaders[name],undefined);
    assert.deepEqual(await agency.json(),{agency:null});
    for(const control of [button('Terms of use','使用条款'),button('Privacy policy','隐私政策'),
      button('Help and feedback','帮助与反馈'),button('Open-source licences','开源许可'),button('Photo credits','照片来源')]){
      const [box]=await settledBoxes(control);
      assert.ok(box.width>=44&&box.height>=44);
    }
    await tap('Terms of use','使用条款');
    await page.getByText(zh?/你可以免费浏览地图/:/You can explore the map/).waitFor();
    assert.equal(await page.getByText(zh?/删除账号不会取消订阅/:/Deleting your account does not cancel a subscription/).count(),0);
    sales=true;
    await close();
    await page.route(agencyStatus,route=>route.request().method()==='GET'
      ?success(route,{agency:null}):route.fallback(),{times:1});
    await tap('Privacy and credits','隐私与素材来源');
    await tap('Terms of use','使用条款');
    await page.getByText(zh?/删除账号不会取消订阅/:/Deleting your account does not cancel a subscription/).waitFor();
    if(checkAllowance)await page.getByText(numbered,{exact:false}).waitFor();
    await tap('Open-source licences','开源许可');
    await page.getByText(/Copyright .*Meta Platforms/).first().waitFor();
    await tap('Open-source licences','开源许可');
    await tap('Photo credits','照片来源');
    await label('Sight photography','景点摄影').waitFor();
    sales=false;
    await go();
    await label('5 free questions','免费提问 5 次').waitFor();
    assert.equal(await membership.count(),0);
    assert.equal(accountRequests,0);
    sales=true;
    await go();
    const start=button('Sign in to ask','登录后提问');
    await label('5 free questions, then membership','免费提问 5 次，之后需开通会员').waitFor();
    await button('Remove trip','移除行程').getByText(zh?'北京':initial.items[0].name,{exact:true}).waitFor();
    assert.equal((await data()).items[0].name,'Beijing · 北京');
    await fullWidthOnPhone(start);
    await shot('R7-signed-out',start);
    await tap('Make it more relaxed','安排轻松一点');
    assert.equal(await input.inputValue(),t('Make it more relaxed','安排轻松一点'));
    await input.fill('');
    await tap('Remove trip','移除行程');await tap('Attach trip','附上行程');
    const question=t('How can I pay in China?','在中国旅行怎么支付？');
    const warning=label('AI-generated answers can be wrong. Check tickets and opening hours.','回答由 AI 生成，可能有误。请核对门票和开放时间。');
    const deviceSession=()=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),remembered);
    async function signIn(picture){
      await start.click();
      const keep=page.getByRole('switch',{name:t('Keep me signed in on this device','在此设备上保持登录'),exact:true});
      const [box]=await settledBoxes(keep);
      assert.ok(box.width>=44&&box.height>=44);
      assert.equal(await keep.getAttribute('aria-checked'),'false');
      assert.equal(await button('Continue with Google','使用 Google 登录').count(),0);
      if(picture)await shot('R7-sign-in',keep,true);
      await page.getByLabel(t('Email address','电子邮箱'),{exact:true}).fill('visitor@example.org');
      await keep.click();
      assert.equal(await keep.getAttribute('aria-checked'),'true');
      await tap('Send email code','发送邮箱验证码');
      await page.getByLabel(t('Six-digit code','六位验证码'),{exact:true}).fill('012345');
      await tap('Sign in','登录');
      if(picture)await declineBackup();
      await warning.waitFor();
      assert.equal((await deviceSession()).key,token);
      assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),tab),null);
    }
    await input.fill(question);await signIn(true);
    assert.equal(await input.inputValue(),question);
    await send();
    const decisions=await settledBoxes(page.getByRole('button',{name:/^(Agree|Not now|同意|暂不)$/}));
    await shot('R7-consent',button('Agree','同意'));
    assert.equal(decisions.length,2);
    assert.ok(decisions.every(b=>b.width>=44&&b.height>=44));
    const [a,b]=decisions;
    assert.ok(Math.abs(a.top-b.top)<1&&Math.abs(a.width-b.width)<1&&Math.abs(a.height-b.height)<1);
    assert.ok(a.right<b.left||b.right<a.left);
    await tap('Not now','暂不');
    assert.equal(await input.inputValue(),question);assert.equal(messages.length,0);
    await send();await tap('Agree','同意');await report.first().waitFor();
    assert.equal(messages.length,1);assert.deepEqual(messages[0].messages,[{role:'user',content:question}]);
    const [flag]=await settledBoxes(report);
    assert.ok(flag.width>=44&&flag.height>=44);
    assert.equal(await report.first().innerText(),'');
    await shot('23-answer',report.first(),true);
    if(onChat){
      await settledBoxes(button('New chat','新对话').or(label(question,question)));
      await onChat(question);
    }
    await report.first().click();await shot('24-report',label('Send report','提交举报'),true);await close();
    await ask('Make it more relaxed','安排轻松一点');
    const apply=button('Apply','应用');
    await apply.waitFor();
    const card=page.getByTestId('helper-proposal');
    for(const title of [t('Before','原来'),t('After','调整后'),t('Day 2 · Sun, Apr 11','第 2 天 · 4月11日 周日')])
      assert.equal(await card.getByText(title,{exact:true}).count(),1);
    const summary=await card.innerText();
    assert.equal(summary.split(t('Sun, Apr 11','4月11日 周日')).length,2);
    assert.doesNotMatch(summary,/2032-|Beijing|北京/);
    assert.match(await card.getByTestId('proposal-before-2').innerText(),
      zh?/慕田峪长城\s*\n北海公园（已移除）/:/Mutianyu Great Wall\s*\nBeihai Park \(removed\)/);
    const after=await card.getByTestId('proposal-after-2').innerText();
    assert.match(after,zh?/慕田峪长城 1 小时 30 分钟/:/Mutianyu Great Wall 1 hr 30 min/);
    assert.doesNotMatch(after,/北海公园|Beihai Park/);
    assert.equal(await page.getByText(zh?/还可免费提问/:/free questions? left/).count(),0);
    await page.getByText(zh?/1 小时 30 分钟.*缆车/:/1 hr 30 min.*cable car/).first().waitFor();
    assert.equal(await page.getByText(zh?/第 1 天保持原样/:/Day 1 was left unchanged/).count(),1);
    await checkProposalPosition(page);
    const [labelBox]=await settledBoxes(button('Remove trip','移除行程'));
    const [conversation]=await settledBoxes(page.getByTestId('helper-conversation'));
    assert.ok(conversation.y>=labelBox.y+labelBox.height+7,'space below the trip label');
    await shot('R7-proposal',apply,true);
    const prior=await data();
    assert.deepEqual(prior,initial);
    await apply.click();
    const undo=button('Undo','撤销');await undo.waitFor();
    await label('Check this booking · G123','请核对预订 · G123').waitFor();
    await undo.scrollIntoViewIfNeeded();await shot('R7-applied',undo,true);
    const updated=(await data()).items[0];
    assert.deepEqual(updated.trip.days[1].stops,['great-wall']);
    assert.equal(updated.trip.days[1].timing['visit:great-wall'].minutes,90);
    assert.deepEqual(updated.spending,prior.items[0].spending);
    assert.deepEqual(updated.bookings,prior.items[0].bookings);
    assert.deepEqual(updated.trip.stays,prior.items[0].trip.stays);
    assert.deepEqual(updated.trip.days[0],prior.items[0].trip.days[0]);
    await undo.click();await undo.waitFor({state:'detached'});assert.deepEqual(await data(),prior);
    await ask('Leave day two lighter','第二天轻松一点');
    await tap('Keep as is','保持原样');assert.deepEqual(await data(),prior);
    await shot('R7-two-left',label('2 free questions left','还可免费提问 2 次'),true);
    await ask('What should I check at Mutianyu?','去慕田峪要留意什么？');
    await label('1 free question left','还可免费提问 1 次').waitFor();
    await ask('How do I get back?','怎么回去？');
    const web=label('Trip passes are sold in the Android app.','旅行通行证在安卓应用中出售。');
    await shot('R7-membership-web',web,true);
    assert.equal(await button('Get pass','购买通行证').count(),0);
    assert.equal(await button('Restore purchases','恢复购买').count(),0);
    assert.equal(await page.getByRole('radio').count(),0);
    assert.equal(messages.length,5);assert.equal(await button('Join','开通会员').count(),0);
    await tap('Terms','条款');await button('Privacy','隐私').waitFor();
    await close();await report.nth(4).waitFor();assert.equal(await report.count(),5);
    await quiet();
    await shot('R7-free-used',membership,true);
    const blocked=t('Which bus?','坐哪趟车？');
    await input.fill(blocked);await send();await web.waitFor();assert.equal(messages.length,5);
    await close();await quiet();
    const selectTab=(...names)=>page.getByRole('tab',{name:t(...names),exact:true}).click();
    for(let i=0;i<2;i++){
      assert.equal(await input.inputValue(),blocked);
      await selectTab('Trips','行程');
      await input.waitFor({state:'detached'});
      await selectTab('Helper','小助手');
      await quiet();
      assert.equal(await input.inputValue(),blocked);
    }
    await membership.click();await web.waitFor();await close();await quiet();
    assert.equal(await input.inputValue(),blocked);
    await ask('What have I booked?','我订了什么？');
    await label('Needs review','需要核对').waitFor();
    await page.getByText(/G123/).first().waitFor();
    await close();await quiet();assert.equal(messages.length,5);
    sales=false;await go();await used.waitFor();
    assert.equal(await membership.count(),0);
    assert.equal(await page.getByTestId('atlas-web-membership').count(),0);
    await input.fill(blocked);assert.ok(await button('Send','发送').isDisabled());
    assert.equal(accountRequests,0);
    const iphone=button('Buy membership in the iPhone app.','可在 iPhone 应用中购买会员。');
    assert.equal(await iphone.count(),0);
    appStoreURL='https://apps.apple.com/app/id123456';
    await go();await used.waitFor();
    assert.equal(await membership.count(),0);
    assert.equal(await iphone.count(),0);
    assert.equal(await page.getByTestId('atlas-web-membership').count(),0);
    assert.equal(accountRequests,0);
    // Even with a visible Play offer, the listing alone cannot sell on iPhone.
    sales=true;
    await go();await quiet();await membership.click();await web.waitFor();
    assert.equal(await iphone.count(),0);
    await close();assert.equal(accountRequests,0);
    sales=false;appleSales=true;
    await go();await membership.click();await iphone.waitFor();
    assert.equal(await web.count(),0);
    assert.equal(await button('Join','开通会员').count(),0);
    assert.equal(await button('Restore purchases','恢复购买').count(),0);
    assert.equal(await page.getByRole('radio').count(),0);
    await close();assert.equal(accountRequests,0);
    appleSales=false;appStoreURL=undefined;
    sales=true;
    await checkPlay();
    previewStore=false;android=false;member=true;await go();await warning.waitFor();
    await ask('Which bus?','坐哪趟车？');await shot('R7-member',report.first(),true);
    assert.equal(messages.length,6);
    assert.equal(await page.getByText(zh?/还可免费提问/:/free questions? left/).count(),0);
    offline=true;await go();
    await shot('R7-no-connection',label('No connection. Your trip and guides are available offline.','暂无网络，行程和攻略仍可使用。'));
    await input.fill(t('Which bus?','坐哪趟车？'));assert.ok(await button('Send','发送').isDisabled());assert.equal(messages.length,6);
    // An unavailable status keeps the last known Helper and its local tools.
    await label('About this trip','关于这趟行程').waitFor();
    await button('Travel tools','旅行工具').waitFor();
    await tap('Remove trip','移除行程');
    await label('Travel tools','旅行工具').waitFor();
    await button('Station finder','车站查询').waitFor();
    assert.equal(await label('About this trip','关于这趟行程').count(),0);
    assert.equal(await label('Try asking','可以这样问').count(),0);
    await tap('Attach trip','附上行程');
    offline=false;await tap('Check connection','重新检查连接');await warning.waitFor();
    assert.equal(await input.inputValue(),t('Which bus?','坐哪趟车？'));
    await go('');await tap('Account and settings','账号与设置');await tap('Settings','设置');
    const all=button('Sign out on all devices','在所有设备上退出登录');
    await button('Your membership','我的会员').waitFor();
    await label('Member through Apr 10, 2034','会员有效期至 2034年4月10日').waitFor();
    const remove=button('Delete account','删除账号');
    const details=button('Sign-in details','登录说明');
    const duration=label('This sign-in lasts up to 30 days.','本次登录最长有效期为 30 天。');
    const sessionWarning=label('You may stay signed in for up to 30 days. Sign out on all devices when online.','登录可能仍然有效，最长 30 天。联网后请在所有设备上退出登录。');
    const deletion=page.getByText(zh?/操作不可撤销。/:/Other people’s saved copies and local trips remain/);
    const manage=button('Manage Google Play subscriptions','管理 Google Play 订阅');
    const backup=button('Trip backup · Off','行程备份 · 已关闭');
    await backup.waitFor();
    assert.equal(await backup.getAttribute('aria-expanded'),'false');
    assert.equal(await button('Download my data','下载我的数据').count(),0);
    await page.getByRole('switch',{name:t('Keep me signed in on this device','在此设备上保持登录'),exact:true}).waitFor();
    await button('Sign out','退出登录').waitFor();
    for(const hidden of [duration,sessionWarning,deletion])assert.equal(await hidden.count(),0);
    const [manageBox]=await settledBoxes(manage);
    assert.ok(manageBox.width>=44&&manageBox.height>=44);
    await remove.scrollIntoViewIfNeeded();await shot('R7-account-settings',remove,true);
    assert.equal(await button('Back up sign-in key','备份登录密钥').count(),0);
    const [box]=await settledBoxes(details);
    assert.ok(box.width>=44&&box.height>=44);
    await details.click();await duration.waitFor();
    assert.equal(await sessionWarning.count(),0);
    await tap('Hide sign-in details','收起登录说明');await duration.waitFor({state:'detached'});
    await remove.click();
    const confirm=button('Confirm · Delete account','确认 · 删除账号');
    await deletion.waitFor();await manage.waitFor();await confirm.waitFor();
    assert.equal(await page.getByRole('button',{name:t('Manage Google Play subscriptions','管理 Google Play 订阅'),exact:true}).count(),1);
    assert.equal(await page.getByText(zh?/删除账号将移除个人备份/:/Deletion removes your account, personal backups/).count(),1);
    const cancel=button('Cancel','取消');
    await cancel.scrollIntoViewIfNeeded();await shot('S2b-delete-confirmation',confirm,true);
    await cancel.click();await remove.waitFor();
    for(const hidden of [deletion,confirm])assert.equal(await hidden.count(),0);
    await manage.waitFor();
    await tap('Withdraw consent','撤回同意');
    await page.waitForFunction(key=>!localStorage.getItem(key),remembered);
    await close();signed=false;await go();await signIn(false);
    await ask('What should I pack?','需要带什么？');await tap('Not now','暂不');
    assert.equal(messages.length,6);
    await go('');await tap('Account and settings','账号与设置');await tap('Settings','设置');
    await all.click();
    await label('Couldn’t sign out on all devices. Check your connection and try again.','未能在所有设备上退出登录，请联网后重试。').waitFor();
    await sessionWarning.waitFor();
    await all.click();await label('Signed out on all devices. Trips, bookings, notes and unsynced changes stay on this device.','已在所有设备上退出登录。行程、预订、备注和未同步的更改会保留在本机。').waitFor();
    assert.equal(await sessionWarning.count(),0);
    assert.equal(await page.evaluate(tab=>sessionStorage.getItem(tab),tab),null);
    assert.equal(await deviceSession(),null);
    const saved=await data();
    await waitForTabAnswer(page,true);
    configured=false;await go();
    const helper=page.getByRole('tab',{name:t('Helper','小助手'),exact:true,selected:true});
    await helper.waitFor();
    await label('Questions aren’t open yet. Your trip and guides are available offline.','提问暂未开放，行程和攻略仍可使用。').waitFor();
    await button('Offline phrases','离线短语').waitFor();
    await waitForTabAnswer(page,false);
    await selectTab('Trips','行程');
    await selectTab('Translate','翻译');
    const translate=page.getByRole('tab',{name:t('Translate','翻译'),exact:true,selected:true});
    await translate.waitFor();
    await label('Quick phrases · offline','常用语 · 离线').first().waitFor();
    const editor=page.getByRole('textbox',{name:t('Text to translate','要翻译的内容'),exact:true});
    const phrase=t('A quiet table, please','请给我一个安静的座位');
    await editor.fill(phrase);
    assert.equal(await input.count(),0);
    assert.equal(await button('Travel tools','旅行工具').count(),0);
    assert.equal(await label('About this trip','关于这趟行程').count(),0);
    assert.equal(await label('Try asking','可以这样问').count(),0);
    assert.equal(await start.count(),0);
    const boxes=()=>page.getByRole('tab').evaluateAll(tabs=>tabs.map(tab=>{
      const {x,y,width,height}=tab.getBoundingClientRect();
      return [x,y,width,height];
    }));
    const before=await boxes();
    assert.equal(before.length,4);
    const change=async open=>{
      configured=open;
      await page.evaluate(()=>window.dispatchEvent(new Event('online')));
      await waitForTabAnswer(page,open);
      await (open?translate:helper).waitFor();
      assert.deepEqual(await boxes(),before);
      assert.equal(await (open?editor:input).inputValue(),open?phrase:question);
      await selectTab('Trips','行程');
      await selectTab(...(open?['Helper','小助手']:['Translate','翻译']));
      await (open?start:translate).waitFor();
      assert.deepEqual(await boxes(),before);
      assert.deepEqual(await data(),saved);
    };
    await change(true);
    assert.equal(await input.inputValue(),'');
    await input.fill(question);
    await change(false);
    assert.equal(await editor.inputValue(),phrase);
    await change(true);
    assert.equal(await input.inputValue(),question);
    assert.equal(messages.length,6);
  }finally{
    await page.unroute(api,intercept);
    await page.unroute(scripts,preview);
  }
}

// Real exported screens and event handlers. Intercept every credential,
// delivery, verification and provider request inside this page.
export async function exerciseSignIn(page,{zh=false,shot=async(_,el)=>el.waitFor()}={}){
  const t=(en,cn)=>zh?cn:en;
  const button=(en,cn)=>page.getByRole('button',{name:t(en,cn),exact:true});
  const label=(en,cn)=>page.getByText(t(en,cn),{exact:true});
  const question=t('Which of these days is best for the Great Wall?','这几天哪天适合去长城？');
  const input=page.getByRole('textbox',{name:t('Your trip or question','行程或问题'),exact:true});
  const start=button('Sign in to ask','登录后提问');
  const google=button('Continue with Google','使用 Google 登录');
  const sendCode=button('Send email code','发送邮箱验证码');
  const email=page.getByLabel(t('Email address','电子邮箱'),{exact:true});
  const code=page.getByLabel(t('Six-digit code','六位验证码'),{exact:true});
  const signedIn=label('AI-generated answers can be wrong. Check tickets and opening hours.','回答由 AI 生成，可能有误。请核对门票和开放时间。');
  const original=savedTrip();
  const trips=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')));
  const go=async()=>{
    await openSignInPage(page,'/assistant/');
    await page.getByTestId('atlas-ready').waitFor();
  };
  const key=randomBytes(32).toString('hex'),session=randomBytes(32).toString('hex');
  const backupURL=origin+'backup',backupState='china-atlas:backup-state-v1';
  const queued=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),backupState);
  const backupRead=req=>req.url()===backupURL&&req.method()==='POST';
  let expireBackup=false,restoringKey=false;
  const client='recorded.apps.googleusercontent.com',address='traveler@example.org';
  let paused=true,retrySignIn=false,credential='',linked=false,offline=false,attempts=0,issued=0,nonce='',links=0;
  const api=origin+'**';
  const unblock=Promise.withResolvers();
  const intercept=async route=>{
    const req=route.request();
    if(req.method()==='OPTIONS')return preflight(route);
    assert.equal(req.headers().referer,undefined);
    if(req.url()===status){
      if(req.headers().accept==='application/vnd.atlas.providers+json'){
        assert.equal(req.headers().authorization,undefined);return success(route,helperStatus(req));
      }
      assert.equal(req.headers().authorization,credential?'Bearer '+credential:undefined);
      if(offline)return route.abort();
      if(retrySignIn)return route.fulfill({status:503,headers,json:{code:'sign_in_retry'}});
      return success(route,helperStatus(req,{paused,google:true,verified:credential===session||linked}));
    }
    if(req.url()===backupURL){
      assert.equal(req.postDataJSON().action,'read');
      if(!expireBackup)return route.abort();
      credential='';
      return route.fulfill({status:401,headers,json:{}});
    }
    if(req.url()!==sync&&req.url()!==origin+'plan')return route.fallback();
    const body=req.postDataJSON();
    if(req.url()===origin+'plan'){
      attempts++;
      assert.equal(body.token,session);
      assert.equal(body.messages.at(-1).content,question);
      credential='';
      return route.fulfill({status:401,headers,json:{}});
    }
    if(body.action==='deletionMethods')return success(route,{googleClientId:client,email:true});
    if(body.action==='read'){
      const expected=restoringKey?key:credential;
      assert.ok(expected&&body.token===expected);
      assert.equal(body.backup,true);
      credential=expected;restoringKey=false;
      return success(route,{...room,backupAccount:credential===session?'email-account':'key-account',temporary:credential===session});
    }
    if(body.action==='challenge'){
      assert.equal(body.token,credential||undefined);
      nonce=randomBytes(32).toString('hex');
      if(body.provider==='email'){assert.equal(body.email,address);issued++}
      else assert.equal(body.provider,'google');
      return success(route,{nonce});
    }
    assert.equal(body.nonce,nonce);
    if(body.action==='link'){
      assert.equal(body.token,key);assert.equal(body.provider,'google');
      assert.equal(body.idToken,client+'|'+nonce);
      links++;linked=true;
      return success(route,{linked:true});
    }
    assert.equal(body.action,'signIn');assert.equal(body.provider,'email');assert.equal(body.email,address);
    if(body.code!=='012345')return route.fulfill({status:401,headers,json:{error:'Request refused'}});
    credential=session;
    return success(route,{token:session});
  };
  await page.route(api,intercept);
  const gis=await stubGoogleButton(page,{blockFirst:unblock.promise});
  try{
    await page.evaluate(({tab,remembered,original,lang,backupState})=>{
      sessionStorage.removeItem(tab);localStorage.removeItem(remembered);
      localStorage.removeItem(backupState);
      localStorage.removeItem('china-atlas:helper-consent-v1');
      localStorage.setItem('china-atlas:language',lang);
      localStorage.setItem('china-atlas:trips-v2',JSON.stringify(original));
    },{tab,remembered,original,lang:t('en','zh'),backupState});
    await go();
    await waitForTabAnswer(page,false);
    await go();
    await page.getByRole('tab',{name:t('Translate','翻译'),exact:true,selected:true}).waitFor();
    await button('Account and settings','账号与设置').click();
    const notice=label('Sign-in is paused. Your trips on this device are safe.','登录已暂停。本机上的行程是安全的。');
    await notice.waitFor();
    for(const control of [start,google,sendCode])assert.equal(await control.count(),0);
    assert.deepEqual(await trips(),original);
    assert.equal(issued,0);
    // Restore a confirmed open tab before exercising a transient sign-in error.
    paused=false;
    await go();
    await waitForTabAnswer(page,true);
    await page.getByRole('tab',{name:t('Translate','翻译'),exact:true,selected:true}).waitFor();
    await go();await start.waitFor();
    retrySignIn=true;
    await go();
    const retry=label('Couldn’t sign in. Try again.','登录未完成，请重试。');
    await retry.waitFor();
    const hint=label('To share diagnostics, open Settings.','可在设置中开启“诊断”。');
    await hint.waitFor();
    assert.equal(await notice.count(),0);
    assert.equal(await start.count(),0);
    retrySignIn=false;
    await button('Try again','重试').click();
    await retry.waitFor({state:'detached'});
    await hint.waitFor({state:'detached'});
    await start.waitFor();
    await go();await start.waitFor();
    assert.equal(await notice.count(),0);
    await input.fill(question);await start.click();
    await google.waitFor();
    const [a,b]=await settledBoxes(page.getByRole('button',{name:/^(Continue with Google|使用 Google 登录|Send email code|发送邮箱验证码)$/}));
    assert.ok(a.width>=44&&b.width>=44&&a.height>=44&&b.height>=44);
    assert.ok(Math.abs(a.top-b.top)<1&&a.right<=b.left);
    gis.expect();
    await google.click();
    const slow=label('Google is taking a while. Try email instead.','Google 响应较慢，建议用邮箱登录。');
    await slow.waitFor({timeout:16000});
    await email.waitFor(); // Script timeout returns to both choices.
    await shot('S2-slow-google',slow,true);
    gis.expect('script');unblock.resolve();
    await email.fill(address);await sendCode.click();
    await code.waitFor();
    await shot('S2-email-sent',code,true);
    await code.fill('654321');await button('Sign in','登录').click();
    const wrong=label('That code didn’t match. Check it or request a new one.','验证码不对，请核对或重新获取。');
    await wrong.waitFor();
    assert.ok(await code.evaluate(el=>el.nextElementSibling?.getAttribute('role')==='alert'&&
      el.nextElementSibling.getAttribute('aria-live')==='assertive'&&
      el.nextElementSibling.getBoundingClientRect().top>=el.getBoundingClientRect().bottom));
    assert.equal(await page.getByRole('alert').filter({hasText:await wrong.innerText()}).count(),1);
    await shot('S2-wrong-code',wrong,true);
    await button('Send another code','重新发送验证码').click();
    await wrong.waitFor({state:'detached'});
    await code.fill('012345');await button('Sign in','登录').click();
    await Promise.all([page.waitForRequest(backupRead),button('Back up','备份').click()]);
    const unsynced=await queued();
    assert.equal(unsynced.action,'start');
    await signedIn.waitFor();assert.equal(issued,2);
    assert.equal(await input.inputValue(),question);
    await button('Send','发送').click();await button('Agree','同意').click();
    const expired=label('Sign in again. Your trips are saved on this device.','请重新登录。行程仍保存在本机。');
    await expired.waitFor();await start.waitFor();
    assert.equal(await input.inputValue(),question);
    assert.deepEqual(await trips(),original);
    assert.deepEqual(await queued(),unsynced);
    await shot('S2-expired-session',expired);
    if(!zh&&page.viewportSize()?.width===320){
      const metrics=()=>input.evaluate(el=>{
        const s=getComputedStyle(el),line=parseFloat(s.lineHeight);
        const height=el.clientHeight-parseFloat(s.paddingTop)-parseFloat(s.paddingBottom);
        return {lines:height/line,overflow:el.scrollHeight-el.clientHeight,scroll:s.overflowY};
      });
      const expiredSize=await metrics();
      assert.ok(expiredSize.lines>=2&&expiredSize.lines<=4.1&&expiredSize.overflow<=1,JSON.stringify(expiredSize));
      await input.fill('Where is the nearest hotel?');
      const wrapped=await metrics();
      assert.ok(Math.abs(wrapped.lines-2)<.1&&wrapped.overflow<=1,JSON.stringify(wrapped));
      await input.fill(question.repeat(8));
      const long=await metrics();
      assert.ok(Math.abs(long.lines-4)<.1&&long.overflow>0&&/auto|scroll/.test(long.scroll),JSON.stringify(long));
      assert.ok(await input.evaluate(el=>{el.scrollTop=el.scrollHeight;return el.scrollTop>0}));
      await input.fill('Where?');assert.ok((await metrics()).lines<1.1);
      await input.fill(question);
    }
    await start.click();await email.fill(address);await sendCode.click();
    await code.fill('012345');
    await Promise.all([page.waitForRequest(backupRead),button('Sign in','登录').click()]);
    await signedIn.waitFor();assert.equal(await input.inputValue(),question);
    assert.equal(attempts,1);
    // A background backup can also expire while the draft is still in the input.
    expireBackup=true;
    await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
    await expired.waitFor();await start.waitFor();
    assert.equal(await input.inputValue(),question);
    assert.deepEqual(await trips(),original);
    assert.deepEqual(await queued(),unsynced);
    assert.equal(attempts,1);
    const storage=()=>page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]));
    assert.ok(!(await storage()).includes(address));
    // The existing permanent key must be linked in place, with its trip intact.
    restoringKey=true;
    await page.evaluate(({tab,sync,key})=>sessionStorage.setItem(tab,JSON.stringify({api:sync,key,temporary:false})),{tab,sync,key});
    await go();
    await button('Copy trips and settings','复制行程和设置').click();
    await button('Back up','备份').waitFor();await button('Not now','暂不').click();
    assert.equal((await queued()).archives['email-account'].action,'start');
    assert.deepEqual(await trips(),original);
    await start.click();
    await label('Link a sign-in to this account. Your trips stay here.','关联登录方式，保留当前账号和行程。').waitFor();
    gis.expect('script');await google.click();
    await gis.click();
    await signedIn.waitFor();assert.equal(links,1);gis.expect('script','script','document');
    assert.ok(!(await storage()).includes(client+'|'+nonce));
    assert.equal(await page.evaluate(tab=>JSON.parse(sessionStorage.getItem(tab)).key,tab),key);
    assert.deepEqual(await trips(),original);
    offline=true;await go();
    await label('No connection. Your trip and guides are available offline.','暂无网络，行程和攻略仍可使用。').waitFor();
    await input.fill(question);
    assert.ok(await button('Send','发送').isDisabled());
    assert.equal(await start.count(),0);assert.equal(attempts,1);
    assert.deepEqual(await trips(),original);
  }finally{
    unblock.resolve();
    await page.unroute(api,intercept);
    await gis.dispose();
    await page.evaluate(tab=>sessionStorage.removeItem(tab),tab);
  }
}
