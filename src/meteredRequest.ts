import {nonce,matchKey} from './requestToken';
import {read,write,removeKeys} from './storage';

const storageKey='pending-metered-v1',windowMs=2*86400000;
type Ticket={key:string;id:string};
let volatile:Ticket[]|undefined;
function pending(){
  let rows:unknown=volatile;
  if(!rows)try{rows=JSON.parse(read(storageKey)??'[]')}catch{return []}
  return (Array.isArray(rows)?rows:[]).filter((r):r is Ticket=>
    typeof r?.key==='string'&&typeof r.id==='string'&&/^\d{13}\.[a-f0-9]{32}$/.test(r.id)&&
    Number(r.id.slice(0,13))+windowMs>Date.now()).slice(-16);
}
function save(rows:Ticket[]){
  try{
    if(rows.length)write(storageKey,JSON.stringify(rows.slice(-16)));
    else removeKeys([storageKey]);
    volatile=undefined;
  }catch{volatile=rows.slice(-16)}
}
export const hasPendingRequest=()=>pending().length>0;

// Persist only a random operation ID and an opaque, credential-scoped match
// value. Reopening the app never sends anything until the traveller submits.
export async function meteredRequest(
  transport:typeof fetch,endpoint:string,identity:string,body:object,init:RequestInit,
  current:()=>boolean,retryOnly=false
){
  const key=await matchKey(JSON.stringify([identity,endpoint,body]));
  const rows=pending(),old=rows.find(r=>r.key===key);
  if(retryOnly&&!old)return;
  const id=old?.id??Date.now()+'.'+nonce();
  function check(){
    if(init.signal?.aborted||!current())throw Error('Cancelled');
  }
  check();
  if(!old)save([...rows,{key,id}]);
  const options={...init,body:JSON.stringify({...body,requestId:id})};
  // A missing reply is ambiguous. Retry the exact same operation only once.
  // Retain the ticket through a dropped body, cancellation or process exit.
  for(let pass=0;;pass++){
    check();
    try{
      const response=await transport(endpoint,{...options,referrerPolicy:'no-referrer'});
      const data=response.ok?await response.json():undefined;
      if(!current())return;
      check();
      // A rate limit on a retry says nothing about the first charge.
      if(response.ok||(!old&&!pass&&[400,401,403,413,429].includes(response.status)))
        save(pending().filter(r=>r.id!==id));
      return {response,data};
    }catch(error){
      if(pass||!(error instanceof TypeError))throw error;
    }
  }
}
