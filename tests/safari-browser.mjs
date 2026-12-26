import {browserClock} from './browser-clock.mjs';
// Operator only. node node_modules/tsx/dist/cli.mjs tests/safari-browser.mjs [--webkit]
// The three viewports exercise different real service configurations. No live calls.
import {helperBuild} from '../src/helperTab.js';
import {waitForTabAnswer} from './helper-tab-fixture.mjs';
import {planStatusFixture} from './plan-status-fixture.mjs';
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import assert from 'node:assert/strict';
import {existsSync,readFileSync,statSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import {chromium,webkit} from 'playwright';
import {hostingFor} from '../src/hosting.js';
import {service} from './service-fixture.mjs';
import geography from '../assets/map.json' with {type:'json'};

const wall=browserClock();
const dir=resolve('dist/github-pages'),html=readFileSync(resolve(dir,'index.html'),'utf8');
const build=helperBuild(html.match(/data-helper-build="(open|closed)"/)[1]);
const tabName=(zh,open)=>open?(zh?'小助手':'Helper'):(zh?'翻译':'Translate');
const host=hostingFor(html.match(/name="atlas-host" content="(sites|staging|production)"/)[1]);
const home=new URL(host.web+'/');
function fileFor(url){
  if(!url.href.startsWith(home.href))return;
  const path=resolve(dir,decodeURIComponent(url.pathname.slice(home.pathname.length)));
  if(path!==dir&&!path.startsWith(dir+sep)||!existsSync(path))return;
  return statSync(path).isDirectory()?resolve(path,'index.html'):path;
}
const entry=fileFor(new URL(html.match(/id="atlas-shell" src="([^"]+)"/)[1],home));
const size=gzipSync(readFileSync(entry)).length;
assert.ok(size <= firstScriptLimit,size+' bytes gzip');
const manifest=JSON.parse(readFileSync(resolve(dir,'manifest.webmanifest'),'utf8'));
assert.equal(manifest.name,'China Atlas');
assert.equal(manifest.short_name,manifest.name);
assert.equal(manifest.display,'standalone');
assert.equal(new URL(manifest.start_url,home).href,home.href);
assert.ok(manifest.icons.every(icon=>fileFor(new URL(icon.src,home))));
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Accept, Content-Type, Authorization',
  'Access-Control-Allow-Methods':'GET, POST, OPTIONS'};

async function audit(page,tabs=false){
  assert.deepEqual(await page.evaluate(tabs=>{
    const problems=[],view=document.documentElement;
    if(!document.querySelector('meta[name="viewport"]')?.content.includes('viewport-fit=cover'))problems.push('viewport');
    if(view.scrollWidth>innerWidth+1)problems.push('horizontal overflow');
    const safe=document.createElement('div');
    safe.style.cssText='position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.append(safe);
    const s=getComputedStyle(safe),left=parseFloat(s.paddingLeft),right=innerWidth-parseFloat(s.paddingRight);
    const top=parseFloat(s.paddingTop),bottom=innerHeight-parseFloat(s.paddingBottom);
    safe.remove();
    for(const field of document.querySelectorAll('input,textarea,select')){
      if(!field.getClientRects().length)continue;
      const name=field.ariaLabel||field.getAttribute('aria-label')||field.labels?.[0]?.innerText||field.id;
      const target=field.type==='checkbox'?field.labels[0]:field;
      const b=target.getBoundingClientRect();
      if(parseFloat(getComputedStyle(field).fontSize)<16)problems.push('font '+name);
      if(b.width<44||b.height<44||b.left<left-1||b.right>right+1)problems.push('target '+name);
    }
    if(tabs){
      const bar=document.querySelector('[data-tabbar]');
      if(bar?.querySelectorAll('[role="tab"]').length!==4)problems.push('tab count');
      const bounds=bar?.getBoundingClientRect();
      if(!bounds||Math.abs(bounds.bottom-innerHeight)>1)problems.push('bar height');
      for(const el of bar?.querySelectorAll('[role="tab"]')??[]){
        const b=el.getBoundingClientRect();
        if(b.left<left-1||b.right>right+1||b.top<top-1||b.bottom>bottom+1||b.height<44||b.width<44)problems.push('tab '+el.textContent);
      }
    }
    return problems;
  },tabs),[],page.url());
}

// Check both the hit area and the centre of the visible label. The HTML
// has both language spans, but only one contributes a text rectangle.
async function tabLayout(tabs){
  const boxes=await tabs.evaluateAll(list=>list.map(tab=>{
    const {x,y,width,height}=tab.getBoundingClientRect();
    const words=document.createTreeWalker(tab,NodeFilter.SHOW_TEXT);
    const range=document.createRange();
    for(let node=words.nextNode();node;node=words.nextNode()){
      if(!node.data.trim())continue;
      range.selectNodeContents(node);
      const r=range.getBoundingClientRect();
      if(r.width&&r.height)return {x,y,width,height,labelX:r.x+r.width/2,labelY:r.y+r.height/2};
    }
    throw Error('Missing tab label');
  }));
  assert.equal(boxes.length,4);
  return boxes;
}
function sameTabs(before,after){
  for(const [i,rect] of before.entries())for(const key of Object.keys(rect)){
    assert.ok(Math.abs(rect[key]-after[i][key])<=1,'Tab '+i+' '+key+' '+rect[key]+' → '+after[i][key]);
  }
}

// Freeze only the entry response. The HTML and both covers must stand on
// their own, with identical geometry on the first interactive frame.
async function takeover(page,home,entry,lang,fileFor,open){
  const requests=[];
  let release=Promise.withResolvers(),status;
  const intercept=async route=>{
    const path=new URL(route.request().url()).pathname;
    requests.push(path);
    if(route.request().resourceType()==='script'&&fileFor(new URL(route.request().url()))===entry)await release.promise;
    if(status&&path==='/api/plan/status')await status.promise;
    return route.fallback();
  };
  const boxes=live=>page.evaluate(live=>{
    const row=document.querySelector(live?'[data-shortcuts]':'#overview .starts');
    const nodes=[document.querySelector(live?'[data-search]':'#overview form'),row.previousElementSibling,row,
      ...Array.from(document.querySelectorAll(live?'[data-snap] [data-photo-card]':'#overview article')).slice(0,2),
      document.querySelector(live?'[data-map-layer]':'#overview .map-window')];
    return nodes.map(el=>{const {x,y,width,height}=el.getBoundingClientRect();return {x,y,width,height}});
  },live);
  const heading=lang==='zh'?'探索中国':'Explore China';
  const opposite=lang==='zh'?'Explore China':'探索中国';
  await page.route('**/*',intercept);
  try{
    await page.goto(home.href,{waitUntil:'commit'});
    await page.locator('#overview h1').waitFor();
    await page.waitForFunction(()=>document.querySelectorAll('[data-home-cover]').length===2 &&
      [...document.querySelectorAll('[data-home-cover]')].every(img=>img.complete&&img.naturalWidth>0));
    const relief=await page.locator('#overview image').getAttribute('href');
    assert.ok(relief && requests.includes(relief));
    assert.equal(await page.locator('link[rel="preload"][as="script"][fetchpriority="high"]').getAttribute('href'),
      await page.locator('#atlas-shell').getAttribute('src'));
    assert.equal(await page.locator('#overview h1').innerText(),heading);
    const tabs=page.locator('#overview .tabs button');
    assert.equal(await tabs.count(),4);
    const firstWord=tabName(lang==='zh',build.setting==='open');
    assert.equal((await tabs.nth(2).innerText()).trim(),firstWord);
    assert.equal(await page.locator('#overview input').getAttribute('placeholder'),lang==='zh'?'搜索中国':'Search China');
    assert.equal(await page.locator('#overview article button').first().getAttribute('aria-label'),
      lang==='zh'?'规划 · 初见中国':'Plan · Classic China');
    await audit(page);
    const before=await boxes(false);
    assert.equal(before.length,6);
    assert.ok(before[3].height>=164&&before[3].width>=319);
    assert.equal(requests.filter(p=>/\/(?:water|mapDetail|__common|zh|venueZh)-/.test(p)).length,0);
    release.resolve();
    await page.getByTestId('atlas-ready').waitFor();
    await page.locator('#boot').waitFor({state:'detached'});
    assert.equal(await page.getByText(opposite,{exact:true}).count(),0);
    await page.getByText(heading,{exact:true}).waitFor();
    const after=await boxes(true);
    assert.equal(after.length,before.length);
    for(const [i,rect] of before.entries())for(const key of Object.keys(rect)){
      assert.ok(Math.abs(after[i][key]-rect[key])<=1,'Discover box '+i+' '+key+' '+rect[key]+' → '+after[i][key]);
    }
    const sources=await page.locator('[data-snap] [data-photo-card] img').evaluateAll(list=>list.slice(0,2).map(img=>img.src));
    assert.equal(sources.length,2);
    assert.match(sources[0],/great-wall\.[a-f0-9]+\.webp$/);
    assert.match(sources[1],/suzhou-09\.[a-f0-9]+\.jpg$/);
    assert.equal(await page.locator('[data-map-layer] img').first().getAttribute('src'),relief);
    const paths=await page.locator('[data-map-layer] [data-region]').evaluateAll(nodes=>
      Object.fromEntries(nodes.map(el=>[el.getAttribute('data-region'),el.getAttribute('d')])));
    assert.deepEqual(paths,geography.regions);
    // All city cards, including those outside the initial preload band,
    // must expose both their open and favorite buttons without a swipe.
    const cities=page.locator('[data-rail]:not([data-snap]) [data-photo-card]');
    await cities.nth(11).getByRole('button').last().waitFor({state:'attached'});
    assert.equal(await cities.getByRole('button').count(),24);
    const routes=page.locator('[data-snap] [data-photo-card]');
    await routes.nth(5).getByRole('button').last().waitFor({state:'attached'});
    assert.equal(await routes.getByRole('button').count(),12);
    const filled=await boxes(true);
    for(const [i,rect] of before.entries())for(const key of Object.keys(rect)){
      assert.ok(Math.abs(filled[i][key]-rect[key])<=1,'Discover moved after filling offscreen cards '+i+' '+key);
    }
    await page.waitForLoadState('load');
    assert.equal(new Set(requests.filter(p=>/\/(?:zh|venueZh)-/.test(p))).size,lang==='zh'?2:0);

    // A repeat visit must agree before JS, after handoff and before a slow
    // reply can correct either label. Use the previous real status answer.
    const name=tabName(lang==='zh',open);
    await waitForTabAnswer(page,open);
    const liveTabs=page.locator('[data-tabbar]').getByRole('tab');
    assert.equal(await liveTabs.nth(2).getAttribute('aria-label'),firstWord);
    assert.equal((await liveTabs.nth(2).innerText()).trim(),firstWord);
    release=Promise.withResolvers();
    status=Promise.withResolvers();
    await page.goto(home.href,{waitUntil:'commit'});
    await tabs.nth(2).waitFor();
    assert.equal((await tabs.nth(2).innerText()).trim(),name);
    const positions=await tabLayout(tabs);
    release.resolve();
    await page.getByTestId('atlas-ready').waitFor();
    await liveTabs.nth(2).waitFor();
    assert.equal(await liveTabs.count(),4);
    assert.equal(await liveTabs.nth(2).getAttribute('aria-label'),name);
    sameTabs(positions,await tabLayout(liveTabs));
  }finally{
    release.resolve();
    status?.resolve();
    await page.unroute('**/*',intercept);
  }
}

// The desktop bar positions the tabs between a wordmark and three tools.
// No status response can mask a wrong first frame on a returning visit.
async function wideTabs(zh,open){
  const page=await wall.page(browser,{viewport:{width:1366,height:844},serviceWorkers:'block',reducedMotion:'reduce'});
  const script=Promise.withResolvers();
  let status=Promise.withResolvers(),answer=!open;
  const request=()=>page.waitForRequest(r=>r.method()==='GET'&&r.url()===host.cloud+'/api/plan/status');
  try{
    await page.addInitScript(({zh,hint})=>{
      localStorage.setItem('china-atlas:language',zh?'zh':'en');
      localStorage.setItem('china-atlas:helper-tab-v1',hint);
    },{zh,hint:open?build.helper:build.translate});
    await page.route('**/*',async route=>{
      const req=route.request();
      if(req.url()===host.cloud+'/api/plan/status'){
        if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
        const json=planStatusFixture(req,{enabled:true,email:answer});
        await status.promise;
        return route.fulfill({headers:cors,json});
      }
      const file=fileFor(new URL(req.url()));
      if(file===entry)await script.promise;
      return file?route.fulfill({path:file}):route.abort();
    });
    await page.goto(home.href,{waitUntil:'commit'});
    const tabs=page.locator('#overview .tabs button');
    const name=tabName(zh,open);
    await tabs.nth(2).waitFor();
    assert.equal((await tabs.nth(2).innerText()).trim(),name);
    const positions=await tabLayout(tabs);
    const discovery=request();
    script.resolve();
    const live=page.locator('[data-topbar]').getByRole('tab');
    await live.nth(2).waitFor();
    assert.equal(await live.nth(2).getAttribute('aria-label'),name);
    sameTabs(positions,await tabLayout(live));
    const translate=page.locator('[data-topbar]').getByRole('button',{name:tabName(zh,false),exact:true});
    await discovery;
    const tool=await translate.boundingBox();
    assert.ok(tool?.width>=44&&tool.height>=44);
    status.resolve();
    await waitForTabAnswer(page,!open);
    assert.equal(await live.nth(2).getAttribute('aria-label'),name);
    sameTabs(positions,await tabLayout(live));
    assert.deepEqual(await translate.boundingBox(),tool);
    // A contrary reply already arrived on the first map. The full app must
    // carry the actual tap through loading, then take the new answer on Back.
    await live.nth(2).click();
    const selected=page.getByRole('tab',{name,selected:true,exact:true});
    await selected.waitFor();
    assert.equal((await selected.innerText()).trim(),name);
    if(open){
      await page.getByText(zh?'提问暂未开放，行程和攻略仍可使用。':'Questions aren’t open yet. Your trip and guides are available offline.',{exact:true}).waitFor();
      assert.deepEqual(await translate.boundingBox(),tool);
      await page.getByRole('button',{name:zh?'离线短语':'Offline phrases',exact:true}).click();
      await page.getByText(zh?'常用语 · 离线':'Quick phrases · offline',{exact:true}).first().waitFor();
      await page.getByRole('button',{name:zh?'关闭':'Close',exact:true}).click();
      await selected.waitFor();
    }else{
      await page.getByRole('textbox',{name:zh?'要翻译的内容':'Text to translate',exact:true}).waitFor();
      assert.equal(await translate.count(),0);
    }
    await page.goBack();
    await page.getByRole('tab',{name:zh?'发现':'Discover',exact:true,selected:true}).waitFor();
    assert.equal(await live.nth(2).getAttribute('aria-label'),tabName(zh,!open));
    await live.nth(3).click();
    await page.getByRole('tab',{name:zh?'工具':'Toolkit',exact:true,selected:true}).waitFor();
    await page.getByRole('button',{name:zh?'全部工具':'All tools',exact:true}).click();
    const quick=page.getByRole('button',{name:zh?'快捷用语':'Quick phrases',exact:true});
    await quick.waitFor();
    // A late change on Toolkit must never hide or move its Translate shortcut.
    const before=await translate.boundingBox();
    assert.ok(before?.width>=44&&before.height>=44);
    answer=open;
    status=Promise.withResolvers();
    const refresh=request();
    await page.evaluate(()=>window.dispatchEvent(new Event('online')));
    await refresh;
    assert.deepEqual(await translate.boundingBox(),before);
    await quick.click();
    const dialog=page.locator('[data-dialog]');
    await dialog.waitFor();
    status.resolve();
    await waitForTabAnswer(page,open);
    await dialog.getByRole('button',{name:zh?'关闭':'Close',exact:true}).click();
    await dialog.waitFor({state:'detached'});
    assert.deepEqual(await translate.boundingBox(),before);
    assert.equal(await live.nth(2).getAttribute('aria-label'),tabName(zh,!open));
    await live.first().click();
    await page.getByRole('tab',{name:zh?'发现':'Discover',exact:true,selected:true}).waitFor();
    assert.equal(await live.nth(2).getAttribute('aria-label'),name);
  }finally{script.resolve();status.resolve();await page.close()}
}

// Hold the second cover beyond React's commit. In particular, an idle
// callback or a map effect must not race the photos on the English route.
async function coldSearch() {
  const page=await wall.page(browser,{viewport:{width:390,height:844},isMobile:true,hasTouch:true,serviceWorkers:'block'});
  const photo=Promise.withResolvers(),script=Promise.withResolvers(),requests=[];
  const dictionaries=()=>new Set(requests.filter(path=>/\/(?:zh|venueZh)-/.test(path))).size;
  try{
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url()),file=fileFor(url);
      requests.push(url.pathname);
      if(file===entry)await script.promise;
      if(url.pathname.includes('/home/suzhou-09.'))await photo.promise;
      return file?route.fulfill({path:file}):route.abort();
    });
    await page.goto(home.href,{waitUntil:'commit'});
    await page.getByRole('searchbox').fill('Shanghai');
    script.resolve();
    await page.getByTestId('atlas-ready').waitFor();
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
    assert.deepEqual(requests.filter(path=>/\/(?:water|mapDetail|App|__common|zh|venueZh)-/.test(path)),[]);
    photo.resolve();
    const field=page.getByRole('textbox',{name:'Destination search'});
    await field.waitFor();
    assert.equal(await field.inputValue(),'Shanghai');
    assert.equal(dictionaries(),0);
    const loaded=Promise.all(['zh','venueZh'].map(name=>page.waitForResponse(r=>new URL(r.url()).pathname.includes('/'+name+'-'))));
    await field.fill('故宫');
    await loaded;
    assert.equal(dictionaries(),2);
    await page.getByText('Forbidden City',{exact:false}).first().waitFor();
  }finally{script.resolve();photo.resolve();await page.close()}
}

async function checkPolicy(page,zh){
  const text=await page.locator('main').innerText();
  assert.match(text,zh?/购买凭证的哈希值/:/a hash of the purchase token/);
  assert.match(text,zh?/小助手的回答由 AI 生成/:/Helper answers are generated by AI/);
  assert.match(text,zh?/不含页面路径或查询参数/:/without the page path or query/);
  assert.match(text,zh?/六位验证码/:/six-digit code/);
  assert.match(text,zh?/所选文字或压缩照片/:/your text or resized photo/);
  assert.match(text,zh?/请求和邮箱将在 90 天后/:/the email after 90 days/);
}

try{
  await coldSearch();
  for(const zh of [false,true])for(const open of [false,true])await wideTabs(zh,open);
  const plain=await wall.page(browser,{javaScriptEnabled:false,serviceWorkers:'block',viewport:{width:375,height:812}});
  try{
    const calls=[];
    await plain.route('**/*',route=>{
      const url=new URL(route.request().url()),path=fileFor(url);
      if(url.origin===host.cloud&&url.pathname.startsWith('/api/'))calls.push(url.pathname);
      return path?route.fulfill({path}):route.abort();
    });
    for(const zh of [false,true]){
      await plain.goto(new URL(zh?'privacy/zh/':'privacy/',home).href);
      await checkPolicy(plain,zh);
      assert.match(await plain.locator('#ai-recipients').innerText(),zh?/发送前请核对/:/Before sending/);
      await plain.goto(new URL(zh?'delete-account/zh/':'delete-account/',home).href);
      const text=await plain.locator('main').innerText();
      assert.match(text,zh?/删除登录记录、当前登录信息/:/delete your sign-in records, active sign-ins/);
      assert.match(text,zh?/已用的免费提问次数/:/number of free questions used/);
      assert.match(text,zh?/不关联账号的购买凭证哈希值/:/pass purchase hash/);
    }
    assert.deepEqual(calls,[]);
  }finally{await plain.close()}
  for(const [width,height] of [[375,812],[390,844],[430,932]])for(const lang of ['en','zh']){
    const zh=lang==='zh',t=(en,cn)=>zh?cn:en;
    const google=width===430,mail=width===390,ai=width!==375;
    const errors=[],cleanup=[];
    const api=service({after:fn=>cleanup.push(fn)},'worker',{
      ATLAS_IDENTITY_SECRET:crypto.randomUUID(),ATLAS_EMAIL_SIGN_IN:'1',
      ATLAS_MAILER:mail?{send(){throw Error('Unexpected email')}}:undefined,
      ATLAS_GOOGLE_CLIENT_ID:google?'website-test':undefined,DEEPSEEK_API_KEY:ai?'website-test':undefined,
    });
    const page=await wall.page(browser,{viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:3,
      locale:zh?'zh-CN':'en-GB',reducedMotion:'reduce',serviceWorkers:'block'});
    try{
      page.setDefaultTimeout(12000);
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(lang=>localStorage.setItem('china-atlas:language',lang),lang);
      await page.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url());
        if(url.origin===host.cloud&&['/api/sync','/api/plan/status','/api/support/agency'].includes(url.pathname)){
          if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
          const body=req.method()==='POST'?req.postDataJSON():undefined;
          if(body)assert.deepEqual(body,{action:'deletionMethods'});
          const response=await api.send(url.pathname,body,{headers:{accept:req.headers().accept}});
          assert.equal(response.status,200);
          return route.fulfill({json:await response.json(),headers:cors});
        }
        const path=fileFor(url);
        return path&&req.method()==='GET'?route.fulfill({path}):route.abort();
      });
      const go=async path=>{await page.goto(new URL(path,home).href);await page.getByTestId('atlas-ready').waitFor()};
      const button=name=>page.getByRole('button',{name,exact:true});
      const resize=async()=>{
        for(const h of [height,height-96,height]){
          await page.setViewportSize({width,height:h});
          await page.waitForFunction(h=>Math.abs(document.getElementById('root').getBoundingClientRect().height-h)<1,h);
          await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
          await audit(page,true);
        }
      };
      await takeover(page,home,entry,lang,fileFor,ai);
      // The first sheet initializes its animation and drag handlers on demand.
      await page.locator('[data-map-controls]').getByRole('button').first().click();
      const regions=page.locator('[data-sheet]');
      await regions.getByText(zh?'安徽':'Anhui',{exact:true}).first().waitFor();
      await regions.locator('[data-sheet-header]').getByRole('button').click();
      await regions.waitFor({state:'detached'});
      const tabs=page.locator('[data-tabbar]').getByRole('tab');
      await tabs.first().waitFor();
      await resize();
      assert.equal(await page.locator('meta[name="apple-mobile-web-app-title"]').getAttribute('content'),manifest.name);
      assert.equal(await page.locator('link[rel="apple-touch-icon"]').getAttribute('href'),manifest.icons[0].src);
      if(host.target==='production'){
        const robots=()=>page.locator('meta[name="robots"]').getAttribute('content');
        assert.equal(await robots(),'index,follow');
        await tabs.nth(1).click();
        await page.waitForFunction(()=>document.querySelector('meta[name="robots"]').content==='noindex,nofollow');
        await tabs.first().click();
        await page.waitForFunction(()=>document.querySelector('meta[name="robots"]').content==='index,follow');
      }
      await button(t('Account and settings','账号与设置')).click();
      const create=button(t('Create anonymous account','创建匿名账号'));
      const email=button(t('Send email code','发送邮箱验证码')),signIn=button(t('Continue with Google','使用 Google 登录'));
      await (mail?email:google?signIn:create).waitFor();
      assert.equal(await create.count(),Number(!google&&!mail));
      assert.equal(await email.count(),Number(mail));
      assert.equal(await signIn.count(),Number(google));
      await audit(page);
      await button(t('Sign in with key','用密钥登录')).click();
      await page.locator('input:visible,textarea:visible').first().waitFor();
      await audit(page);
      await go('assistant/');
      if(ai){
        await button(t('Sign in to ask','登录后提问')).waitFor();
        await page.getByText(t('5 free questions','免费提问 5 次'),{exact:true}).waitFor();
      }else{
        await page.getByRole('tab',{name:t('Translate','翻译'),exact:true,selected:true}).waitFor();
        await page.getByRole('textbox',{name:t('Text to translate','要翻译的内容')}).waitFor();
        await page.getByText(t('Online translation is unavailable. Try the offline phrases below.','在线翻译暂不可用，请尝试下方离线短语。'),{exact:true}).waitFor();
        assert.equal(await button(t('Translate','翻译')).count(),0);
        assert.equal(await button(t('Menus & signs','菜单与路牌')).count(),0);
        assert.doesNotMatch(await page.locator('body').innerText(),/free questions|免费提问|Helper|小助手/);
      }
      assert.doesNotMatch(await page.locator('body').innerText(),/membership|会员/i);
      await resize();
      for(const path of ['guides/','support/','privacy/','delete-account/']){
        const deletion=path==='delete-account/';
        const reply=path==='guides/'?null:page.waitForResponse(r=>r.request().method()!=='OPTIONS'&&
          r.url()===host.cloud+(deletion?'/api/sync':'/api/plan/status'));
        await page.goto(new URL(path+(zh?'zh/':''),home).href);
        if(reply)await (await reply).finished();
        if(deletion){
          if(google||mail)await page.locator(google?'#google-start':'#email-check').waitFor();
          assert.equal(await page.locator('#google-start').isVisible(),google);
          assert.equal(await page.locator('#email-check').isVisible(),mail);
          await page.locator('#account-code').waitFor();
        }else if(path==='guides/'){
          assert.equal(await page.locator('#action').getAttribute('href'),home.pathname);
        }else if(path==='support/'){
          await page.locator('#helper-faq').waitFor({state:ai?'visible':'detached'});
          if(!ai)assert.doesNotMatch(await page.locator('body').innerText(),/Helper|小助手|DeepSeek|five free questions|免费提问五次/);
          assert.equal(await page.locator('[data-billing]:visible').count(),0);
        }else{
          const recipients=page.locator('#ai-recipients');
          await recipients.filter({hasText:ai?t('Helper · DeepSeek','小助手 · DeepSeek'):
            t('No AI services','未列出可用的 AI 服务')}).waitFor();
          if(!ai)assert.doesNotMatch(await recipients.innerText(),/Helper|小助手|DeepSeek/);
          assert.equal(await page.locator('[data-billing]:visible').count(),0);
          await checkPolicy(page,zh);
        }
        await audit(page);
      }
      if(mail){
        // The model still translates when no sign-in method can verify questions.
        delete api.env.ATLAS_MAILER;
        await go('assistant/');
        await waitForTabAnswer(page,false);
        await page.getByRole('tab',{name:t('Helper','小助手'),exact:true,selected:true}).waitFor();
        await button(t('Offline phrases','离线短语')).waitFor();
        await page.getByRole('tab',{name:t('Toolkit','工具'),exact:true}).click();
        await page.getByRole('tab',{name:t('Translate','翻译'),exact:true}).click();
        await page.getByRole('tab',{name:t('Translate','翻译'),exact:true,selected:true}).waitFor();
        await page.getByText(t('Quick phrases · offline','常用语 · 离线'),{exact:true}).first().waitFor();
        await button(t('Translate','翻译')).waitFor();
        assert.equal(await button(t('Sign in to ask','登录后提问')).count(),0);
        assert.doesNotMatch(await page.locator('body').innerText(),/free questions|免费提问|membership|会员/i);
        await page.getByRole('tab',{name:t('Toolkit','工具'),exact:true}).click();
        await button(t('All tools','全部工具')).click();
        await button(t('Stations & airports','车站与机场')).waitFor();
      }
      assert.deepEqual(errors,[]);
    }finally{await page.close();for(const close of cleanup)close()}
  }
  console.log('PASS · 375, 390, 430 · English and Chinese · gzip bytes',size);
}finally{await browser.close()}
