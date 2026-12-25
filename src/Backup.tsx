import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import {AppState,Platform,Pressable,View} from 'react-native';
import {forgetSync,myKey,syncAction} from './account';
import {syncURL} from './endpoints';
import {useLanguage} from './language';
import {membershipBusy,watchMembership} from './membershipActivity';
import {Button,common,Icon,palette,radius,Sheet,T} from './ui';
import {saveAccountData} from './sendFile';
import * as db from './storage';
import {watchStorage} from './storageEvents';
import {copies,readState,recoverSwitch,saveState,selectAccount,stateKey,useCopy,watched,type Action} from './backupDevice';
import {itemKey} from './backupSchema';
import type {Skipped} from './backupMerge';
import {command,decide,scheduler,syncOnce,type Request,type SyncStatus} from './backupSync';

type Prompt='consent'|'switch'|'stop'|'conflict';
type Controller={account:string;enabled:boolean;notes:boolean;status:SyncStatus;skipped?:Skipped[];message?:'document'|'limit'|'file';
  ask:(p?:Prompt)=>void;retry:()=>void;change:(a:Action)=>void;use:(key:string)=>void;download:()=>void};
let current:Controller|undefined;
const listeners=new Set<()=>void>();
function publish(next?:Controller){current=next;for(const fn of listeners)fn()}
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
const useBackup=()=>useSyncExternalStore(subscribe,()=>current,()=>undefined);

function controller(account:string,refresh:()=>void,ask:(p?:Prompt)=>void){
  const token=myKey();
  let open=true,applying=false;
  const active=()=>open&&!!token&&myKey()===token;
  const local:typeof db={...db,write:(key,v)=>{applying=true;try{db.write(key,v)}finally{applying=false}},
    removeKeys:keys=>{applying=true;try{db.removeKeys(keys)}finally{applying=false}}};
  async function request(data:Request){
    if(!active()||!syncURL.endsWith('/sync'))throw Error('account');
    const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),20000);
    try{
      const res=await fetch(syncURL.slice(0,-5)+'/backup',{referrerPolicy:'no-referrer',method:'POST',headers:{'Content-Type':'application/json'},
        credentials:'omit',redirect:'error',cache:'no-store',signal:ctl.signal,body:JSON.stringify({...data,token})});
      if(res.status===401&&active())await forgetSync(true);
      if(!res.ok)throw Error(String(res.status));
      return await res.json();
    }finally{clearTimeout(timer)}
  }
  function show(status:SyncStatus,message?:Controller['message']){
    if(!active())return;
    let enabled=false,notes=false,skipped:Skipped[]|undefined;
    try{
      const state=readState(db);
      enabled=state.owner===account&&!!state.choices[account];
      if(enabled)skipped=state.base.skipped;
      notes=state.owner===account&&(state.action==='include'||!state.scrub&&state.base.notes);
    }catch{status='failed'}
    publish({account,enabled,notes,status,skipped,message,ask,retry:()=>void queue.flush(),change,download,use});
  }
  const run=async()=>{
    if(!active())return true;
    try{
      const state=readState(db);
      if(state.owner!==account||!state.choices[account]&&!state.action){show('off');return true}
      const status=await syncOnce({db:local,account,active,request,refresh});
      if(!active())return true;
      const next=readState(db);
      if(next.owner!==account)return true;
      if(next.notice){delete next.notice;saveState(db,next);ask('conflict')}
      show(status);
      return status!=='waiting';
    }catch(error){
      const code=error instanceof Error?error.message:'';
      const transient=error instanceof TypeError||['AbortError','TimeoutError'].includes((error as Error)?.name)||
        ['409','429','500','502','503','504'].includes(code);
      show(transient?'waiting':'failed',code==='413'?'limit':code==='document'?'document':undefined);
      return !transient;
    }
  };
  const queue=scheduler(()=>{
    const locks=Platform.OS==='web'?navigator.locks:undefined;
    return locks?locks.request('china-atlas-backup',run):run();
  });
  function change(action:Action){
    try{
      if(!active())return;
      if(readState(db).owner!==account){ask('switch');return}
      command(db,account,action);ask();show('waiting');void queue.flush();
    }catch{show('failed')}
  }
  function use(key:string){
    try{
      if(!active()||readState(db).owner!==account)return;
      useCopy(db,key,db.read('language')==='zh');refresh();show('waiting');void queue.flush();
    }catch{show('failed')}
  }
  async function download(){
    try{
      const data=await request({action:'download'});
      if(active()&&data?.backup?.account===account)await saveAccountData(JSON.stringify(data,null,2));
      else throw Error('account');
    }catch{show(current?.status??'off','file')}
  }
  function edit(key:string){
    if(applying||!watched.includes(key)||!current?.enabled)return;
    // Device writes stay cheap. Read the potentially large revision history
    // only when the debounced job runs, never for each edit in a burst.
    if(current.status!=='waiting')publish({...current,status:'waiting',message:undefined});
    queue.edit();
  }
  const unwatch=watchStorage(edit);
  const resume=()=>{if(active())void queue.flush()};
  const life=AppState.addEventListener('change',phase=>{if(phase==='active')resume()});
  function storage(e:StorageEvent){
    const k=e.key?.replace(/^china-atlas:/,'');
    if(!k||!active())return;
    if(k===stateKey){
      try{
        const s=readState(db);
        if(s.owner!==account){ask();show('off')}
        else if(s.choices[account]!==undefined){ask();show(s.action||s.choices[account]&&s.base.pending?'waiting':s.choices[account]?'saved':'off')}
      }catch{show('failed')}
    }else if(watched.includes(k)){refresh();edit(k)}
  }
  if(Platform.OS==='web'){
    window.addEventListener('online',resume);
    window.addEventListener('focus',resume);
    window.addEventListener('storage',storage);
  }
  function start(){
    try{
      if(recoverSwitch(local))refresh();
      const s=readState(db);
      show('off');
      if(s.owner&&s.owner!==account){ask('switch');return}
      if(!s.owner)selectAccount(local,account,false,false);
      if(s.choices[account]===undefined){ask('consent');return}
      if(s.choices[account]||s.action){show('waiting');resume()}
    }catch{show('failed')}
  }
  function choose(copy:boolean){
    try{
      if(!active())return;
      const zh=db.read('language')==='zh';
      if(selectAccount(local,account,copy,zh))refresh();
      ask();start();
    }catch{show('failed')}
  }
  function consent(allow:boolean){
    try{
      if(!active())return;
      const state=readState(db);
      if(state.owner&&state.owner!==account){ask('switch');return}
      decide(db,account,allow);ask();start();
    }catch{ask();show('failed')}
  }
  start();
  return {choose,consent,close(){
    open=false;queue.close();unwatch();life.remove();publish();
    if(Platform.OS==='web'){
      window.removeEventListener('online',resume);
      window.removeEventListener('focus',resume);
      window.removeEventListener('storage',storage);
    }
  }};
}

export function BackupHost({account,refresh}:{account?:string;refresh:()=>void}){
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const [prompt,ask]=useState<Prompt>();
  const deferConsent=useSyncExternalStore(watchMembership,membershipBusy,membershipBusy);
  const ref=useRef<ReturnType<typeof controller>|undefined>(undefined),latest=useRef(refresh);
  latest.current=refresh;
  useEffect(()=>{
    ask(undefined);
    if(!account){
      // A saved login may have opened offline. Let the account code check the
      // credential before starting any backup work.
      const retry=scheduler(async()=>{try{await syncAction('read');return true}catch{return !myKey()}});
      const online=()=>void retry.flush();
      const life=AppState.addEventListener('change',phase=>{if(phase==='active')online()});
      if(Platform.OS==='web')window.addEventListener('online',online);
      retry.edit();
      return ()=>{retry.close();life.remove();if(Platform.OS==='web')window.removeEventListener('online',online)};
    }
    const host=controller(account,()=>latest.current(),ask);
    ref.current=host;
    return ()=>{host.close();ref.current=undefined};
  },[account]);
  if(!prompt||prompt==='consent'&&deferConsent)return null;
  const dismiss=()=>ask(undefined);
  const decline=()=>ref.current?.consent(false);
  const separate=()=>ref.current?.choose(false);
  if(prompt==='switch')return <Sheet compact title={t('Different account','已切换账号')} onClose={separate}>
    <T raw>{t('Keep this device’s trips out of the new account? You can return to them by signing back in.','将本机行程与新账号分开吗？重新登录原账号后仍能查看。')}</T>
    <Button onPress={separate}>{t('Keep separate','保持分开')}</Button>
    <Button mode="plain" onPress={()=>ref.current?.choose(true)}>{t('Copy trips and settings','复制行程和设置')}</Button>
  </Sheet>;
  if(prompt==='stop')return <Sheet compact title={t('Stop backup?','停止备份？')} onClose={dismiss}>
    <T raw>{t('Stop on all devices. Delete the cloud copies too? Trips on this device stay here.','所有设备都将停止备份。也要删除云端副本吗？本机行程会保留。')}</T>
    <Button onPress={()=>current?.change('stop')}>{t('Stop and keep copies','停止并保留副本')}</Button>
    <Button mode="outline" onPress={()=>current?.change('erase')}>{t('Stop and delete copies','停止并删除副本')}</Button>
    <Button mode="plain" onPress={dismiss}>{t('Cancel','取消')}</Button>
  </Sheet>;
  if(prompt==='conflict')return <Sheet compact title={t('Both versions saved','两个版本均已保留')} onClose={dismiss}>
    <T raw>{t('Two devices changed the same item. Look for “from another device” in Trips or in backup settings.','两台设备修改了同一项。可在“行程”或备份设置中查看标有“来自另一台设备”的副本。')}</T>
    <Button onPress={dismiss}>{t('Done','完成')}</Button>
  </Sheet>;
  return <Sheet compact title={t('Back up your trips?','备份你的行程？')} onClose={decline}>
    <T raw>{t('China Atlas saves trip names, plans, food and mobility needs, children and seniors in your group, children’s ages, favorites, checklists, spending and settings to your account.','将行程名称、计划、饮食和行动需求、儿童年龄、老年人人数、收藏、清单、支出及设置备份到你的 China Atlas 账号。')}</T>
    <T raw kind="small">{t('Your account’s bookings and notes setting applies here. It’s off by default. Never enter document numbers. Stop backup or delete copies in Settings.','预订和备注沿用账号设置，默认关闭。请勿填写证件号码。可在设置中停止备份或删除副本。')}</T>
    <Button onPress={()=>ref.current?.consent(true)}>{t('Back up','备份')}</Button>
    <Button mode="plain" onPress={decline}>{t('Not now','暂不')}</Button>
  </Sheet>;
}

export function BackupSettings(){
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const s=useBackup();
  const [expanded,expand]=useState(false);
  const label=t('Also back up bookings and notes','同时备份预订和备注');
  let alternate:ReturnType<typeof copies>=[];
  try{if(expanded&&s?.enabled)alternate=copies(db)}catch{/* Storage error is also shown in the status line. */}
  if(!s)return null;
  const status={off:t('Off','已关闭'),saved:t('Backed up','已备份'),waiting:t('Waiting','等待中'),failed:t('Failed','备份失败')};
  const skipped=s.status==='saved'?s.skipped??[]:[],count=skipped.length;
  const title=t('Trip backup · ','行程备份 · ')+status[s.status]+(count?
    t(', '+count+(count===1?' item':' items')+' left out','，'+count+' 项未备份'):'');
  const reasons={
    passport:t('Looks like a passport number','疑似护照号码'),
    id:t('Looks like an ID number','疑似证件号码'),
    payment:t('Looks like a payment card number','疑似银行卡号'),
    private:t('Looks like private account information','疑似账号私密信息'),
    capacity:t('Over 240 expenses across devices','各设备合计超过 240 笔支出'),
  };
  return <View style={{gap:8}}>
    <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityLiveRegion="polite"
      accessibilityState={{expanded}} aria-expanded={expanded} onPress={()=>expand(!expanded)}
      style={[common.row,{minHeight:44}]}>
      <T raw kind="label" style={{flex:1,color:palette.ink}}>{title}</T>
      <Icon name={expanded?'down':'chevron'} size={16}/>
    </Pressable>
    {expanded&&<>
      {skipped.map(({name,reason},i)=><T key={i} raw kind="small">{name+' · '+reasons[reason]}</T>)}
      {!!s.message&&<View accessibilityLiveRegion="polite">
        {s.message==='limit'&&<T raw kind="small">{t('Backup limit reached. Up to 200 items, 2 MB total and 100 KB per item.','已达到备份上限。最多 200 项，共 2 MB，每项 100 KB。')}</T>}
        {s.message==='document'&&<T raw kind="small">{t('Remove document or payment numbers before backing up.','请先移除证件号或支付号码，再备份。')}</T>}
        {s.message==='file'&&<T raw kind="small">{t('Couldn’t download your data. Try again.','未能下载数据，请重试。')}</T>}
      </View>}
      {(s.status==='waiting'||s.status==='failed')&&<Button mode="soft" onPress={s.retry}>{t('Retry backup','重试备份')}</Button>}
      {s.enabled?<><Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{checked:s.notes}}
        aria-checked={s.notes} style={[common.row,{minHeight:44}]} onPress={()=>s.change(s.notes?'exclude':'include')}>
        <T raw kind="label" style={{flex:1}}>{label}</T>
        <View style={{borderRadius:radius.round,width:44,padding:3,backgroundColor:s.notes?palette.accentFill:palette.control,alignItems:s.notes?'flex-end':'flex-start'}}>
          <View style={{width:20,height:20,borderRadius:radius.round,backgroundColor:palette.onAccent}}/>
        </View>
      </Pressable>
      <T raw kind="small">{t('Includes hotel addresses, booking times and places, notes and expense descriptions. Turning this off removes these details from the cloud when connected.','包括酒店地址、预订时间和地点、备注和支出说明。关闭后会在联网时从云端删除这些内容。')}</T>
      {alternate.map(v=><Button mode="soft" key={itemKey(v)} onPress={()=>s.use(itemKey(v))}>{t('Use copy · ','使用副本 · ')+v.payload.name}</Button>)}
      <Button mode="plain" onPress={()=>s.ask('stop')}>{t('Stop backup','停止备份')}</Button></>:
      <Button mode="soft" onPress={()=>s.ask('consent')}>{t('Back up trips','备份行程')}</Button>}
      <Button mode="plain" onPress={s.download}>{t('Download my data','下载我的数据')}</Button>
    </>}
  </View>;
}
