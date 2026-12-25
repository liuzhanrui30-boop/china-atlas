import {useChineseSearch} from './useChineseSearch';
import {openLink} from './externalLink';
import {MediaSafety} from './MediaSafety';
import {useMediaBlocks} from './mediaBlocks';
import {mark} from './motion';
import {depth,IconButton} from './ui';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Platform, Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Button, Chip, common, palette, radius, Sheet, T } from './ui';
import { imageSource, type PhotoSource } from './imageSource';
import { toChinese, useLanguage, useTranslate } from './language';
import { webPreview } from './preview';
import { cities } from './catalog';
import { cityPhotos, photoCredits } from './cityPhotos';

type Entry = { id: string; title: string; city: string; author: string; kind: 'photo' | 'video'; media: PhotoSource; cover?: PhotoSource; year?: string; original?: string; license?: string; terms?: string };
const commons = 'https://commons.wikimedia.org/wiki/File:';
const bundled: Entry[] = [
  { id:'palace-photo', title:'Beijing from Jingshan', city:'Beijing', author:'Jakub Hałun', year:'2009', kind:'photo', media:cityPhotos.beijing, original:commons+'20090528_Beijing_Forbidden_City_8074.jpg', license:'CC BY-SA 3.0', terms:'https://creativecommons.org/licenses/by-sa/3.0/' },
  { id:'west-lake-photo', title:'Sunset over West Lake', city:'Hangzhou', author:'Rasbin1986', year:'2014', kind:'photo', media:cityPhotos.hangzhou, original:commons+'West_lake-1,_Hangzhou.jpg', license:'CC BY-SA 4.0', terms:'https://creativecommons.org/licenses/by-sa/4.0/' },
  { id:'1937-film', title:'Temple of Heaven, 1937', city:'Beijing', author:'Virginia McFadden & Ben Stokely', year:'1937', kind:'video', media:require('../assets/temple-film.mp4'), cover:require('../assets/temple-still.jpg'), original:commons+'1937_The_Temple_of_Heaven_-_part_2_VP8.webm', license:'CC BY-SA 3.0 · John Kees', terms:'https://creativecommons.org/licenses/by-sa/3.0/' },
  { id:'xian-photo', title:'Yongning Gate', city:'Xi’an', author:'YikyuenG', year:'2025', kind:'photo', media:cityPhotos.xian, original:commons+'Yongningmen,_Xi%27an_City_Wall,_Xi%27an.jpg', license:'CC BY-SA 4.0', terms:'https://creativecommons.org/licenses/by-sa/4.0/' },
  { id:'bund-photo', title:'Shanghai from the Bund', city:'Shanghai', author:'Pxfuel / Wikimedia Commons', year:'2015', kind:'photo', media:cityPhotos.shanghai, original:commons+'Shanghai_skyline_from_the_bund.jpg', license:'CC0', terms:'https://creativecommons.org/publicdomain/zero/1.0/' },
];
const captions:Record<string,string>={
 suzhou:'The Humble Administrator’s Garden',chengdu:'Anshun Bridge at night',
 chongqing:'Hongya Cave from Qiansimen Bridge',guilin:'Li River',zhangjiajie:'Tianzi Mountain in Wulingyuan',
 lijiang:'Jade Dragon Snow Mountain from Lijiang',guangzhou:'Canton Tower at night',
 shenzhen:'Shenzhen skyline from Hong Kong',hongkong:'Victoria Harbour',nanjing:'Qinhuai River at night',
 xiamen:'Gulangyu in 2018',harbin:'Saint Sophia Cathedral',dunhuang:'Crescent Lake from the dunes',urumqi:'Heavenly Lake of Tianshan',
};
const photographedCities = new Set(bundled.map(entry => entry.city));
for (const credit of photoCredits) {
  const city = cities[credit.city].name;
  if (!photographedCities.has(city)) bundled.push({
    ...credit, city, title: captions[credit.city]??credit.title.replace(/\.jpe?g$/i, ''), id: credit.city + '-photo', kind: 'photo', media: cityPhotos[credit.city],
  });
}

import { mediaURL } from './endpoints';
const endpoint = webPreview && Platform.OS === 'web' ? location.origin : mediaURL;
function remoteUrl(source:PhotoSource){
  if(Platform.OS!=='web'||typeof window==='undefined')return;
  const url=typeof source==='string'?source:typeof source==='object'?source.uri:undefined;
  if(url&&/^https?:/.test(url)&&new URL(url).origin!==window.location.origin)return url;
}

// RN Web Image also preloads and paints a CSS background, both of which
// would inherit the sign-in page's referrer. Use one img for remote photos.
export function GalleryPhoto({source,fit='cover',height='100%',rounded,onLoad,onError}:{
  source:PhotoSource;fit?:'contain'|'cover';height?:number|'100%';rounded?:boolean;onLoad?:()=>void;onError?:()=>void;
}){
  const style={width:'100%' as const,height,borderRadius:rounded?radius.small:0};
  const uri=remoteUrl(source);
  if(uri)return <img alt="" referrerPolicy="no-referrer" src={uri}
    style={{...style,objectFit:fit}} onLoad={onLoad} onError={onError}/>;
  return <Image accessible={false} source={imageSource(source)} resizeMode={fit} style={style} onLoad={onLoad} onError={onError}/>;
}

function JournalImage({source,large=false,onOpen,revision=0}:{source:PhotoSource;large?:boolean;onOpen?:()=>void;revision?:number}){
  const [state,setState]=useState<'loading'|'ready'|'error'>('loading');
  const [attempt,retry]=useState(0);
  // React Native Web can reuse decoded images across remounts. Only change the
  // request key for our public uploads, never the static Expo asset path.
  const request=typeof source==='string'&&(revision||attempt)
    ?source+'?retry='+revision+'-'+attempt:source;
  return <View testID="journal-image" style={{height:large?290:170,backgroundColor:large&&state==='ready'?palette.night:palette.pale,
    borderRadius:large?10:0,overflow:'hidden',justifyContent:'center',alignItems:'center'}}>
    {state==='error'?<>
      <T kind="small">Photo unavailable</T>
      <Button mode="soft" icon="reload" onPress={()=>{retry(n=>n+1);setState('loading')}}>Retry photo</Button>
    </>:<>
      <GalleryPhoto key={attempt} source={request} fit={large?'contain':'cover'}
        onLoad={()=>setState('ready')} onError={()=>setState('error')}/>
      {onOpen&&<Pressable accessible={false} onPress={onOpen} style={{position:'absolute',inset:0}}/>}
      {state==='loading'&&<ActivityIndicator pointerEvents="none" style={{position:'absolute'}}/>}
    </>}
  </View>;
}
export function Film({ media }: { media: PhotoSource }) {
  const url=remoteUrl(media);
  if(url)return <RemoteFilm url={url}/>;
  return <Player media={media}/>;
}
function RemoteFilm({url}:{url:string}){
  // Video has no referrerPolicy attribute. Give its streaming and range
  // requests their own script-free document instead of downloading the file.
  const title=useLanguage()==='zh'?'视频':'Video';
  const src=url.replaceAll('&','&amp;').replaceAll('"','&quot;');
  const html='<!doctype html><meta name="referrer" content="no-referrer">'+
    '<video controls playsinline preload="metadata" style="position:fixed;inset:0;width:100%;height:100%" src="'+src+'"></video>';
  return <iframe title={title} sandbox="" allowFullScreen referrerPolicy="no-referrer" srcDoc={html}
    style={{width:'100%',aspectRatio:1.6,border:0,backgroundColor:palette.night,borderRadius:radius.small}}/>;
}
function Player({media}:{media:PhotoSource}){
  const player = useVideoPlayer(media);
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width:'100%',aspectRatio:1.6,backgroundColor:palette.night,borderRadius:10 }} />;
}
function normalized(text: string) { return text.normalize('NFD').replace(/[\u0300-\u036f’'\s]/g,'').toLowerCase(); }
export function Journals({ initialCity = '', onBack }: { initialCity?: string; onBack: () => void }) {
  const [query,setQuery]=useState(initialCity), [kind,setKind]=useState('All media');
  const {hidden,count}=useMediaBlocks();
  const [remote,setRemote]=useState<Entry[]>([]), [active,setActive]=useState<Entry>();
  const [revision,setRevision]=useState(0),[failed,setFailed]=useState(false);
  const [author,setAuthor]=useState('');
  const t=useTranslate();
  const credit=(value:string)=>value==='CC0'?t('Free to use (CC0)'):value;
  const width=useWindowDimensions().width;
  useEffect(()=>{
    if(!endpoint) return;
    const abort=new AbortController();
    let alive=true;
    const timeout=setTimeout(()=>abort.abort(),8000);
    async function load() {
      try {
        const response=await fetch(endpoint+(webPreview?'/api/media':'/public/media'),{referrerPolicy:'no-referrer',signal:abort.signal});
        if(!response.ok) throw Error();
        const rows: unknown=await response.json();
        if(!Array.isArray(rows)) throw Error();
        const entries: Entry[]=rows.filter(row=>row && /^[a-f0-9-]{36}$/.test(row.id) && ['photo','video'].includes(row.kind) &&
          [row.city,row.title,row.author].every(v=>typeof v==='string'&&v.trim())).map(({id,city,title,author,kind})=>({id,city,title,author,kind,media:endpoint+(webPreview?'/media/':'/public/media/')+id}));
        if(alive) {setRemote(entries);setFailed(false);}
      } catch {if(alive)setFailed(true);}
      finally { clearTimeout(timeout); }
    }
    void load();
    return ()=>{alive=false;clearTimeout(timeout);abort.abort();};
  },[revision]);
  useChineseSearch(query);
  const needles=[normalized(query),normalized(toChinese(query))];
  const entries=[...remote.filter(row=>!hidden(row.author)),...bundled].filter(entry=>(!author || entry.author===author) && (kind==='All media'||(kind==='Photos'?entry.kind==='photo':entry.kind==='video')) &&
    [entry.author,entry.city,toChinese(entry.city),entry.title,toChinese(entry.title)].some(text=>needles.some(needle=>normalized(text).includes(needle))));
  return <View style={{gap:16}}>
    <View style={common.row}>
      <IconButton round name="back" label="Back" onPress={onBack}/>
      <View style={{flex:1}}><T kind="title" style={{fontSize:28,lineHeight:34}}>Travel journals</T><T kind="small">Photos and films from travellers</T></View>
    </View>
    <TextInput style={common.input} placeholderTextColor={palette.muted} accessibilityLabel={t('Filter by city or photographer')} placeholder={t('Filter by city or photographer')} value={query} onChangeText={setQuery} />
    <View style={common.wrap}>{['All media','Photos','Videos'].map(mode=><Chip key={mode} label={mode} selected={kind===mode} onPress={()=>setKind(mode)} />)}
      {!!author && <Button mode="soft" icon="close" onPress={()=>setAuthor('')}>{credit(author)}</Button>}
      <Button mode="plain" icon="reload" onPress={()=>setRevision(v=>v+1)}>Refresh gallery</Button>
    </View>
    {count>0&&<MediaSafety/>}
    {failed && <T kind="small">Upload service unavailable. Showing the bundled collection.</T>}
    {!entries.length && <T>No matching media.</T>}
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:12}}>
      {entries.map(entry=><View key={entry.id} {...mark('card')}
        style={[depth.card,{width:width<650?'100%':'48%',flexGrow:1,maxWidth:width<650?'100%':'49.4%',backgroundColor:palette.paper,borderRadius:22,overflow:'hidden'}]}>
        {(entry.kind==='photo'||entry.cover) ? <JournalImage onOpen={()=>setActive(entry)} key={revision} revision={revision} source={entry.cover??entry.media}/> :
          <Pressable accessibilityRole="button" accessibilityLabel={entry.title} onPress={()=>setActive(entry)} style={{height:170,alignItems:'center',justifyContent:'center',backgroundColor:palette.tint}}><T kind="heading">▶</T></Pressable>}
        <Pressable accessibilityRole="button" onPress={()=>setActive(entry)} style={{padding:12,gap:3}}>
          <T raw kind="label">{t(entry.city)} · {t(entry.kind==='photo'?'Photos':'Videos')} {entry.year}</T>
          <T raw={!entry.original} kind="card">{entry.title}</T><T raw kind="small">{credit(entry.author)}</T></Pressable>
      </View>)}
    </View>
    {active && <Sheet title={active.title} detail={active.city} onClose={()=>setActive(undefined)}>
      {active.kind==='video'?<Film media={active.media}/>:<JournalImage large revision={revision} source={active.media}/>}
      <T raw kind="card">{credit(active.author)}</T>
      {active.id==='1937-film' && <T>20-second excerpt from a family travel film. Source credited to John Kees. Excerpt and still under CC BY-SA 3.0.</T>}
      <Button mode="soft" onPress={()=>{setQuery('');setKind('All media');setAuthor(active.author);setActive(undefined);}}>View this traveller’s album</Button>
      {remote.includes(active)&&<MediaSafety item={active} close={()=>{setActive(undefined);setAuthor('')}}/>}
      {active.original && <Button mode="plain" icon="external" onPress={()=>void openLink(active.original!)}>View original</Button>}
      {active.terms && <Button mode="plain" icon="external" onPress={()=>void openLink(active.terms!)}>{credit(active.license!)}</Button>}
    </Sheet>}
  </View>;
}
