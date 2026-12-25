(() => {
  const byId = id => document.getElementById(id);
  const text = (en,zh) => document.documentElement.lang==='zh-CN' ? zh : en;
  const recipients=byId('ai-recipients');
  if(recipients||byId('helper-faq')){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    fetch(document.body.dataset.api.replace(/\/support$/,'/plan/status'),{
      headers:{Accept:'application/vnd.atlas.status+json'},credentials:'omit',referrerPolicy:'no-referrer',
      cache:'no-store',redirect:'error',signal:controller.signal
    }).then(r=>r.ok?r.json():null).then(async data=>{
      const routes=data?.providers;
      if(!routes||!['helper','text','photo'].every(k=>Array.isArray(routes[k])&&
        routes[k].every(p=>typeof p?.name==='string'&&p.name.trim())))return;
      const signIn=data.signInPaused?null:data.signIn;
      const email=signIn?.email===true;
      let google=false;
      // A native audience alone cannot provide a web sign-in button.
      if(signIn?.google===true){
        try{
          const response=await fetch(document.body.dataset.sync,{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({action:'deletionMethods'}),signal:controller.signal,credentials:'omit',
            referrerPolicy:'no-referrer',cache:'no-store',redirect:'error'});
          const id=response.ok&&(await response.json()).googleClientId;
          google=typeof id==='string'&&!!id.trim();
        }catch{/* Key verification remains available. */}
      }
      const helper=data.enabled===true&&routes.helper.length>0&&(email||google);
      const photo=routes.photo.length>0,translation=routes.text.length>0||photo;
      const available={helper,photo,email,google,translation,online:helper||translation,
        billing:helper&&data.playBilling===true};
      for(const [name,show] of Object.entries(available)){
        for(const item of document.querySelectorAll('[data-'+name+']')){
          if(show)item.hidden=false;
          else item.remove();
        }
      }
      if(available.billing){
        const allowance=byId('helper-allowance'),n=data.dailyQuestionLimit;
        if(allowance&&Number.isSafeInteger(n)&&n>0)allowance.textContent=text(
          'With a pass or subscription, you can ask up to '+n+' Helper '+(n===1?'question':'questions')+' a day. The limit resets at midnight UTC.',
          '通行证或订阅有效期间，每天最多可向小助手提问 '+n+' 次。每日 UTC 零点重置。');
      }
      if(!recipients)return;
      const lines=[];
      for(const [key,label] of [['helper',text('Helper','小助手')],['text',text('Text translation','文字翻译')],['photo',text('Photo translation','照片翻译')]]){
        if(key==='helper'&&!helper)continue;
        const names=routes[key].map(p=>p.name);
        if(names?.length)lines.push(label+' · '+names.join(text(' or ',' 或 ')));
      }
      recipients.textContent=lines.join(' / ');
    }).catch(()=>{}).finally(()=>clearTimeout(timer));
  }
  const policy=byId('agency-policy');
  if(policy?.content){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    fetch(document.body.dataset.api+'/agency',{credentials:'omit',referrerPolicy:'no-referrer',
      cache:'no-store',redirect:'error',signal:controller.signal})
      .then(response=>response.ok?response.json():null).then(data=>{
        const {legalName,licence}=data?.agency??{};
        if(typeof legalName!=='string'||!legalName.trim()||typeof licence!=='string'||!licence.trim())return;
        const section=policy.content.cloneNode(true);
        section.querySelector('#agency-recipient').textContent=legalName+' · '+text('Licence number','许可证号')+' '+licence;
        policy.replaceWith(section);
      }).catch(()=>{}).finally(()=>clearTimeout(timer));
    return;
  }
  const report = (message,error=false) => {
    byId('status').dataset.error=String(error);
    byId('status').textContent=message;
    byId('status').scrollIntoView({block:'nearest'});
  };
  const form=byId('request'), lookup=byId('lookup'), receipt=byId('receipt'), thread=byId('ticket');
  let busy=false, controller;
  const category = new URLSearchParams(location.search).get('topic');
  if([...byId('category').options].some(opt=>opt.value===category))byId('category').value=category;
  const place=new URLSearchParams(location.search).get('place');
  if(category==='correction'&&place&&/^[a-z0-9-]{1,60}$/.test(place))byId('message').value='['+place+'] ';
  const expireAt = t => new Date(t).toLocaleString(text('en-US','zh-CN'),{
    year:'numeric',month:text('short','long'),day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  });
  async function send(action){
    if(busy)return;
    const key=receipt.value.trim().toLowerCase();
    const create=action==='create';
    if(!create && !/^[a-f0-9]{64}$/.test(key))return report(text('Paste all 64 characters of your receipt.','请粘贴完整的 64 位回执。'),true);
    if(action==='delete' && !confirm(text('Permanently delete this request and its reply?','永久删除此留言与回复？')))return;
    if(create && key && !confirm(text('Save your existing receipt first. Replace it with a new receipt?','请保存好此前的回执。是否用新回执替换？')))return;
    busy=true; controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),15000);
    const payload=create?{action,category:byId('category').value,message:byId('message').value.trim(),consent:byId('agree').checked}:{action,receipt:key};
    document.querySelectorAll('input,textarea,button,select').forEach(el=>el.disabled=true);
    report(text('Working…','处理中…'));
    try{
      const res=await fetch(document.body.dataset.api,{method:'POST',headers:{'Content-Type':'application/json'},referrerPolicy:'no-referrer',cache:'no-store',credentials:'omit',body:JSON.stringify(payload),signal:controller.signal});
      if(!res.ok)throw Error(String(res.status));
      const result=await res.json();
      if(action==='delete'){
        clear();
        report(text('Request and reply deleted.','留言和回复已删除。'));
        return;
      }
      if(create){
        if(typeof result?.receipt!=='string'||!/^[a-f0-9]{64}$/.test(result.receipt)||
            !Number.isSafeInteger(result.expires))throw Error('Unconfirmed');
        receipt.value=result.receipt; form.reset();
      }
      byId('question').textContent=create?payload.message:result.message;
      byId('answer').textContent=result.reply || text('No reply yet. Check again with your receipt.','暂无回复，稍后可凭回执查询。');
      if(result.category==='agency')byId('answer').textContent=result.answered?
        text('Marked as answered by email.','已标记为邮件回复。'):text('The agency will reply by email.','旅行社会通过邮件回复。');
      byId('expires').textContent=text('Expires ','到期时间 ')+expireAt(result.expires);
      thread.hidden=false;
      report(create?text('Sent. Save the receipt below in a safe place. We cannot recover it.','已提交。请妥善保存下方回执，丢失后无法找回。'):text('Message found.','已找到留言。'));
      lookup.scrollIntoView({block:'center'});
    }catch(err){
      const errors={'429':text('Too many requests. Try again later.','请求过多，请稍后再试。'),'400':text('Check the length and remove any account keys or payment details.','请检查字数，移除登录密钥和支付信息。'),'404':text('No active request found. Check the receipt or its expiry.','未找到有效留言，请检查回执或有效期。')};
      report(errors[err.message]||text('Couldn’t confirm the result. Check your connection and try again.','未能确认操作结果，请检查网络后重试。'),true);
    }finally{
      busy=false;clearTimeout(timeout);
      document.querySelectorAll('input,textarea,button,select').forEach(el=>el.disabled=false);
    }
  }
  function hide(){
    thread.hidden=true;
    for(const id of ['question','answer','expires'])byId(id).textContent='';
  }
  function clear(){hide();receipt.value='';byId('status').textContent=''}
  form.onsubmit=e=>{e.preventDefault();send('create')};
  lookup.onsubmit=e=>{e.preventDefault();send('read')};
  receipt.oninput=hide;
  byId('delete').onclick=()=>send('delete');
  byId('clear').onclick=clear;
  byId('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(receipt.value.trim());report(text('Receipt copied. Keep it private.','回执已复制，请勿分享。'))}
    catch{receipt.select();report(text('Select and copy the complete code.','请选择并复制完整回执。'))}
  };
  window.addEventListener('pagehide',()=>{controller?.abort();clear();form.reset()});
})();
