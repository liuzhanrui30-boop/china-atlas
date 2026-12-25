import {privateHeader} from './public-cache.mjs';

// Optional post-cutover Sites entry. Old installed clients cannot change their
// service URL. Only these public API requests go to the new, fixed deployment.
const paths=new Set(['/api/sync','/api/backup','/api/plan','/api/plan/status','/api/diagnostics','/api/health','/api/membership/apple','/api/membership/apple/notifications','/api/membership/play',
  '/api/membership/play/notifications','/api/apple/notifications','/api/support','/api/support/agency','/api/rates','/api/weather','/api/language','/api/sign','/api/guide']);

export function legacyService({cloud,web},send=fetch){
  if(!cloud.startsWith('https://')||new URL(cloud).origin!==cloud||new URL(cloud).hostname.endsWith('.invalid'))
    throw Error('Set the production service address before enabling the legacy relay.');
  return {async fetch(request){
    const {pathname,search,origin}=new URL(request.url);
    if(origin===cloud)return new Response(null,{status:503});
    if(pathname==='/'&&request.method==='GET')
      return new Response(null,{status:302,headers:{Location:web+'/','Referrer-Policy':'no-referrer','Cache-Control':'no-store'}});
    if(!paths.has(pathname)&&!/^\/public\/media(?:\/[a-f0-9-]{36})?$/.test(pathname))return new Response(null,{status:404});
    if(search&&pathname!=='/api/weather'&&pathname!=='/public/media')return new Response(null,{status:400});
    const headers=new Headers();
    for(const name of ['Accept','Accept-Language','X-Atlas-Providers','X-Atlas-Play-Country','Content-Type','Origin','Authorization','X-Atlas-Device','Range',
      'Access-Control-Request-Method','Access-Control-Request-Headers']){
      if(request.headers.has(name))headers.set(name,request.headers.get(name));
    }
    // Filtering unknown headers must never turn a private reference read into a cache hit.
    if(request.method==='GET'&&['/api/guide','/api/rates','/api/weather'].includes(pathname)&&
       [...request.headers.keys()].some(privateHeader))headers.set('X-Atlas-Private','1');
    // Do not forward cookies, identity headers or a client-supplied IP.
    const result=await send(cloud+pathname+search,{method:request.method,headers,body:request.body,redirect:'error'});
    const response=new Response(result.body,{status:result.status,headers:result.headers});
    response.headers.delete('Set-Cookie');
    return response;
  }};
}
