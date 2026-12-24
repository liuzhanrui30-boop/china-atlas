import assert from 'node:assert/strict';
import config from '../src/publicConfig.json' with {type:'json'};

const google='https://accounts.google.com', origin=new URL(config.web).origin;
const script=google+'/gsi/client', frame=google+'/gsi/button';

// Reusing a URL with a fragment can leave the previous document and its session alive.
let visit=0;
export async function openSignInPage(page,path){
  const response=await page.goto(config.web+path+'?invite=private-test-value&visit='+(++visit)+'#trip');
  assert.ok(response,'Expected a new document response for '+path);
  assert.equal(response.status(),200);
  assert.doesNotMatch(response.headers()['cross-origin-opener-policy']??'',/(?:^|,)\s*same-origin\s*(?:;|,|$)/i);
  const policies=await page.locator('meta[name="referrer"]').evaluateAll(nodes=>nodes.map(n=>n.content));
  assert.deepEqual(policies,['strict-origin-when-cross-origin']);
}

// Use real subresource and iframe navigations. Only the two stubbed responses
// are served, so the browser itself constructs both Referer headers.
export async function stubGoogleButton(page,{blockFirst}={}){
  const calls=[];
  const intercept=async route=>{
    const req=route.request();
    calls.push({url:req.url(),type:req.resourceType(),referer:req.headers().referer});
    if(req.url()===script){
      if(blockFirst&&calls.length===1){
        await blockFirst;
        return route.abort().catch(()=>{});
      }
      return route.fulfill({contentType:'application/javascript',body:`
        window.google={accounts:{id:{
          initialize(options){this.options=options},
          renderButton(host){
            const button=document.createElement('iframe');
            button.title='Recorded Google account';
            button.width='200';button.height='52';
            button.src='${frame}';
            addEventListener('message',event=>{
              if(event.origin!=='${google}'||event.source!==button.contentWindow||event.data!=='choose')return;
              const {callback,client_id,nonce}=this.options;
              callback({credential:client_id+'|'+nonce});
            });
            host.appendChild(button);
          }
        }}};
      `});
    }
    if(req.url()===frame)return route.fulfill({contentType:'text/html',body:`
      <!doctype html><body style="margin:0"><button style="height:44px">Recorded Google account</button>
      <script>document.querySelector('button').onclick=()=>parent.postMessage('choose','${origin}')</script>
    `});
    return route.abort();
  };
  const pattern=google+'/**';
  await page.route(pattern,intercept);
  return {
    expect(...types){
      assert.deepEqual(calls,types.map(type=>({url:type==='script'?script:frame,type,referer:origin+'/'})));
    },
    click:()=>page.frameLocator('iframe[src="'+frame+'"]').getByRole('button',{name:'Recorded Google account'}).click(),
    dispose:()=>page.unroute(pattern,intercept),
  };
}
