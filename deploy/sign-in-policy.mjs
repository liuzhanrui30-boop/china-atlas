import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';

export const googleIdentity='https://accounts.google.com/gsi/';
// The Google button iframe checks the embedding origin. Never send a route or query to it.
export const signInReferrer='strict-origin-when-cross-origin';
const config=JSON.parse(readFileSync(new URL('../src/publicConfig.json',import.meta.url),'utf8'));

// Apply to the finished Expo shell so the loader, theme and offline retry
// scripts can run by exact hash. The policy itself makes no Google request.
export function protectApp(html,settings=process.env){
  const hashes=[];
  for(const [,attributes,body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)){
    if(/\bsrc\s*=/i.test(attributes)||!body)continue;
    const digest=createHash('sha256').update(body.replace(/\r\n?/g,'\n')).digest('base64');
    hashes.push("'sha256-"+digest+"'");
  }
  const services=new Set([new URL(config.cloud).origin,'https://commons.wikimedia.org/w/api.php']);
  for(const name of ['SYNC','PLANNER','TRANSLATE','SIGN','WEATHER','MEDIA','CONTENT']){
    const url=settings['EXPO_PUBLIC_'+name+'_URL'];
    if(url?.startsWith('https://'))services.add(new URL(url).origin);
  }
  const policy=[
    "script-src 'self' "+googleIdentity+"client "+hashes.join(' '),
    "frame-src 'self' "+googleIdentity,
    "connect-src 'self' blob: data: "+[...services,googleIdentity].join(' '),
    "style-src 'self' 'unsafe-inline' "+googleIdentity+"style",
    "base-uri 'self'","object-src 'none'"
  ].join('; ');
  return html.replace(/<head\b[^>]*>/i,head=>head+'<meta name="referrer" content="'+signInReferrer+'">'+
    '<meta http-equiv="Content-Security-Policy" content="'+policy+'">');
}
