// The same interface serves email challenges and the operator's budget alerts.
// A function adapter may also be injected by local callers and offline tests.
const mailbox=value=>typeof value==='string'&&value.length<=254&&/^[^\s@<>(),;:"\\[\]\x00-\x1f]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/.test(value);
const refused=()=>{throw Error('Mail delivery failed')};

function cloudflare(binding,Message,from) {
  if(typeof binding?.send!=='function'||typeof Message!=='function')return;
  return async({to,subject,text,id})=>{
    // Classic Workers send_email binding. Only ASCII, validated settings and
    // a challenge digest or budget event ID enter the MIME header section.
    const encoded=btoa(String.fromCharCode(...new TextEncoder().encode(text)));
    const raw=['From: '+from,'To: '+to,'Subject: '+subject,
      'Message-ID: <'+id+'@'+from.split('@')[1]+'>','Date: '+new Date().toUTCString(),
      'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64',
      '',...encoded.match(/.{1,76}/g),''].join('\r\n');
    try{await binding.send(new Message(from,to,raw))}catch{refused()}
  };
}

function resend(request,key,from) {
  if(typeof key!=='string'||!key.trim())return;
  return async({to,subject,text,id})=>{
    const body=JSON.stringify({from,to:[to],subject,text});
    const headers={'Content-Type':'application/json',Authorization:'Bearer '+key,'Idempotency-Key':id};
    // Retry a lost response or a transient upstream failure once. Both
    // attempts use the same message, idempotency key and challenge.
    for(let attempt=0;attempt<2;attempt++){
      try{
        const response=await request('https://api.resend.com/emails',{
          method:'POST',headers,body,redirect:'error',signal:AbortSignal.timeout(4000)
        });
        if(response.ok){
          const result=await response.json();
          if(typeof result?.id==='string'&&result.id)return;
        }
        if(response.status<500)break;
      }catch{/* Discard upstream details, including addresses and request bodies. */}
    }
    refused();
  };
}

export function withMailer(env,request){
  if(env.ATLAS_MAILER)return env;
  const from=env.ATLAS_MAIL_FROM;
  if(!mailbox(from))return env;
  const send=env.ATLAS_MAIL_PROVIDER==='cloudflare'?cloudflare(env.ATLAS_EMAIL,env.EmailMessage,from):
    env.ATLAS_MAIL_PROVIDER==='resend'?resend(request,env.ATLAS_RESEND_API_KEY,from):undefined;
  if(!send)return env;
  const recipient=env.ATLAS_BUDGET_EMAIL;
  const mailer={
    send({to,code,idempotencyKey}){
      if(!mailbox(to)||!/^\d{6}$/.test(code)||!/^atlas-code-[a-f0-9]{64}$/.test(idempotencyKey))refused();
      return send({to,id:idempotencyKey,subject:'China Atlas sign-in code',
        text:'China Atlas\n\n'+code+'\n\nYour sign-in code is valid for 10 minutes. Do not share it.\n登录验证码 10 分钟内有效，请勿转发。'});
    },
    sendBudgetWarning:mailbox(recipient)?({month,level,idempotencyKey})=>
      send({to:recipient,id:idempotencyKey,subject:'China Atlas usage warning',
        text:'China Atlas · '+month+'\n\nMonthly spending reached '+level+'% of the limit.\n本月费用已达预算的 '+level+'%。'}):undefined
  };
  return Object.assign(Object.create(env),{ATLAS_MAILER:mailer});
}
