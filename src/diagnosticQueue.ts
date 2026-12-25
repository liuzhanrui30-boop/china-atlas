import {cleanReport,errorKind,screenLabel} from './diagnosticFields';

const day=86400000;
const queueKey='diagnostics-queue',dayKey='diagnostics-day';
type Storage={read:(key:string)=>string|null;write:(key:string,value:string)=>void};
type Input={storage:Storage;allowed:()=>boolean;platform:string;version:string;screen:()=>string;
  send:(payload:object,signal:AbortSignal)=>Promise<{ok:boolean;status:number}>};
const nonce=()=>globalThis.crypto?.randomUUID?.().replace(/-/g,'')??
  Array.from({length:4},()=>Math.floor(Math.random()*2**32).toString(16).padStart(8,'0')).join('');
function frames(value:unknown){
  const stack=typeof value==='string'?value.slice(0,4096):'';
  const items:number[][]=[];
  for(const line of stack.split('\n').slice(0,16)){
    // Ignore free-form first lines and never retain a file, method or URL.
    const match=/^(?:\s*at\s+|[^\s@]*@).*:(\d{1,7}):(\d{1,7})\)?\s*$/.exec(line);
    if(match)items.push([Number(match[1]),Number(match[2])]);
    if(items.length===4)break;
  }
  return items;
}
export function queue({storage,allowed,platform,version,screen,send}:Input){
  const period=()=>Math.floor(Date.now()/day)*day;
  function read(key:string){
    try{return JSON.parse(storage.read(key)??'null')}catch{return null}
  }
  function save(key:string,value:unknown){
    try{storage.write(key,JSON.stringify(value))}catch{/* reporting is optional */}
  }
  function checked(input:any){
    if(input?.day!==period())return;
    if(input.event==='error'){
      const report=cleanReport(input);
      if(report)return {event:'error',day:input.day,...report};
    }else if(['active','trip'].includes(input.event)&&typeof input.nonce==='string'&&/^[a-f0-9]{32}$/.test(input.nonce)){
      return {event:input.event,day:input.day,nonce:input.nonce};
    }
  }
  const initial=read(queueKey);
  const items:object[]=Array.isArray(initial)?initial.slice(-5).map(checked).filter(item=>item!==undefined):[];
  let busy=false,closed=false,abort:AbortController|undefined;
  const enabled=()=>!closed&&allowed();
  async function flush(){
    if(busy||!enabled())return;
    busy=true;
    try{
      while(items.length&&enabled()){
        const item=items[0]!,payload=checked(item);
        if(payload){
          const controller=abort=new AbortController();
          const timer=setTimeout(()=>controller.abort(),10000);
          try{
            const result=await send(payload,controller.signal);
            if(!result.ok&&(result.status===429||result.status>=500))break;
          }catch{break}finally{clearTimeout(timer)}
        }
        if(!enabled())return;
        if(items[0]===item)items.shift();
        save(queueKey,items);
      }
    }finally{busy=false}
  }
  function append(value:object){
    if(!enabled())return;
    const event=checked({...value,day:period()});
    if(!event)return;
    items.push(event);
    if(items.length>5)items.shift();
    save(queueKey,items);
    void flush();
  }
  let lastDay=-1;
  function active(){
    if(!enabled())return;
    const today=period();
    if(lastDay!==today){
      lastDay=today;
      const old=read(dayKey);
      const code=old?.day===today&&typeof old.nonce==='string'&&/^[a-f0-9]{32}$/.test(old.nonce)?old.nonce:nonce();
      save(dayKey,{day:today,nonce:code});
      append({event:'active',nonce:code});
    }else void flush();
  }
  return {active,flush,trip:()=>append({event:'trip',nonce:nonce()}),
    error:(error:unknown,kind?:string,route='')=>{
      try{
        if(!enabled())return;
        const e=error as {name?:unknown;stack?:unknown}|null;
        append({event:'error',version,platform,screen:screenLabel(screen()),kind:errorKind(kind??e?.name),route,frames:frames(e?.stack)});
      }catch{/* never throw from an error handler */}
    },
    stop(){closed=true;abort?.abort();items.length=0}};
}
