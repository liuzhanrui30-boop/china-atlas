// The collector reconstructs this same closed schema. No free-form strings,
// original URLs, exception messages, function names or arbitrary frame data.
export const paths=['sync','backup','plan','plan/status','membership/play','membership/play/notifications',
  'membership/apple','membership/apple/notifications',
  'support','rates','weather','language','sign','guide'] as const;
export function routeLabel(path:string){
  return paths.find(name=>path==='/api/'+name);
}
const screens=['start','discover','city','place','region','route','routes','journey','journals','trips','plan',
  'assistant','toolkit','account','other'];
export const screenLabel=(value:unknown)=>typeof value==='string'&&screens.includes(value)?value:'other';
const kinds=['Error','TypeError','ReferenceError','RangeError','SyntaxError','URIError','Rejection','Network','HTTP4xx','HTTP5xx'];
export const errorKind=(name:unknown)=>typeof name==='string'&&kinds.includes(name)?name:'Error';

export function cleanReport(raw:unknown){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return;
  const {version,platform,screen,kind,route,frames}=raw as Record<string,unknown>;
  if(typeof version!=='string'||!/^\d{1,3}\.\d{1,3}\.\d{1,4}$/.test(version)||
     typeof platform!=='string'||!['web','ios','android'].includes(platform)||
     screenLabel(screen)!==screen||errorKind(kind)!==kind||
     typeof route!=='string'||(route!==''&&!paths.some(name=>name===route))||
     !Array.isArray(frames)||frames.length>4)return;
  const safe:number[][]=[];
  for(const pair of frames){
    if(!Array.isArray(pair)||pair.length!==2||pair.some(n=>!Number.isInteger(n)||n<0||n>9999999))return;
    safe.push([pair[0],pair[1]]);
  }
  return {version,platform,screen:screenLabel(screen),kind:errorKind(kind),route,frames:safe};
}
