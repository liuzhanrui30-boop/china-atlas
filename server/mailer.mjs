// The same interface serves email challenges and the operator's budget alerts.
// A function adapter may also be injected by local callers and offline tests.
const mailbox=value=>typeof value==='string'&&value.length<=254&&/^[^\s@<>(),;:"\\[\]\x00-\x1f]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(value);
const refused=(delivery='rejected')=>{throw Object.assign(Error('Mail delivery failed'),{delivery})};

function cloudflare(binding,from) {
  if(typeof binding?.send!=='function')return;
  return async({to,subject,text})=>{
    // The binding constructs the message and has no deduplication key.
    let receipt;
    try{receipt=await binding.send({from,to,subject,text})}
    catch(error){
      const code=error?.code;
      if(typeof code==='string'&&/^E_[A-Z_]+$/.test(code))console.warn(code);
      refused();
    }
    if(typeof receipt?.messageId!=='string'||!receipt.messageId.trim())refused();
  };
}

const resendErrors=new Set(['invalid_idempotent_request','concurrent_idempotent_requests',
  'rate_limit_exceeded','daily_quota_exceeded','monthly_quota_exceeded','validation_error']);

function resend(request,key,from) {
  if(typeof key!=='string'||!key.trim())return;
  return async({to,subject,text,id})=>{
    if(typeof id!=='string'||!id.length||id.length>256)refused();
    const body=JSON.stringify({from,to:[to],subject,text});
    const headers={'User-Agent':'china-atlas/1.0','Content-Type':'application/json',
      Authorization:'Bearer '+key,'Idempotency-Key':id};
    // A timed-out send may still be running when the retry arrives. Allow
    // one short wait for that conflict, within the client's 15-second timeout.
    let waited=false;
    for(let attempt=1;attempt<=3;attempt++){
      let response,result;
      try{
        response=await request('https://api.resend.com/emails',{
          method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(4000)
        });
        result=await response.json();
      }catch{
        // The connection can also break after the HTTP 200 headers arrive.
        if(attempt===1&&(!response||response.status===200||response.status>=500))continue;
        refused('unknown');
      }
      if(response.status>=500&&attempt===1)continue;
      if(response.status===200&&typeof result?.id==='string'&&result.id.trim())return;
      const name=result?.name;
      if(response.status===409&&name==='concurrent_idempotent_requests'&&!waited){
        waited=true;
        await new Promise(resolve=>setTimeout(resolve,250));
        continue;
      }
      if(resendErrors.has(name))console.warn(name);
      if(response.status===409&&name==='invalid_idempotent_request')refused('conflict');
      // A first-attempt rejection is safe to release for a later budget check.
      // An earlier timeout, a concurrent send or a missing receipt is ambiguous.
      const rejected=attempt===1&&response.status>=400&&response.status<500&&response.status!==409;
      refused(rejected?'rejected':'unknown');
    }
    refused();
  };
}

export function withMailer(env,request){
  if(env.ATLAS_MAILER)return env;
  const from=env.ATLAS_MAIL_FROM;
  if(!mailbox(from))return env;
  const send=env.ATLAS_MAIL_PROVIDER==='cloudflare'?cloudflare(env.ATLAS_EMAIL,from):
    env.ATLAS_MAIL_PROVIDER==='resend'?resend(request,env.ATLAS_RESEND_API_KEY,from):undefined;
  if(!send)return env;
  const recipient=env.ATLAS_BUDGET_EMAIL;
  const mailer={
    budgetRetryWindowMs:env.ATLAS_MAIL_PROVIDER==='cloudflare'?0:24*60*60*1000,
    send({to,code,idempotencyKey}){
      if(!mailbox(to)||!/^\d{6}$/.test(code)||!/^atlas-code-[a-f0-9]{64}$/.test(idempotencyKey))refused();
      return send({to,id:idempotencyKey,subject:'China Atlas sign-in code · 登录验证码',
        text:'China Atlas\n\n'+code+'\n\nYour sign-in code is valid for 10 minutes. Do not share it.\n登录验证码 10 分钟内有效，请勿转发。'});
    },
    sendBudgetWarning:mailbox(recipient)?({month,level,idempotencyKey})=>
      send({to:recipient,id:idempotencyKey,subject:'China Atlas budget alert · 预算提醒',
        text:'China Atlas · '+month+'\n\nMonthly spending reached '+level+'% of the limit.\n本月费用已达预算的 '+level+'%。'}):undefined
  };
  return Object.assign(Object.create(env),{ATLAS_MAILER:mailer});
}
