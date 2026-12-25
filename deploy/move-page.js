// The validation and storage code loads only after a person chooses to copy.
const scriptURL=new URL('trips.js',document.currentScript.src);
let loading;
function library(){
  return loading??=new Promise((done,fail)=>{
    const script=document.createElement('script');
    script.src=scriptURL.href;
    script.onload=()=>done(window.AtlasMove);
    script.onerror=()=>{loading=undefined;fail(Error('offline'))};
    document.head.append(script);
  });
}

const {oldWeb,web}=document.body.dataset;
const old=new URL(oldWeb).origin,next=new URL(web).origin;
const sender=location.origin===old;
const action=document.querySelector('button'),link=document.querySelector('a');
const guide=sender&&link.href?.startsWith(web+'/guides/');
const status=document.querySelector('[role=status]');
let zh=navigator.language.startsWith('zh');
try{
  const language=localStorage.getItem('china-atlas:language');
  if(language==='en'||language==='zh')zh=language==='zh';
}catch{}
const t=(en,cn)=>zh?cn:en;
document.documentElement.lang=zh?'zh-CN':'en';
const show=text=>{status.textContent=text};
const fail=()=>show(t('Could not copy all trips. Check browser storage and try again. The originals are still here.',
  '未能复制全部行程。请检查浏览器存储空间后重试。原行程仍在。'));
const finish=(added,kept)=>{
  action.hidden=true;
  show(t(`Copied ${added}. Kept ${kept} existing plans.`,`已复制 ${added} 项。保留了 ${kept} 项已有计划。`));
  if(!guide)link.href=web+'/trips/';
  link.textContent=guide?t('Open guide','打开攻略'):t('Open trips','查看行程');
};
function setup(){
  if(top!==self||old===next||![old,next].includes(location.origin))return;
  if(location.search||location.hash)history.replaceState(null,'',location.pathname);
  document.querySelector('h1').textContent=sender?t('China Atlas has moved','中国旅行地图已迁移'):t('Save trips here?','在这里保存行程？');
  document.querySelector('p').textContent=sender?
    t('Copy trips saved in this browser to the new site, including bookings, notes and spending. Sign-in details stay here.',
      '可将本浏览器保存的行程复制到新网站，包括预订、备注和支出。登录信息不会转移。'):
    t('Existing trips stay as they are. If trip backup is on, your backup settings apply to the copies.',
      '已有行程不会被覆盖。如已开启行程备份，备份设置也适用于复制的行程。');
  document.querySelector('strong').textContent=web;
  action.textContent=sender?t('Copy my trips','复制我的行程'):t('Save trips here','在这里保存行程');
  link.textContent=guide?t('Open guide without copying','不复制，直接打开攻略'):t('Continue without copying','不复制，直接进入');
  action.hidden=false;
  if(sender){
    let child,waiting=false;
    action.onclick=()=>{
      child=window.open(web+'/move/','_blank');
      waiting=!!child;
      show(child?t('Confirm in the new tab.','请在新标签页确认。'):t('Allow a new tab and try again.','请允许打开新标签页后重试。'));
    };
    window.addEventListener('message',async event=>{
      if(!child||event.source!==child||event.origin!==next)return;
      const response=event.data;
      if(waiting&&response?.type==='atlas:ready'&&typeof response.nonce==='string'){
        waiting=false;
        const receiver=child;
        try{
          const {packTrips}=await library();
          const rows=await packTrips(localStorage);
          if(child===receiver)receiver.postMessage({type:'atlas:trips',nonce:response.nonce,rows},next);
        }catch{fail();receiver.postMessage({type:'atlas:failed'},next)}
      }else if(!waiting&&response?.type==='atlas:done'){
        finish(response.added,response.kept);child=null;
      }else if(response?.type==='atlas:failed'){fail();child=null}
    });
  }else{
    const parent=window.opener;
    if(!parent){
      action.hidden=true;
      show(t('Start from the old site in this browser.','请用本浏览器从旧网站开始。'));
      link.href=oldWeb+'/';link.textContent=t('Open the old site','打开旧网站');
      return;
    }
    let nonce;
    action.onclick=()=>{
      nonce=crypto.randomUUID();
      parent.postMessage({type:'atlas:ready',nonce},old);
      show(t('Waiting for the old tab. Keep both tabs open.','正在等待旧页面。请保留两个标签页。'));
    };
    window.addEventListener('message',async event=>{
      if(!nonce||event.source!==parent||event.origin!==old)return;
      const data=event.data;
      if(data?.type==='atlas:failed'){nonce=undefined;fail();return}
      if(data?.type!=='atlas:trips'||data.nonce!==nonce)return;
      nonce=undefined;action.disabled=true;
      try{
        const {acceptTrips}=await library();
        const copy=()=>acceptTrips(localStorage,data.rows);
        const result=navigator.locks?await navigator.locks.request('china-atlas:move',copy):await copy();
        finish(result.added,result.kept);
        parent.postMessage({type:'atlas:done',...result},old);
      }catch{fail();action.disabled=false;parent.postMessage({type:'atlas:failed'},old)}
    });
  }
}
setup();
