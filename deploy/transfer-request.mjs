import {setTimeout as pause} from 'node:timers/promises';
import {tables} from '../server/export-source.mjs';
import {RowSizeError,rowLimit} from '../server/transfer-limits.mjs';

export class TransferUnavailable extends Error {
  constructor(){super('Transfer unavailable after four attempts. Keep writes paused and repeat the same command.')}
}

// Call only for read-only operations or statements with a replay guard.
// Never surface response bodies or request details in errors or retry logs.
export async function postJSON(send,url,token,data,wait=pause){
  const body=JSON.stringify(data);
  for(let attempt=0;attempt<4;attempt++){
    if(attempt)await wait(250*2**(attempt-1));
    let response;
    try{
      response=await send(url,{method:'POST',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(30_000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body});
      if(response.ok)return await response.json();
    }catch{continue}
    if(response.status===413&&tables.includes(data.table)){
      const error=await response.json().catch(()=>null);
      if(error?.table===data.table&&Number.isSafeInteger(error.bytes)&&error.bytes>rowLimit)
        throw new RowSizeError(data.table,error.bytes);
    }
    await response.body?.cancel().catch(()=>{});
    if(response.status!==429&&response.status<500)throw Error('Transfer request refused.');
  }
  throw new TransferUnavailable();
}
