import {nonce,matchKey} from './requestToken';
import {read,write,removeKeys} from './storage';

const storageKey='pending-metered-v1',windowMs=2*86400000;
type Ticket={key:string;id:string;created:number};
let volatile:Ticket[]|undefined;
function pending(){
  let rows:unknown=volatile;
  if(!rows)try{rows=JSON.parse(read(storageKey)??'[]')}catch{return []}
  if(!Array.isArray(rows))return [];
  const now=Date.now();
  const valid=rows.filter((r):r is Ticket=>
    typeof r?.key==='string'&&typeof r.id==='string'&&/^[a-f0-9]{32}$/.test(r.id)&&
    Number.isSafeInteger(r.created)&&r.created<=now&&now-r.created<windowMs).slice(-16);
  if(valid.length!==rows.length)save(valid);
  return valid;
}
function save(rows:Ticket[]){
  try{
    if(rows.length)write(storageKey,JSON.stringify(rows.slice(-16)));
    else removeKeys([storageKey]);
    volatile=undefined;
  }catch{volatile=rows.slice(-16)}
}
export const hasPendingRequest=()=>pending().length>0;

// The clock is local to the ticket. Only the random bytes go on the wire.
// Reopening the app never sends anything until the traveller submits.
export async function meteredRequest(
  transport:typeof fetch,endpoint:string,identity:string,body:object,init:RequestInit,
  current:()=>boolean,retryOnly=false
){
  // Match the ordered recipients the traveller approved, including a possible
  // fallback. A legacy ticket without a header always meant primary only.
  // Other headers (notably the Play country) never enter the stored digest.
  const recipients=new Headers(init.headers).get('X-Atlas-Providers')??'primary';
  const key=await matchKey(JSON.stringify(recipients==='primary'
    ?[identity,endpoint,body]:[identity,endpoint,body,recipients]));
  const rows=pending(),old=rows.find(r=>r.key===key);
  if(retryOnly&&!old)return;
  const id=old?.id??nonce();
  function check(){
    if(init.signal?.aborted||!current())throw Error('Cancelled');
  }
  check();
  if(!old)save([...rows,{key,id,created:Date.now()}]);
  const options={...init,body:JSON.stringify({...body,requestId:id})};
  // A missing reply is ambiguous. Retry the exact same operation only once.
  // Retain the ticket through a dropped body, cancellation or process exit.
  for(let pass=0;;pass++){
    check();
    try{
      const response=await transport(endpoint,{...options,referrerPolicy:'no-referrer'});
      const data=response.ok?await response.json():undefined;
      const lost=response.status===409&&(await response.clone().json().catch(()=>null))?.code==='reply_lost';
      if(!current())return;
      check();
      // A rate limit on a retry says nothing about the first charge.
      if(response.ok||lost||(!old&&!pass&&[400,401,403,413,429].includes(response.status)))
        save(pending().filter(r=>r.id!==id));
      return {response,data};
    }catch(error){
      if(pass||!(error instanceof TypeError))throw error;
    }
  }
}
