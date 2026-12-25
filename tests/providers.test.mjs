import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {service} from './service-fixture.mjs';
import {choices,country,grants,recorded,secondary} from './provider-fixture.mjs';
import {completion,providerProblems} from '../server/providers.mjs';
import {agreed,consent,providerHeaders} from '../src/consentStore.ts';

const settings={DEEPSEEK_API_KEY:'recorded-first',ATLAS_AI_FALLBACK:'1',...secondary,
  ATLAS_INPUT_USD_PER_MILLION:'0.003',ATLAS_CACHED_INPUT_USD_PER_MILLION:'0.001',
  ATLAS_OUTPUT_USD_PER_MILLION:'0.005',ATLAS_MONTHLY_USD:'1'};
const first='https://api.deepseek.com/chat/completions',next=secondary.ATLAS_SECOND_URL;
const stop=content=>({finish_reason:'stop',message:{content}});
const ok=()=>recorded(stop('Check the station signs.'),true);
const text={language:'en',reverse:false,text:'Where is the north gate?'};
const photo={language:'en',jpeg:readFileSync(new URL('../assets/sights/army.jpg',import.meta.url)).toString('base64')};
const id=()=>randomBytes(16).toString('hex');
test('provider safety applies to every round and never returns filtered or refused content',async()=>{
  const messages=[{role:'system',content:'Translate the text.'},{role:'user',content:'Where is the exit?'}];
  for(const result of [{...stop('hidden'),finish_reason:'content_filter'},
    {finish_reason:'stop',message:{refusal:'declined',content:'hidden'}},stop('Exit')]){
    const reply=await completion({key:'fixture',request:async(_url,options)=>{
      const body=JSON.parse(options.body);
      assert.match(body.messages[0].content,/Decline unsafe requests/);
      assert.ok(body.messages[0].content.endsWith(messages[0].content));
      assert.deepEqual(body.messages[1],messages[1]);
      return Response.json({choices:[result]});
    }},{messages});
    assert.equal(reply?.message.content,result.message.content==='Exit'?'Exit':undefined);
    assert.equal(messages[0].content,'Translate the text.');
  }
});

const timeout=()=>{throw new DOMException('fixture','TimeoutError')};
const failure=()=>new Response(null,{status:503});
const primaryCost=28*3+12+10*5,secondCost=28*7+12*2+10*13;
const setup=async(t,kind,changes={})=>{
  const api=service(t,kind,{...settings,ATLAS_IDENTITY_SECRET:id()+id(),ATLAS_ADMIN_KEY:id()+id(),...changes});
  const {db,sync,send}=api;
  const {token,room}=await (await sync('create',{device:crypto.randomUUID()})).json();
  db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(crypto.randomUUID(),room,'google');
  const routes=await choices(api);
  const ask=(provider,headers=grants(routes.helper),requestId=id(),signal)=>send('/api/plan',
    {language:'en',messages:[{role:'user',content:'How do I find the north gate?'}],token,requestId},{headers,provider,signal});
  return {...api,routes,ask,token};
};

// Every pull advances the service clock before delivering that chunk. No
// prefetch: the adapter must have consumed the previous chunk before we tick.
function timedBodies(t){
  t.mock.timers.enable({apis:['Date'],now:Date.UTC(2032,3,10,12)});
  const timers=[];
  t.mock.method(AbortSignal,'timeout',ms=>{
    const clock=new AbortController();
    timers.push({clock,at:Date.now()+ms});
    return clock.signal;
  });
  return (frames,onCancel=()=>{})=>{
    let cancelled=false;
    return new Response(new ReadableStream({
      pull(controller){
        if(!frames.length)return controller.close();
        const [ms,bytes]=frames.shift();
        t.mock.timers.tick(ms);
        for(const {clock,at} of timers)if(at<=Date.now()&&!clock.signal.aborted)
          clock.abort(new DOMException('recorded deadline','TimeoutError'));
        if(!cancelled)controller.enqueue(Buffer.from(bytes));
      },
      cancel(){cancelled=true;onCancel()}
    },{highWaterMark:0}));
  };
}

for(const kind of ['local','worker']){
  test(kind+' one provider can answer after ten seconds of keep-alives with split BOM and UTF-8',async t=>{
    const stream=timedBodies(t);
    const {send,token,admin}=await setup(t,kind,{ATLAS_AI_FALLBACK:'0'});
    const json=Buffer.from(await recorded(stop('你好')).arrayBuffer());
    const cut=json.indexOf('你')+1,calls=[];
    const start=Date.now();
    const response=await send('/api/language',text,{headers:{authorization:'Bearer '+token},provider:url=>{
      calls.push(url);
      return stream([[0,[0xef]],[0,[0xbb,0xbf]],...Array(19).fill([500,'\n']),
        [500,json.subarray(0,cut)],[0,json.subarray(cut)]]);
    }});
    assert.equal(response.status,200);
    assert.deepEqual(await response.json(),{translation:'你好'});
    assert.equal(Date.now()-start,10000);
    assert.deepEqual(calls,[first]);
    assert.equal((await admin()).monthly.costNano,primaryCost);
  });

  test(kind+' whitespace past the split cancels once and retains both spends under one question',async t=>{
    const stream=timedBodies(t);
    const {ask,db,admin}=await setup(t,kind);
    const calls=[],ticket=id();
    let cancelled=0,bound,firstSignal;
    const provider=(url,options)=>{
      calls.push(url);
      if(url===first){
        firstSignal=options.signal;
        bound=(Buffer.byteLength(options.body)+64)*3+4800*5;
        return stream([[0,[0xef,0xbb]],[1,[0xbf]],[29998,' \t\r\n'],[1,'\n']],()=>cancelled++);
      }
      assert.equal(cancelled,1);
      assert.equal(firstSignal.aborted,true);
      assert.equal(db.prepare('SELECT uncertain_nano FROM atlas_usage').get().uncertain_nano,bound);
      return ok();
    };
    for(let i=0;i<2;i++){
      const response=await ask(provider,undefined,ticket);
      assert.equal(response.status,200);
      assert.equal((await response.json()).content,'Check the station signs.');
    }
    assert.deepEqual(calls,[first,next]);
    assert.equal(cancelled,1);
    assert.deepEqual({...db.prepare('SELECT free_used,answered_today FROM atlas_travelers').get()},{free_used:1,answered_today:1});
    assert.equal(db.prepare('SELECT questions FROM atlas_daily').get().questions,1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds WHERE period<0').get().n,1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_spend_holds').get().n,0);
    assert.equal(db.prepare('SELECT cost_nano FROM atlas_usage WHERE feature=?').get('helper:second').cost_nano,secondCost);
    const {monthly}=await admin();
    assert.equal(monthly.reservedNano,bound);
    assert.equal(monthly.unreported,1);
  });

  test(kind+' half-second keep-alives cannot extend the text or photo split',async t=>{
    const stream=timedBodies(t),api=await setup(t,kind,{ATLAS_SECOND_IMAGES:'1'});
    for(const [feature,split] of [['text',8000],['photo',13000]]){
      const calls=[],start=Date.now();
      let cancelled=0;
      const provider=url=>{
        calls.push(url);
        if(url===first)return stream(Array(20 + split/500).fill([500,'\n']),()=>cancelled++);
        assert.equal(cancelled,1);
        assert.equal(Date.now()-start,split);
        return recorded(stop(feature==='text'?'你好':JSON.stringify({items:[{original:'北门',translated:'North gate'}]})),true);
      };
      const headers={authorization:'Bearer '+api.token,...grants(api.routes[feature])};
      const result=await api.send(feature==='text'?'/api/language':'/api/sign',feature==='text'?text:photo,{headers,provider});
      assert.equal(result.status,200,feature);
      assert.deepEqual(calls,[first,next]);
      assert.equal(api.db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots WHERE feature=? AND period<-1').get(feature).n,1);
      assert.ok(api.db.prepare('SELECT uncertain_nano FROM atlas_usage WHERE feature=?').get(feature).uncertain_nano>0);
      assert.equal(api.db.prepare('SELECT cost_nano FROM atlas_usage WHERE feature=?').get(feature+':second').cost_nano,secondCost);
    }
  });

  test(kind+' the first JSON byte releases only the short timer for questions, text and photos',async t=>{
    const stream=timedBodies(t);
    const api=await setup(t,kind,{ATLAS_SECOND_IMAGES:'1'});
    for(const [feature,split,total] of [['helper',30000,55000],['text',8000,14000],['photo',13000,23000]]){
      const calls=[],content=feature==='photo'?JSON.stringify({items:[{original:'北门',translated:'North gate'}]}):'North gate';
      const json=await recorded(stop(content)).text();
      let signal;
      const provider=(url,options)=>{
        calls.push(url);signal=options.signal;
        return stream([[1,'\r\n'],[split-2,json[0]],[total-split,json.slice(1)]]);
      };
      const headers={authorization:'Bearer '+api.token,...grants(api.routes[feature])};
      const response=feature==='helper'?await api.ask(provider):await api.send(feature==='text'?'/api/language':'/api/sign',
        feature==='text'?text:photo,{headers,provider});
      assert.equal(response.status,200,feature);
      assert.equal(signal.aborted,false,feature);
      assert.deepEqual(calls,[first]);
    }
    assert.equal((await api.admin()).monthly.costNano,3*primaryCost);
  });

  test(kind+' a normal whitespace-only end or a non-JSON space never triggers fallback',async t=>{
    const stream=timedBodies(t),{ask,db}=await setup(t,kind);
    for(const frames of [[[0,'\ufeff \t\r\n'],[500,'\n']],[[1,[0xc2]],[30000,[0xa0]]]]){
      const calls=[];
      const result=await ask(url=>{calls.push(url);return stream(frames)});
      assert.equal(result.status,502);
      assert.deepEqual(calls,[first]);
    }
    assert.equal(db.prepare('SELECT free_used FROM atlas_travelers').get().free_used,0);
  });

  test(kind+' disconnect during whitespace and outer timeout after pinning cancel without switching',async t=>{
    const stream=timedBodies(t),api=await setup(t,kind,{ATLAS_SECOND_IMAGES:'1'});
    for(const feature of ['helper','text','photo']){
      const signal=AbortSignal.timeout(500),calls=[];
      let cancelled=0;
      const provider=url=>{calls.push(url);return stream([[0,'\r\n'],[500,' ']],()=>cancelled++)};
      const headers={authorization:'Bearer '+api.token,...grants(api.routes[feature])};
      const result=feature==='helper'?await api.ask(provider,undefined,id(),signal):
        await api.send(feature==='text'?'/api/language':'/api/sign',feature==='text'?text:photo,{headers,provider,signal});
      if(kind==='local')assert.equal(result,undefined);
      else assert.equal(result.status,408);
      assert.deepEqual(calls,[first]);
      assert.equal(cancelled,1);
    }
    let cancelled=0;
    const calls=[];
    const result=await api.ask(url=>{calls.push(url);return stream([[1,'{'],[54999,'}']],()=>cancelled++)});
    assert.equal(result.status,408);
    assert.equal(cancelled,1);
    assert.deepEqual(calls,[first]);
    assert.equal(api.db.prepare('SELECT free_used FROM atlas_travelers').get().free_used,0);
    assert.equal(api.db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots WHERE period<>-1').get().n,0);
    assert.equal(api.db.prepare('SELECT COUNT(*) n FROM atlas_spend_holds').get().n,0);
  });

  for(const [label,initial] of [['timeout',timeout],['5xx',failure]]){
    test(kind+' '+label+' settles two calls, one charge and one recoverable receipt',async t=>{
      const {ask,routes,db,admin,token}=await setup(t,kind);
      const calls=[],ticket=id();
      let bound;
      const provider=(url,options)=>{
        calls.push(url);
        assert.equal(options.redirect,'manual');
        assert.equal(options.headers.Authorization,'Bearer '+(url===first?settings.DEEPSEEK_API_KEY:settings.ATLAS_SECOND_API_KEY));
        assert.ok(!JSON.stringify(options).includes(token));
        const body=JSON.parse(options.body);
        assert.equal(body.model,url===first?'deepseek-flash':secondary.ATLAS_SECOND_MODEL);
        assert.equal('thinking' in body,url===first);
        if(url===first){
          bound=(Buffer.byteLength(options.body)+64)*3+4800*5;
          return initial();
        }
        assert.equal(db.prepare('SELECT uncertain_nano FROM atlas_usage').get().uncertain_nano,bound);
        return ok();
      };
      for(let n=0;n<2;n++){
        const result=await ask(provider,grants(routes.helper),ticket);
        assert.equal(result.status,200);
        assert.equal((await result.json()).content,'Check the station signs.');
      }
      assert.deepEqual(calls,[first,next]);
      assert.deepEqual(Object.values(db.prepare('SELECT free_used,answered_today FROM atlas_travelers').get()),[1,1]);
      assert.equal(db.prepare('SELECT questions FROM atlas_daily').get().questions,1);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds WHERE period<0').get().n,1);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_spend_holds').get().n,0);
      const {daily,monthly}=await admin();
      assert.equal(daily[0].calls,2);
      assert.equal(monthly.reservedNano,bound);
      assert.equal(monthly.unreported,1);
      assert.equal(db.prepare('SELECT SUM(cost_nano) n FROM atlas_usage').get().n,secondCost);
    });
  }

  test(kind+' one free hold covers a pending fallback, warm replay and one lost-answer refund',async t=>{
    const now=Date.UTC(2032,3,10,12);
    t.mock.timers.enable({apis:['Date'],now});
    const {ask,routes,db,admin}=await setup(t,kind);
    const started=Promise.withResolvers(),finish=Promise.withResolvers(),calls=[],ticket=id();
    const provider=async url=>{
      calls.push(url);
      if(url===first)return timeout();
      started.resolve();
      await finish.promise;
      return ok();
    };
    const again=()=>ask(provider,grants(routes.helper),ticket);
    const balance=()=>({...db.prepare('SELECT free_used,answered_today FROM atlas_travelers').get()});
    const receipts=()=>db.prepare('SELECT id,period,free FROM atlas_question_holds').all();
    const original=again();
    await started.promise;
    const [pending]=receipts();
    try{
      assert.equal(receipts().length,1);
      assert.ok(pending.period>=0&&pending.free===1);
      const live=await again();
      assert.equal(live.status,409);
      assert.equal((await live.json()).code,'in_progress');
      assert.deepEqual(balance(),{free_used:0,answered_today:0});
    }finally{finish.resolve()}
    const result=await original;
    assert.equal(result.status,200);
    const warm=await again();
    assert.equal(warm.status,200);
    assert.deepEqual(await warm.json(),await result.json());
    assert.deepEqual(balance(),{free_used:1,answered_today:1});
    assert.deepEqual(receipts().map(row=>[row.id,row.period,row.free]),[[pending.id,-1,1]]);
    const spend=()=>db.prepare('SELECT * FROM atlas_usage ORDER BY feature').all();
    const charges=spend(),monthly=(await admin()).monthly;
    assert.equal(charges.length,2);
    assert.ok(monthly.reservedNano>0);
    assert.equal(monthly.unreported,1);
    assert.equal(charges[1].cost_nano,secondCost);
    t.mock.timers.tick(76000);
    for(const cold of await Promise.all([again(),again(),again()])){
      assert.equal(cold.status,409);
      assert.equal((await cold.json()).code,'reply_lost');
    }
    assert.deepEqual(receipts().map(row=>[row.id,row.period,row.free]),[[pending.id,-1,0]]);
    assert.deepEqual(balance(),{free_used:0,answered_today:1});
    assert.equal(db.prepare("SELECT used FROM atlas_limits WHERE bucket LIKE 'lost-answer:%'").get().used,1);
    assert.equal(db.prepare('SELECT questions FROM atlas_daily').get().questions,1);
    assert.deepEqual(spend(),charges);
    assert.deepEqual((await admin()).monthly,monthly);
    assert.deepEqual(calls,[first,next]);
  });

  test(kind+' a reused wire ID cannot replay a response approved for different recipients or dispatch again',async t=>{
    const {ask,routes,db}=await setup(t,kind);
    const calls=[],ticket=id();
    const provider=url=>{calls.push(url);return url===first?failure():ok()};
    assert.equal((await ask(provider,grants(routes.helper),ticket)).status,200);
    const different=await ask(provider,grants(routes.helper.slice(0,1)),ticket);
    assert.equal(different.status,409);
    assert.equal((await different.json()).code,'reply_lost');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds').get().n,1);
    assert.deepEqual(calls,[first,next]);
  });

  test(kind+' the first deadline bounds a stalled fetch and the fallback uses only the remaining time',async t=>{
    const api=await setup(t,kind,{ATLAS_SECOND_IMAGES:'1'});
    const original=AbortSignal.timeout,clocks=new Map();
    t.mock.method(AbortSignal,'timeout',ms=>{
      if(![30000,55000,8000,14000,13000,23000].includes(ms))return original(ms);
      const timer=new AbortController();clocks.set(ms,timer);return timer.signal;
    });
    for(const [feature,split,total] of [['helper',30000,55000],['text',8000,14000],['photo',13000,23000]]){
      const calls=[];
      const provider=(url,options)=>{
        calls.push(url);
        if(url===first){
          clocks.get(split).abort(new DOMException('first deadline','TimeoutError'));
          assert.ok(options.signal.aborted);
          return new Promise(()=>{});
        }
        assert.ok(!options.signal.aborted);
        clocks.get(total).abort(new DOMException('end','TimeoutError'));
        assert.ok(options.signal.aborted);
        return new Promise(()=>{});
      };
      const headers={authorization:'Bearer '+api.token,...grants(api.routes[feature])};
      const result=feature==='helper'?await api.ask(provider):await api.send(feature==='text'?'/api/language':'/api/sign',
        feature==='text'?text:photo,{headers,provider});
      assert.deepEqual(calls,[first,next]);
      assert.ok([408,502].includes(result.status));
      assert.equal(api.db.prepare('SELECT COUNT(*) n FROM atlas_spend_holds').get().n,0);
    }
    assert.equal(api.db.prepare('SELECT free_used FROM atlas_travelers').get().free_used,0);
    assert.equal((await api.admin()).monthly.unreported,6);
  });

  test(kind+' a reported 5xx and the answer use independent rates and cache fields',async t=>{
    const {ask,admin}=await setup(t,kind);
    const reply=recorded(stop('ignored'));
    const result=await ask(url=>url===first?new Response(reply.body,{status:500}):ok());
    assert.equal(result.status,200);
    const {daily,monthly}=await admin();
    assert.equal(daily[0].costNano,primaryCost+secondCost);
    assert.equal(monthly.costNano,primaryCost+secondCost);
    assert.equal(daily[0].cached,24);
    assert.equal(monthly.reservedNano,0);
  });

  test(kind+' the second reservation must fit after the first uncertain charge',async t=>{
    // The 80% share (528000) fits either 27000 or 521152 on its own.
    const api=await setup(t,kind,{ATLAS_MONTHLY_USD:'0.00066',ATLAS_PROVIDER_MAX_INPUT_TOKENS:'1000'});
    const {ask,db,admin}=api;
    const calls=[];
    const result=await ask(url=>{calls.push(url);return timeout()});
    assert.equal(result.status,429);
    assert.equal((await result.json()).code,'monthly_limit');
    assert.deepEqual(calls,[first]);
    assert.equal((await admin()).monthly.reservedNano,27000);
    assert.equal(db.prepare('SELECT free_used FROM atlas_travelers').get().free_used,0);
    api.env.ATLAS_AI_SECOND_COUNTRIES='ZZ';
    const headers={...country,...grants((await choices(api,country)).helper)};
    const retry=()=>ask(url=>{calls.push(url);return ok()},headers);
    assert.equal((await retry()).status,429);
    assert.deepEqual(calls,[first]);
    api.env.ATLAS_MONTHLY_USD='0.00068519'; // Exactly (27000 + 521152) / 80%.
    assert.equal((await retry()).status,200);
    assert.deepEqual(calls,[first,next]);
  });

  test(kind+' regional-only service uses its own full bound and rate without a default tariff',async t=>{
    const api=await setup(t,kind,{DEEPSEEK_API_KEY:'',ATLAS_INPUT_USD_PER_MILLION:undefined,
      ATLAS_AI_SECOND_COUNTRIES:'ZZ',ATLAS_AI_FALLBACK:'0',ATLAS_SECOND_MAX_OUTPUT_TOKENS:'1024'});
    const route=(await choices(api,country)).helper;
    const result=await api.ask((url,options)=>{
      assert.equal(url,next);
      assert.equal(JSON.parse(options.body).max_tokens,1024);
      assert.equal(api.db.prepare('SELECT reserved_nano FROM atlas_spend_holds').get().reserved_nano,65536*7+1024*13);
      return ok();
    },{...country,...grants(route)});
    assert.equal(result.status,200);
    const {monthly,daily}=await api.admin();
    assert.equal(monthly.costNano,secondCost);
    assert.equal(daily[0].costNano,secondCost);
    assert.equal(monthly.blocked,false);
  });

  test(kind+' the shared call cap and a zero ceiling cannot be bypassed by switching',async t=>{
    const {ask,env}=await setup(t,kind,{ATLAS_DAILY_REQUEST_LIMIT:'1'});
    let calls=0;
    const send=()=>ask(()=>{calls++;return failure()});
    assert.equal((await (await send()).json()).code,'service_limit');
    env.ATLAS_DAILY_REQUEST_LIMIT='500';env.ATLAS_MONTHLY_USD='0';
    assert.equal((await (await send()).json()).code,'monthly_limit');
    assert.equal(calls,1);
  });

  test(kind+' legacy, declined, stale and missing grants never dispatch to the second service',async t=>{
    const {ask,env,routes}=await setup(t,kind);
    const calls=[];
    const send=url=>{calls.push(url);return failure()};
    for(const headers of [{},grants(routes.helper.slice(0,1)),{'x-atlas-providers':'primary,'+id()+id()}]){
      assert.equal((await ask(send,headers)).status,502);
    }
    assert.deepEqual(calls,[first,first,first]);
    env.ATLAS_AI_SECOND_COUNTRIES='ZZ';
    assert.equal((await ask(send,country)).status,403);
    assert.equal((await ask(send,{...country,...grants(routes.helper)})).status,403);
    assert.deepEqual(calls,[first,first,first]);
  });

  test(kind+' 4xx, incomplete JSON, refusal, network errors and a later failed round never switch',async t=>{
    const {ask}=await setup(t,kind);
    for(const [expected,reply] of [[429,()=>new Response(null,{status:429})],[502,()=>new Response(null,{status:403})],
      [502,()=>new Response('{')],[502,()=>recorded({finish_reason:'stop',message:{refusal:'No',content:'No'}})],
      [502,()=>{throw new TypeError('connection')}],[502,()=>new Response(null,{status:307})]]){
      const sent=[];
      assert.equal((await ask(url=>{sent.push(url);return reply()})).status,expected);
      assert.deepEqual(sent,[first]);
    }
    const sent=[];
    const result=await ask(url=>{
      sent.push(url);
      if(sent.length>1)return failure();
      return recorded({finish_reason:'tool_calls',message:{content:'',tool_calls:[
        {type:'function',id:'q',function:{name:'lookup_guide',arguments:'{"topic":"money"}'}}
      ]}});
    });
    assert.equal(result.status,502);
    assert.deepEqual(sent,[first,first]);
  });

  test(kind+' a stalled body can switch only before the first answer byte',async t=>{
    const {ask}=await setup(t,kind);
    for(const partial of [false,true]){
      let reads=0;
      const calls=[];
      const result=await ask(url=>{
        calls.push(url);
        if(url!==first)return ok();
        return new Response(new ReadableStream({pull(controller){
          if(partial&&!reads++)controller.enqueue(new TextEncoder().encode('{'));
          else controller.error(new DOMException('fixture','TimeoutError'));
        }}));
      });
      assert.equal(result.status,partial?502:200);
      assert.deepEqual(calls,partial?[first]:[first,next]);
    }
  });

  test(kind+' a fallback stays selected for tools and the same deadline covers all rounds',async t=>{
    const {ask}=await setup(t,kind);
    const calls=[],signals=[];
    const result=await ask((url,options)=>{
      calls.push(url);signals.push(options.signal);
      if(url===first)return failure();
      if(calls.length===2)return recorded({finish_reason:'tool_calls',message:{content:'',tool_calls:[
        {id:'one',type:'function',function:{name:'lookup_guide',arguments:'{"topic":"money"}'}}
      ]}},true);
      return ok();
    });
    assert.equal(result.status,200);
    assert.deepEqual(calls,[first,next,next]);
    assert.equal(signals[1],signals[2]);
    assert.notEqual(signals[0],signals[1]);
  });

  test(kind+' edge and Play restrictions combine, unknown uses defaults, and no country enters an answer',async t=>{
    const api=await setup(t,kind,{ATLAS_AI_SECOND_COUNTRIES:'ZZ',ATLAS_AI_OFF_COUNTRIES:'CA',ATLAS_AI_SECOND_EXCLUDED_COUNTRIES:'DE'});
    const {ask,env,send}=api;
    const edge={'cf-ipcountry':'ca'};
    assert.equal((await choices(api,edge)).helper.length,kind==='local'?2:0);
    env.ATLAS_TRUST_PROXY_COUNTRY='1';
    assert.equal((await choices(api,edge)).helper.length,0);
    assert.equal((await choices(api,{'cf-ipcountry':'XX'})).helper.length,2);
    assert.equal((await choices(api,{'cf-ipcountry':'DE'})).helper.length,1);
    assert.deepEqual((await choices(api,{...country,...edge})).helper,[]);
    assert.deepEqual((await choices(api,{...country,'cf-ipcountry':'DE'})).text,[]);
    const regional=await choices(api,country);
    assert.equal(regional.helper[0].name,secondary.ATLAS_SECOND_NAME);
    assert.equal(regional.helper.length,1);
    assert.deepEqual(regional.photo,[]);
    assert.doesNotMatch(JSON.stringify(regional),/ZZ|\.invalid|recorded-|fixture-model|inputCap/);
    const calls=[];
    const provider=(url,options)=>{calls.push(url);assert.doesNotMatch(JSON.stringify(options.headers),/country|ZZ/i);return ok()};
    assert.equal((await ask(provider,{...country,...edge,...grants(regional.helper)})).status,503);
    assert.equal((await ask(provider,country)).status,403);
    assert.equal((await ask(provider,{...country,...grants(regional.helper)})).status,200);
    assert.deepEqual(calls,[next]);
    assert.equal((await (await send('/api/plan/status',undefined,{headers:edge})).json()).enabled,false);
    env.ATLAS_SECOND_NAME='Paper Kite Test Two';
    assert.equal((await ask(provider,{...country,...grants(regional.helper)})).status,403);
    env.ATLAS_SECOND_API_KEY='';
    assert.deepEqual((await choices(api,country)).helper,[]);
    assert.equal((await ask(provider,country)).status,503);
    assert.deepEqual(calls,[next]);
  });

  test(kind+' text and photos share consent, capability filtering and one slot per translation',async t=>{
    const api=await setup(t,kind);
    const {send,env,db,routes,token}=api;
    assert.equal(routes.text.length,2);assert.equal(routes.photo.length,1);
    const headers={authorization:'Bearer '+token,...grants(routes.text)};
    const calls=[];
    const provider=(url,options)=>{
      calls.push(url);
      if(url===first)return failure();
      const input=JSON.parse(options.body);
      return recorded(stop(input.response_format?'{"items":[{"original":"北门","translated":"North gate"}]}':'北门'),true);
    };
    const ticket=id();
    for(let n=0;n<2;n++)assert.equal((await (await send('/api/language',{...text,requestId:ticket},{headers,provider})).json()).translation,'北门');
    assert.equal((await send('/api/sign',photo,{headers,provider})).status,502);
    env.ATLAS_SECOND_IMAGES='1';
    assert.equal((await choices(api)).photo.length,2);
    assert.equal((await (await send('/api/sign',photo,{headers,provider})).json()).items[0].original,'北门');
    assert.deepEqual(calls,[first,next,first,first,next]);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots WHERE period<>-1').get().n,2);
    assert.equal(db.prepare('SELECT SUM(cost_nano) n FROM atlas_usage').get().n,2*secondCost);
  });
}

test('a disabled or incomplete configuration cannot opt anyone into a second provider',async t=>{
  assert.deepEqual(providerProblems({}),[]);
  assert.deepEqual(providerProblems(settings),[]);
  for(const invalid of [{ATLAS_AI_SECOND_COUNTRIES:'USA'},{ATLAS_SECOND_URL:'http://paper-kite.invalid/chat'},
    {ATLAS_SECOND_API_KEY:''},{ATLAS_SECOND_API_KEY:settings.DEEPSEEK_API_KEY},{ATLAS_SECOND_MAX_INPUT_TOKENS:'0'},
    {ATLAS_PROVIDER_MAX_INPUT_TOKENS:'-1'},{ATLAS_MONTHLY_USD:''},{ATLAS_ALL_STOP_PERCENT:'80'},{ATLAS_SECOND_NAME:'<script>'},
    {ATLAS_SECOND_INPUT_USD_PER_MILLION:''},{ATLAS_SECOND_IMAGES:'yes'},{ATLAS_SECOND_URL:'https://x:y@paper-kite.invalid/chat'}]){
    assert.ok(providerProblems({...settings,...invalid}).length);
  }
  const api=await setup(t,'worker',{ATLAS_AI_FALLBACK:'0'});
  assert.equal(api.routes.helper.length,1);
  api.env.ATLAS_AI_FALLBACK='1';
  api.env.ATLAS_SECOND_API_KEY=settings.DEEPSEEK_API_KEY;
  assert.equal((await choices(api)).helper.length,1);
  api.env.ATLAS_AI_OFF_COUNTRIES='bad';
  assert.deepEqual((await choices(api)).helper,[]);
});

test('the device remembers approved recipients and honours primary-only approval, change and withdrawal',async t=>{
  const api=await setup(t,'worker'),route=api.routes.helper;
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  const data=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>data.get(key)??null,setItem:(key,v)=>data.set(key,v),removeItem:key=>data.delete(key)
  }});
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage});
  assert.ok(consent(true));
  assert.equal(agreed(route,'helper'),false);
  consent(true,route,true);
  assert.equal(agreed(route,'text'),true);
  assert.deepEqual(providerHeaders(route),{'X-Atlas-Providers':'primary'});
  consent(true,route);
  assert.equal(providerHeaders(route)['X-Atlas-Providers'],grants(route)['x-atlas-providers']);
  assert.equal(agreed(route.slice(1),'helper'),false);
  consent(true,route,false,false,route.slice(0,1));
  assert.equal(agreed(route,'photo'),false);
  assert.equal(agreed(route.slice(0,1),'photo'),true);
  consent(true,route.slice(1),false,true,[]);
  assert.equal(agreed(route.slice(1),'helper'),false);
  assert.equal(agreed(route.slice(1),'photo'),false);
  assert.equal(agreed(route.slice(1),'text'),true);
  assert.equal(agreed(undefined,'text'),false);
  consent(false);
  assert.equal(data.size,0);
  assert.equal(agreed(route,'text'),false);
});
