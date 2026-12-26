import {waitForTabAnswer} from './helper-tab-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
// node node_modules/tsx/dist/cli.mjs tests/providers-browser.mjs [--webkit]
// Serve only the operator's Pages export and the in-memory Worker fixture.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import {chromium,webkit} from 'playwright';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {testPartnerScript} from './partner-fixture.mjs';
import {gzipSync} from 'node:zlib';
import {pagesBuild,root} from './gesture-input.mjs';
import {service} from './service-fixture.mjs';
import {recorded,secondary} from './provider-fixture.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

const wall=browserClock();
const {fileFor,first}=pagesBuild('dist/github-pages'),size=gzipSync(first).length;
assert.ok(size <= firstScriptLimit,'First script exceeds '+firstScriptLimit+' gzip bytes');
const browser=process.argv.includes('--webkit')?await webkit.launch():await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
try{
  for(const lang of ['en','zh']){
    const zh=lang==='zh',t=(en,cn)=>zh?cn:en;
    const page=await wall.page(browser,{viewport:{width:zh?320:390,height:844},isMobile:true,hasTouch:true,
      serviceWorkers:'block',reducedMotion:'reduce',locale:t('en-GB','zh-CN')});
    page.setDefaultTimeout(12000);
    const cleanup=[],errors=[],calls=[],submissions=[],questions=[];
    const api=service({after:close=>cleanup.push(close)},'worker',{...secondary,
      DEEPSEEK_API_KEY:'recorded-default',ATLAS_AI_FALLBACK:'1',ATLAS_IDENTITY_SECRET:randomBytes(32).toString('hex'),
      ATLAS_INPUT_USD_PER_MILLION:'0.003',ATLAS_OUTPUT_USD_PER_MILLION:'0.005',
      ATLAS_MAILER:{send(){throw Error('No mail')}}});
    const created=await api.sync('create',{device:crypto.randomUUID()});
    assert.equal(created.status,200);
    const {room,token}=await created.json();
    api.env.ATLAS_EMAIL_SIGN_IN='1';
    api.db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(crypto.randomUUID(),room,'google');
    const answer=t('Check the station signs.','请核对车站标识。');
    const provider=async url=>{
      calls.push(url);
      return url===secondary.ATLAS_SECOND_URL?recorded({finish_reason:'stop',message:{content:answer}},true):
        new Response(null,{status:503});
    };
    const cors={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers':'Accept, Authorization, Content-Type, X-Atlas-Providers, X-Atlas-Device'};
    let edge='GB';
    try{
      page.on('pageerror',e=>errors.push(e.message));
      await page.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url()),path=url.pathname;
        if(url.origin===config.cloud){
          if(req.method()==='OPTIONS')return route.fulfill({headers:cors,status:204});
          const headers=req.headers();
          if(path==='/api/sync'&&req.postDataJSON().action==='read')
            return route.fulfill({headers:cors,json:{room,owner:true,revision:0,temporary:true}});
          if(!['/api/plan/status','/api/plan','/api/support/agency'].includes(path))return route.abort();
          assert.equal(headers.referer,undefined);
          if(headers.accept==='application/vnd.atlas.providers+json')assert.equal(headers.authorization,undefined);
          if(path==='/api/plan'){
            submissions.push(headers['x-atlas-providers']);
            const question=req.postDataJSON();
            assert.match(question.requestId,/^[a-f0-9]{32}$/);
            questions.push(question);
          }
          const result=await api.send(path,req.method()==='POST'?req.postDataJSON():undefined,
            {headers:{...headers,origin:root.origin,'cf-ipcountry':edge},provider});
          return route.fulfill({status:result.status,headers:cors,json:await result.json()});
        }
        const file=fileFor(url);
        if(api.env.ATLAS_AI_OFF_COUNTRIES&&file?.endsWith('.js')&&req.method()==='GET'){
          const original=readFileSync(file,'utf8'),body=testPartnerScript(original);
          if(body!==original)return route.fulfill({contentType:'application/javascript',body});
        }
        return file&&req.method()==='GET'?route.fulfill({path:file}):route.abort();
      });
      await page.goto(root.href);
      await waitForTabAnswer(page,true);
      await page.evaluate(({token,lang,sync})=>{
        sessionStorage.setItem('china-atlas.signin.tab.v1',JSON.stringify({api:sync,key:token,temporary:true}));
        localStorage.setItem('china-atlas:language',lang);
        localStorage.setItem('china-atlas:helper-consent-v1','yes');
      },{token,lang,sync:config.cloud+'/api/sync'});
      const go=async()=>{
        await page.goto(new URL('assistant/',root).href);
        await page.getByTestId('atlas-ready').waitFor();
      };
      const tap=async name=>{
        const button=page.getByRole('button',{name,exact:true}).first();
        await button.click({trial:true});
        const box=await button.boundingBox();
        assert.ok(box?.width>=44&&box.height>=44,name);
        await button.click();
      };
      const ask=async question=>{
        await page.getByText(zh?/回答由 AI 生成/:/AI-generated answers/).first().waitFor();
        await page.getByRole('textbox',{name:t('Your trip or question','行程或问题')}).fill(question);
        await tap(t('Send','发送'));
      };
      const agree=t('Agree','同意');
      const question=t('Which tea is mild?','哪种茶比较清淡？');
      await go();await ask(question);
      await page.getByText(/Paper Kite Test/).first().waitFor();
      await page.getByText(/DeepSeek/).first().waitFor();
      assert.equal(calls.length,0);
      await tap(t('Not now','暂不'));
      assert.equal(submissions.length,0);
      await tap(t('Send','发送'));
      await tap(t('Use DeepSeek only','仅使用 DeepSeek'));
      await page.getByText(zh?/暂时没有收到回答/:/Couldn’t get an answer/).first().waitFor();
      assert.deepEqual(submissions,['primary']);
      assert.deepEqual(calls,['https://api.deepseek.com/chat/completions']);
      api.env.ATLAS_SECOND_NAME='Paper Kite Test Two';
      // The earlier 502 left a ticket. A new grant for identical text must start a new operation.
      await go();await ask(question);
      await page.getByText(/Paper Kite Test Two/).first().waitFor();
      assert.equal(submissions.length,1);
      await tap(agree);
      await page.getByText(answer,{exact:true}).first().waitFor();
      assert.match(submissions[1],/^primary,[a-f0-9]{64}$/);
      assert.equal(calls.at(-1),secondary.ATLAS_SECOND_URL);
      assert.notEqual(questions[1].requestId,questions[0].requestId);
      assert.deepEqual({...questions[1],requestId:questions[0].requestId},questions[0]);
      api.env.ATLAS_AI_SECOND_COUNTRIES='AU';edge='AU';
      await go();await ask(t('Which fruit is in season?','现在有什么时令水果？'));
      await page.getByText(/Paper Kite Test Two/).first().waitFor();
      assert.equal(await page.getByText(/DeepSeek/).count(),0);
      assert.equal(submissions.length,2);
      await tap(agree);
      await page.getByText(answer,{exact:true}).first().waitFor();
      assert.match(submissions[2],/^[a-f0-9]{64}$/);
      assert.equal(calls.length,4);
      await page.goto(new URL(zh?'privacy/zh/':'privacy/',root).href);
      await page.locator('#ai-recipients').filter({hasText:'Paper Kite Test Two'}).waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(),/DeepSeek/);
      assert.match(await page.locator('body').innerText(),zh?/小助手的回答由 AI 生成/:/Helper answers are generated by AI/);
      api.env.ATLAS_AI_OFF_COUNTRIES='AU';
      await page.reload();
      await page.locator('#ai-recipients').filter({hasText:'Paper Kite Test Two'}).waitFor();
      assert.doesNotMatch(await page.locator('#ai-recipients').innerText(),/Helper|小助手|DeepSeek/);
      const policy=await page.locator('body').innerText();
      assert.doesNotMatch(policy,/DeepSeek/);
      assert.match(policy,zh?/小助手的回答由 AI 生成/:/Helper answers are generated by AI/);
      assert.match(policy,zh?/最近最多十条消息/:/up to ten recent messages/);
      const discovery=page.waitForResponse(r=>r.url()===config.cloud+'/api/plan/status');
      await page.goto(new URL(zh?'support/zh/':'support/',root).href);
      assert.equal((await discovery).status(),200);
      await page.locator('#helper-faq').waitFor({state:'detached'});
      await page.locator('#request').waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(),/Helper|小助手/);
      await go();
      await waitForTabAnswer(page,false);
      await page.getByRole('tab',{name:t('Helper','小助手'),exact:true,selected:true}).waitFor();
      await page.getByRole('button',{name:t('Offline phrases','离线短语'),exact:true}).waitFor();
      await page.getByRole('tab',{name:t('Trips','行程'),exact:true}).click();
      await page.getByRole('tab',{name:t('Translate','翻译'),exact:true}).click();
      await page.getByRole('tab',{name:t('Translate','翻译'),exact:true}).waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(),/Helper|小助手|DeepSeek|Paper Kite Test/);
      assert.equal(await page.getByRole('button',{name:t('Send','发送'),exact:true}).count(),0);
      await page.getByRole('tab',{name:t('Translate','翻译'),exact:true,selected:true}).waitFor();
      const translator=page.getByRole('textbox',{name:t('Text to translate','要翻译的内容'),exact:true});
      await translator.waitFor();
      await page.getByText(t('Quick phrases · offline','常用语 · 离线'),{exact:true}).first().waitFor();
      await tap(t('English–Chinese phrasebook','英汉常用语手册'));
      await page.getByRole('textbox',{name:t('Search English, Chinese or pinyin','搜索英文、中文或拼音')}).fill('taxi');
      assert.equal(await page.locator('[data-sheet]').count(),0);
      await page.getByRole('tab',{name:t('Toolkit','工具'),exact:true}).click();
      await tap(t('All tools','全部工具'));
      await page.getByText(t('Stations & airports','车站与机场'),{exact:true}).first().waitFor();
      // Only questions are closed. Trip covers and opt-in partner links remain.
      const visit=async path=>{
        await page.goto(new URL(path+'/',root).href);
        await page.getByTestId('atlas-ready').waitFor();
        // City detail uses the full screen on phones.
        if(path==='trips')await page.getByRole('tab',{name:t('Translate','翻译'),exact:true}).waitFor();
        assert.doesNotMatch(await page.locator('body').innerText(),/Helper|小助手/);
      };
      await visit('trips');
      const cover=page.locator('img[src*="/assets/guide-cards/"]').first();
      await cover.waitFor();
      await cover.evaluate(img=>img.decode());
      await visit('city/beijing');
      await tap(t('Where to stay','住宿推荐'));
      const hotel=page.getByTestId('partner-hotel');
      await hotel.getByRole('button',{name:/Booking\.com/}).waitFor();
      assert.ok((await hotel.innerText()).includes(t('China Atlas may earn a commission.','China Atlas 可能会获得佣金。')));
      assert.equal(submissions.length,3);
      assert.equal(calls.length,4);
      assert.deepEqual(errors,[]);
    }finally{
      await page.close();
      for(const close of cleanup)close();
    }
  }
  console.log('PASS · provider changes, consent, privacy and local tools · EN / 中文 · first script gzip bytes',size);
}finally{await browser.close()}
