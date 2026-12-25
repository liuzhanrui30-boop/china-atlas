// No production settings, credentials, providers or delivery services here.
export const count=200000,actors=4093;
export const bearer=i=>i.toString(16).padStart(64,'0');
export const home=i=>'fixture-'+i;
export const login=i=>({provider:'email',email:'fixture'+i+'@example.invalid',nonce:bearer(count+i),
  code:String(100000+i),device:'synthetic-device-'+i});
export const day=86400000;
export const usage={prompt_tokens:16,completion_tokens:8,total_tokens:24,prompt_cache_hit_tokens:0};
export function simulatedAI(url,options){
  if(url!=='https://api.deepseek.com/chat/completions')throw Error('External provider forbidden.');
  const text=JSON.parse(options.body).max_tokens===768;
  return Response.json({usage,choices:[{finish_reason:'stop',message:{content:text?'请给我一杯茶。':'Green tea is usually mild.'}}]});
}
// One synthetic accounting unit per token. No actual tariff or live provider.
export const fixturePolicy={
  DEEPSEEK_API_KEY:'simulated',ATLAS_EMAIL_SIGN_IN:'1',ATLAS_MAILER:{send(){throw Error('No deliveries')}},
  ATLAS_DAILY_REQUEST_LIMIT:'10000',ATLAS_DAILY_TEXT_CALLS:'10000',
  ATLAS_INPUT_USD_PER_MILLION:'0.001',ATLAS_OUTPUT_USD_PER_MILLION:'0.001',
  ATLAS_MONTHLY_USD:'1',ATLAS_PROVIDER_MAX_INPUT_TOKENS:'4096'
};
export const question=(token,requestId)=>({language:'en',token,requestId,messages:[{role:'user',content:'Which tea is mild?'}]});
export const translation=requestId=>({language:'it',reverse:false,text:'Un tè, per favore.',requestId});
export const write=(token,version=1,language='zh')=>({action:'write',version,token,
  changes:[{kind:'settings',id:'main',revision:version===1?0:version,payload:{language}}]});
export const cities=['beijing','shanghai','xian','chengdu','hangzhou','guangzhou'];
// Browser and proxy metadata must not fragment or disable the public cache.
export const publicHeaders=[
  {accept:'*/*','accept-language':'en-US,en;q=0.9','sec-fetch-dest':'empty','sec-fetch-mode':'cors',
    'sec-fetch-site':'same-site',priority:'u=1, i',dnt:'1','sec-gpc':'1','if-none-match':'"fixture"',
    'user-agent':'Mozilla/5.0 Chrome/131.0.0.0 Safari/537.36'},
  {accept:'application/json','x-requested-with':'org.example.webview','save-data':'on',
    'if-modified-since':'Wed, 23 Dec 2026 12:00:00 GMT','user-agent':'Mozilla/5.0 (Linux; Android 14; wv) Chrome/131.0.0.0 Mobile Safari/537.36'},
  {'x-real-ip':'192.0.2.18','cf-ray':'abc123-HKG','cf-ipcountry':'HK','cf-ew-via':'15',
    'cdn-loop':'cloudflare','x-forwarded-proto':'https',te:'trailers','content-length':'0'}
];
// A permutation spreads nearby calls across the mix. A sign-in uses a fresh,
// pre-issued challenge. Each slot is exactly one request.
export function visit(index){
  const p=index*37%100,group=Math.floor(index/100)+1;
  const actor=index%actors+1,token=bearer(actor),auth={authorization:'Bearer '+token};
  const requestId=(index+1).toString(16).padStart(32,'0');
  const action=(name,path,data,headers={})=>({name,path:'/api/'+path,data,headers,actor});
  if(p<20)return action('open','plan/status',undefined,p%2?auth:{});
  const browser=publicHeaders[index%publicHeaders.length];
  if(p<39)return action('weather','weather?city='+cities[(index+group)%cities.length],undefined,browser);
  if(p<44)return action('rates','rates',undefined,browser);
  if(p<55)return action('guide','guide',undefined,browser);
  if(p<75)return action('sync','sync',{action:'read',backup:true,token});
  if(p<88)return action('backup','backup',{action:'read',token,...p%3?{version:1}:{}});
  if(p<90){
    const id=actors+group*2+(p-88);
    return {...action('save','backup',write(bearer(id))),actor:id};
  }
  if(p===90)return action('sign-in','sync',{action:'signIn',...login(group)});
  if(p<95)return action('question','plan',question(token,requestId));
  return action('translation','language',translation(requestId),auth);
}
