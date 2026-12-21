import {useEffect,useRef,useState} from 'react';
import {Platform,View} from 'react-native';
import {useLanguage} from './language';
import {Button,Icon,Panel,Sheet,T,common,palette} from './ui';

type Asset = {path:string;bytes:number;stop?:string};
type State = {items:Asset[];saved:Set<string>};
const base=process.env.EXPO_PUBLIC_PAGES_BASE;
const web=Platform.OS==='web';
const label=(bytes:number)=>bytes<1_000_000?Math.ceil(bytes/1000)+' KB':(bytes/1_000_000).toFixed(1)+' MB';
const cacheKey='china-atlas-pages-'+base?.slice(1)+'-photos';
const bytesOf=(list:Asset[])=>list.reduce((sum,p)=>sum+p.bytes,0);

async function inspect(signal:AbortSignal,id?:string):Promise<State>{
  if(!base||!navigator.serviceWorker || !('caches' in window))throw Error();
  const res=await fetch(base+'/offline-photos.json',{signal});
  const data=await res.json();
  const active=await navigator.serviceWorker.getRegistration(base+'/');
  if(!res.ok||!active?.active||!Array.isArray(data.photos)||!data.photos.length||
    !data.photos.every((p:Asset)=>p?.path?.startsWith(base+'/assets/')&&/^\/[a-z\d/_.-]+\.(jpg|jpeg|png|webp)$/i.test(p.path)
      &&!p.path.includes('..')&&Number.isSafeInteger(p.bytes)&&p.bytes>0))throw Error();
  const cache=await caches.open(cacheKey);
  const saved=new Set((await cache.keys()).map(request=>new URL(request.url).pathname));
  const items:Asset[]=id?data.photos.filter((p:Asset)=>typeof p.stop==='string'&&p.stop.slice(0,-1)===id):data.photos;
  if(id&&(items.length!==4||new Set(items.map(p=>p.path)).size!==4))throw Error('Photo pack unavailable');
  return {items,saved};
}

export function OfflineGuide({onClose,region}:{onClose:()=>void;region?:{id:string;name:string}}){
  const zh=useLanguage()==='zh',t=(en:string,cn:string)=>zh?cn:en;
  const [state,show]=useState<State>(),[busy,wait]=useState(false),[notice,say]=useState(''),[again,load]=useState(0);
  const [removing,confirm]=useState(false);
  const job=useRef<AbortController|null>(null);
  useEffect(()=>{
    if(!web||!base)return;
    const ctl=new AbortController();
    const timer=setTimeout(()=>ctl.abort(),12000);
    let mounted=true;
    inspect(ctl.signal,region?.id).then(s=>{if(mounted)show(s)}).catch(()=>{if(mounted)say(t('Connect once and reload the app. Check that private browsing or storage settings are not blocking downloads.','请联网刷新应用，确认未使用阻止下载的无痕模式或存储设置。'))}).finally(()=>clearTimeout(timer));
    return ()=>{mounted=false;clearTimeout(timer);ctl.abort();job.current?.abort();job.current=null};
  },[again,region?.id]);
  const missing=state?.items.filter(p=>!state.saved.has(p.path))??[];
  const total=state?.items.length??0;
  const n=total-missing.length;
  async function save(){
    if(!state||busy||!missing.length)return;
    wait(true);say('');confirm(false);
    const ctl=new AbortController();
    job.current=ctl;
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
            const res=await fetch(item.path+'?offline=1',{signal:current.signal,credentials:'omit',redirect:'error'});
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
      if(region){
        if(!state)return;
        const cache=await caches.open(cacheKey);
        await Promise.all(state.items.map(item=>cache.delete(item.path)));
      }else await caches.delete(cacheKey);
      show(undefined);load(i=>i+1);say(t('Saved photos removed.','已移除离线照片。'));
    }catch{say(t('Could not remove photos. Check your browser storage settings.','移除失败，请检查浏览器的存储设置。'))}
    finally{confirm(false);wait(false)}
  }
  return <Sheet title="Offline access" onClose={onClose}>
    <Panel>
      <View style={common.row}><Icon name="offline"/><T raw kind="card">{!web||state?t('Guides available offline','离线攻略已就绪'):t('Using the guide offline','离线使用')}</T></View>
      <T raw>{t('Keep your plans, destination cards, city guides and built-in phrases with you. Live services, external maps and videos need a connection.','行程、中文目的地卡、城市攻略和内置短语可离线使用。实时服务、外部地图和视频需要网络。')}</T>
      {web&&<T raw kind="small">{t('For a home screen icon, use Share → Add to Home Screen in Safari, or Install app in Chrome. Export a trip backup before you go. Browsers may evict offline files.','Safari 中可点分享 → 添加到主屏幕，Chrome 可选择安装应用。浏览器可能清理缓存，出行前请导出行程备份。')}</T>}
    </Panel>
    {web&&!!base&&<Panel>
      <T raw kind="card">{region?region.name+' · '+t('Offline photos','离线照片'):t('Offline photos','离线照片')}</T>
      {region&&<T raw kind="small">{t('Just this region, including alternative stops. Save your itinerary in Trips separately.','仅缓存该地区的景点和备选实景。个人行程请另存到行程页。')}</T>}
      {state?<><T raw>{n} / {total} · {label(bytesOf(state.items)-bytesOf(missing))} / {label(bytesOf(state.items))}</T>
        <View accessibilityRole="progressbar" accessibilityLabel={t('Saved photos','已存照片')} accessibilityValue={{min:0,now:n,max:total}} style={{backgroundColor:palette.pale,height:8,borderRadius:8}}>
          <View style={{width:(n/total*100)+'%' as `${number}%`,height:8,borderRadius:8,backgroundColor:palette.green}}/>
        </View>
        <T raw kind="small">{!missing.length?t('Photo pack complete.','照片已全部保存。'):region?t('Keep this panel open while saving photos.','下载时请保持本窗口开启。'):t('Viewed photos are saved automatically. Use Wi-Fi for the full pack and leave this panel open. You can pause and resume.','浏览过的照片会自动缓存。建议使用 Wi-Fi 下载全部照片，并保持此窗口开启。可暂停和继续。')}</T>
        {busy&&job.current?<Button mode="soft" onPress={()=>job.current?.abort()}>Pause</Button>:!!missing.length&&<Button icon="download" disabled={busy} onPress={()=>void save()}>{t('Save remaining · ','下载剩余 · ')+label(bytesOf(missing))}</Button>}
        {!!n&&!busy&&<Button mode="plain" icon="trash" onPress={()=>void remove()}>{region?(removing?t('Confirm removal for this region','确认移除此地区照片'):t('Remove region photos','移除此地区照片')):removing?t('Confirm removal of photos only','确认仅移除离线照片'):t('Remove saved photos','移除离线照片')}</Button>}
      </>:!notice&&<T>Checking…</T>}
      {!!notice&&<T raw kind="small">{notice}</T>}
      {!state&&!!notice&&<Button mode="soft" onPress={()=>{say('');load(i=>i+1)}}>Try again</Button>}
    </Panel>}
  </Sheet>
}
