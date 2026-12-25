import {useEffect,useRef,useState} from 'react';
import {Platform,View} from 'react-native';
import {useLanguage,useTranslate} from './language';
import {Button,GroupedList,Icon,ListRow,Panel,SegmentedControl,Sheet,T,common,palette} from './ui';
import {cities,cityIds,type CityId} from './catalog';
import {byteLabel as label,bytesOf,photoPack,shellStatus,type Pack,type Asset,type ShellStatus} from './offlinePack';
import {hubTitle,type TripSource} from './tripHub';
import {hasGallery,loadGallery} from './GuideHeader';

type State={items:Asset[];saved:Set<string>};
const base=process.env.EXPO_PUBLIC_PAGES_BASE;
const web=Platform.OS==='web';
const cacheKey='china-atlas-pages-'+base?.slice(1)+'-photos';

async function inspect(signal:AbortSignal,selection?:Pack):Promise<State>{
  if(!base||!navigator.serviceWorker||!('caches' in window))throw Error();
  const res=await fetch(base+'/offline-photos.json',{referrerPolicy:'no-referrer',signal});
  if(!res.ok)throw Error();
  const photos=photoPack((await res.json()).photos,base);
  if(!selection||'days' in selection&&selection.days.some(day=>hasGallery(day.city))){
    photos.push(...(await loadGallery()).galleryAssets());
  }
  const items=photoPack(photos,base,selection);
  const cache=await caches.open(cacheKey);
  const saved=new Set((await cache.keys()).map(request=>new URL(request.url).pathname));
  return {items,saved};
}

function OfflineStatus({reload}:{reload:()=>void}){
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const [status,set]=useState<ShellStatus|null>(),[action,request]=useState(0);
  useEffect(()=>{
    if(!web||!base)return;
    const ctl=new AbortController();
    const timeout=setTimeout(()=>{ctl.abort();set(null)},action?18000:6500);
    shellStatus(!!action,base,ctl.signal).then(data=>{
      if(ctl.signal.aborted)return;
      set(data);
      if(action&&!data.missing)reload();
    }).catch(()=>{if(!ctl.signal.aborted)set(null)}).finally(()=>clearTimeout(timeout));
    return ()=>{clearTimeout(timeout);ctl.abort()};
  },[action]);
  const ready=!web||status?.missing===0;
  const checking=web&&!!base&&status===undefined;
  const tone=ready?palette.success:checking||!base?palette.accent:palette.warning;
  return <View style={{backgroundColor:ready?palette.successPale:checking||!base?palette.tint:palette.warningPale,padding:16,borderRadius:22,gap:8}}>
    <View style={{flexDirection:'row',alignItems:'center',gap:12}}>
      <View style={{borderRadius:16,backgroundColor:palette.paper,padding:8}}><Icon name={ready?'done':checking||!base?'offline':'alert'} color={tone} size={26}/></View>
      <View style={{flex:1}}>
        <T raw kind="card">{ready?t('Guides available offline','离线攻略已就绪'):!base?t('Using the guide offline','离线使用'):checking?action?t('Repairing…','正在修复…'):t('Checking…','正在检查…'):status?t('Download incomplete','离线文件不完整'):t('Offline access unverified','暂时无法确认离线状态')}</T>
        {!!status&&<T raw kind="small" style={{color:tone}}>{status.total-status.missing} / {status.total}{t(' essential files on this device',' 个核心文件已保存到本机')}</T>}
      </View>
    </View>
    {ready||!base?<T raw>{t('Maps, saved plans, Chinese address cards and phrasebooks work here. Live tools and external maps need a connection.','地图、已保存行程、中文地址卡与常用语可随时查看。实时服务和外部地图需要联网。')}</T>:!checking&&<>
      <T raw>{status?t('Connect to restore missing files. Your trips and photos stay in place.','联网即可补齐缺失文件，已有行程和照片保留。'):t('Reconnect and reload once. Private browsing may block offline storage.','请联网并重新载入。无痕模式可能限制离线存储。')}</T>
      <Button mode="outline" icon="reload" onPress={()=>{set(undefined);request(n=>n+1)}}>{status?t('Repair offline guide','修复离线攻略'):t('Check again','重新检查')}</Button>
    </>}
  </View>;
}

export function OfflineGuide({onClose,region,focused}:{onClose:()=>void;region?:{id:string;name:string};focused?:TripSource}){
  const tr=useTranslate();
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const [state,show]=useState<State>(),[busy,wait]=useState(false),[notice,say]=useState(''),[again,load]=useState(0);
  const [removing,confirm]=useState(false),[all,setAll]=useState(false);
  const [city,setCity]=useState<CityId>(),[picking,pick]=useState(false);
  const chosen=all?undefined:focused;
  const cityName=(id:CityId)=>zh?cities[id].chinese:cities[id].name;
  function selectCity(id?:CityId){
    pick(false);
    if(city===id)return;
    show(undefined);confirm(false);say('');setCity(id);
  }
  const scope:Pack|undefined=region?{region:region.id}:city?{days:[{city,stops:[]}]}:chosen?.kind==='city'?{days:chosen.item.trip.days}:
    chosen?.kind==='region'?{region:chosen.item.plan.id}:undefined;
  const title=region?.name??(city?cityName(city):chosen?hubTitle(chosen,zh,tr):undefined);
  const job=useRef<AbortController|null>(null);
  useEffect(()=>{
    if(!web||!base)return;
    const ctl=new AbortController();
    const timer=setTimeout(()=>ctl.abort(),12000);
    let mounted=true;
    inspect(ctl.signal,scope).then(s=>{if(mounted)show(s)}).catch(()=>{if(mounted)say(t('Connect once and reload the app. Check that private browsing or storage settings are not blocking downloads.','请联网刷新应用，确认未使用阻止下载的无痕模式或存储设置。'))}).finally(()=>clearTimeout(timer));
    return ()=>{mounted=false;clearTimeout(timer);ctl.abort();job.current?.abort();job.current=null};
  },[again,region?.id,all,focused,city]);
  const missing=state?.items.filter(p=>!state.saved.has(p.path))??[];
  const total=state?.items.length??0;
  const n=total-missing.length;
  async function save(){
    if(!state||busy||!missing.length)return;
    wait(true);say('');confirm(false);
    const ctl=new AbortController();
    job.current=ctl;
    // Cache the card captions alongside an explicit download, even on a direct visit.
    if(!scope||'days' in scope)void fetch(base+'/guide-cards.json',{
      credentials:'omit',referrerPolicy:'no-referrer',signal:ctl.signal,
    }).catch(()=>undefined);
    const todo=[...missing];
    const saved=new Set(state.saved);
    let errors=0;
    try{
      const cache=await caches.open(cacheKey);
      const download=async()=>{
        while(todo.length&&!ctl.signal.aborted){
          const item=todo.shift()!;
          const current=new AbortController(),cancel=()=>current.abort();
          ctl.signal.addEventListener('abort',cancel);
          const timeout=setTimeout(cancel,18000);
          try{
            const res=await fetch(item.path+'?offline=1',{referrerPolicy:'no-referrer',signal:current.signal,credentials:'omit',redirect:'error'});
            if(!res.ok||!/^image\/(jpeg|png|webp)/.test(res.headers.get('content-type')||''))throw Error();
            const blob=await res.blob();
            if(blob.size!==item.bytes)throw Error();
            await cache.put(item.path,new Response(blob,{headers:{'Content-Type':blob.type}}));
            saved.add(item.path);
            if(job.current===ctl)show({items:state.items,saved:new Set(saved)});
          }catch(error){
            if(!ctl.signal.aborted && (++errors>=5 || (error instanceof Error && error.name==='QuotaExceededError')))ctl.abort();
          }finally{clearTimeout(timeout);ctl.signal.removeEventListener('abort',cancel)}
        }
      };
      await Promise.all(Array.from({length:4},download));
      if(job.current===ctl && errors)say(t('Some photos could not be saved. Check storage and connection, then resume.','部分照片未保存。请检查网络和存储空间后继续。'));
    }catch{if(job.current===ctl)say(t('Cannot access browser storage.','无法访问浏览器存储。'))}
    finally{if(job.current===ctl){job.current=null;wait(false)}}
  }
  async function remove(){
    if(!removing){confirm(true);return}
    wait(true);
    try{
      if(scope){
        if(!state)return;
        const cache=await caches.open(cacheKey);
        await Promise.all(state.items.map(async item=>{
          await cache.delete(item.path);
          if(item.path.includes('/guides/'))await cache.delete(base+'/assets/guide-cards/'+item.path.split('/').at(-1));
        }));
      }else await caches.delete(cacheKey);
      show(undefined);load(i=>i+1);say(t('Saved photos removed.','已移除离线照片。'));
    }catch{say(t('Could not remove photos. Check your browser storage settings.','移除失败，请检查浏览器的存储设置。'))}
    finally{confirm(false);wait(false)}
  }
  return <Sheet title="Offline access" onClose={onClose}>
    <OfflineStatus reload={()=>{if(!busy)load(n=>n+1)}}/>
    {web&&!!base&&<Panel>
      {!!focused&&!region&&<SegmentedControl options={['This trip','All photos'] as const} value={all?'All photos':'This trip'} onChange={option=>{
        if(busy||all===(option==='All photos'))return;
        show(undefined);confirm(false);say('');setCity(undefined);setAll(option==='All photos');
      }}/>}
      <T raw kind="card">{title||t('Offline photos','离线照片')}</T>
      {!chosen&&!region&&<View style={common.wrap}>
        <Button mode="plain" icon="pin" disabled={busy} onPress={()=>pick(true)}>{t('Choose a city','选择城市')}</Button>
        {city&&<Button mode="plain" disabled={busy} onPress={()=>selectCity()}>{t('Show all photos','显示全部照片')}</Button>}
      </View>}
      {picking&&<Sheet title={t('Choose a city','选择城市')} onClose={()=>pick(false)}>
        <GroupedList>{cityIds.map(id=><ListRow rawTitle key={id} title={cityName(id)} onPress={()=>selectCity(id)}/>)}</GroupedList>
      </Sheet>}
      {scope&&!city&&<T raw kind="small">{'region' in scope?t('This region and its alternatives. Save the plan in Trips separately.','包含本地区及备选景点照片。个人行程请另存到“行程”页。'):t('Only cities and sights on your route. Shared photos count once.','只下载行程内的城市与景点照片，共用的照片只计一次。')}</T>}
      {state?<><View style={[common.wrap,{justifyContent:'space-between'}]}>
        <T raw>{n} / {total} · {t('photos','张照片')}</T>
        <T raw kind="small">{label(bytesOf(state.items)-bytesOf(missing))} / {label(bytesOf(state.items))}</T>
      </View>
        <View accessibilityRole="progressbar" accessibilityLabel={t('Saved photos','已存照片')} accessibilityValue={{min:0,now:n,max:total}} style={{backgroundColor:palette.pale,height:8,borderRadius:10}}>
          <View style={{width:(n/total*100)+'%' as `${number}%`,height:8,borderRadius:10,backgroundColor:palette.accentFill}}/>
        </View>
        <T raw kind="small">{!missing.length?t('Photo pack complete.','照片已全部保存。'):scope?t('Keep this panel open while saving photos.','下载时请保持本窗口开启。'):t('Viewed photos are saved automatically. Use Wi-Fi for the full pack and leave this panel open. You can pause and resume.','浏览过的照片会自动缓存。建议使用 Wi-Fi 下载全部照片，并保持此窗口开启。可暂停和继续。')}</T>
        {busy&&job.current?<Button mode="soft" onPress={()=>job.current?.abort()}>Pause</Button>:!!missing.length&&<Button icon="download" disabled={busy} onPress={()=>void save()}>{t('Save remaining · ','下载剩余 · ')+label(bytesOf(missing))}</Button>}
        {!!n&&!busy&&<>
          {scope&&removing&&<T raw kind="small" style={{color:palette.warning}}>{t('Photos used by another trip will also be removed from this device. Your plans will stay.','其他行程共用的离线照片也会移除。行程内容保留。')}</T>}
          <Button mode="plain" icon="trash" onPress={()=>void remove()}>{city?(removing?t('Confirm removal for this city','确认移除此城市照片'):t('Remove city photos','移除此城市照片')):region?(removing?t('Confirm removal for this region','确认移除此地区照片'):t('Remove region photos','移除此地区照片')):scope?(removing?t('Confirm removal for this trip','确认移除此行程照片'):t('Remove trip photos','移除行程照片')):removing?t('Confirm removal of photos only','确认仅移除离线照片'):t('Remove saved photos','移除离线照片')}</Button>
        </>}
      </>:!notice&&<T>Checking…</T>}
      {!!notice&&<T raw kind="small">{notice}</T>}
      {!state&&!!notice&&<Button mode="soft" onPress={()=>{say('');load(i=>i+1)}}>Try again</Button>}
    </Panel>}
    {web&&<T raw kind="small">{t('In Safari, choose Share › Add to Home Screen. In Chrome, choose Install app. Check downloads in the browser you’ll travel with and export a backup. Browsers can clear offline files.','Safari 选择“分享 › 添加到主屏幕”，Chrome 选择“安装应用”。请在旅行时使用的浏览器中检查下载并导出备份。浏览器可能清理离线文件。')}</T>}
  </Sheet>
}
