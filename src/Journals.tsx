import { useEffect, useState } from 'react';
import { Image, Linking, Platform, Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Button, Chip, common, Icon, palette, Sheet, T } from './ui';
import { toChinese, useTranslate } from './language';
import { webPreview } from './preview';
import { cities } from './catalog';
import { cityPhotos, photoCredits } from './cityPhotos';

type Entry = { id: string; title: string; city: string; author: string; kind: 'photo' | 'video'; media: number | string; cover?: number; year?: string; original?: string; license?: string; terms?: string };
const commons = 'https://commons.wikimedia.org/wiki/File:';
const bundled: Entry[] = [
  { id:'palace-photo', title:'Beijing from Jingshan', city:'Beijing', author:'Jakub Hałun', year:'2009', kind:'photo', media:cityPhotos.beijing, original:commons+'20090528_Beijing_Forbidden_City_8074.jpg', license:'CC BY-SA 3.0', terms:'https://creativecommons.org/licenses/by-sa/3.0/' },
  { id:'west-lake-photo', title:'Sunset over West Lake', city:'Hangzhou', author:'Rasbin1986', year:'2014', kind:'photo', media:cityPhotos.hangzhou, original:commons+'West_lake-1,_Hangzhou.jpg', license:'CC BY-SA 4.0', terms:'https://creativecommons.org/licenses/by-sa/4.0/' },
  { id:'1937-film', title:'Temple of Heaven, 1937', city:'Beijing', author:'Virginia McFadden & Ben Stokely', year:'1937', kind:'video', media:require('../assets/temple-film.mp4'), cover:require('../assets/temple-still.jpg'), original:commons+'1937_The_Temple_of_Heaven_-_part_2_VP8.webm', license:'CC BY-SA 3.0 · John Kees', terms:'https://creativecommons.org/licenses/by-sa/3.0/' },
  { id:'xian-photo', title:'Yongning Gate', city:'Xi’an', author:'YikyuenG', year:'2025', kind:'photo', media:cityPhotos.xian, original:commons+'Yongningmen,_Xi%27an_City_Wall,_Xi%27an.jpg', license:'CC BY-SA 4.0', terms:'https://creativecommons.org/licenses/by-sa/4.0/' },
  { id:'bund-photo', title:'Shanghai from the Bund', city:'Shanghai', author:'Pxfuel / Wikimedia Commons', year:'2015', kind:'photo', media:cityPhotos.shanghai, original:commons+'Shanghai_skyline_from_the_bund.jpg', license:'CC0', terms:'https://creativecommons.org/publicdomain/zero/1.0/' },
];
const photographedCities = new Set(bundled.map(entry => entry.city));
for (const credit of photoCredits) {
  const city = cities[credit.city].name;
  if (!photographedCities.has(city)) bundled.push({
    ...credit, city, title: credit.title.replace(/\.jpe?g$/i, ''), id: credit.city + '-photo', kind: 'photo', media: cityPhotos[credit.city],
  });
}

const endpoint = webPreview && Platform.OS === 'web' ? location.origin : process.env.EXPO_PUBLIC_MEDIA_URL?.replace(/\/$/, '');
function photo(source: string | number) { return typeof source === 'number' ? source : { uri:source }; }
export function Film({ media }: { media: string | number }) {
  const player = useVideoPlayer(media);
  return <VideoView player={player} nativeControls contentFit="contain" style={{ width:'100%',aspectRatio:1.6,backgroundColor:'#101621',borderRadius:12 }} />;
}
function normalized(text: string) { return text.normalize('NFD').replace(/[\u0300-\u036f’'\s]/g,'').toLowerCase(); }
export function Journals({ initialCity = '' }: { initialCity?: string }) {
  const [query,setQuery]=useState(initialCity), [kind,setKind]=useState('All media');
  const [remote,setRemote]=useState<Entry[]>([]), [active,setActive]=useState<Entry>();
  const [revision,setRevision]=useState(0),[failed,setFailed]=useState(false);
  const [author,setAuthor]=useState('');
  const t=useTranslate();
  const width=useWindowDimensions().width;
  useEffect(()=>{
    if(!endpoint) return;
    const abort=new AbortController();
    let alive=true;
    const timeout=setTimeout(()=>abort.abort(),8000);
    async function load() {
      try {
        const response=await fetch(endpoint+(webPreview?'/api/media':'/public/media'),{signal:abort.signal});
        if(!response.ok) throw Error();
        const rows: unknown=await response.json();
        if(!Array.isArray(rows)) throw Error();
        const entries: Entry[]=rows.filter(row=>row && /^[a-f0-9-]{36}$/.test(row.id) && ['photo','video'].includes(row.kind) &&
          [row.city,row.title,row.author].every(v=>typeof v==='string')).map(row=>({...row,media:endpoint+(webPreview?'/media/':'/public/media/')+row.id}));
        if(alive) {setRemote(entries);setFailed(false);}
      } catch {if(alive)setFailed(true);}
      finally { clearTimeout(timeout); }
    }
    void load();
    return ()=>{alive=false;clearTimeout(timeout);abort.abort();};
  },[revision]);
  const needles=[normalized(query),normalized(toChinese(query))];
  const entries=[...remote,...bundled].filter(entry=>(!author || entry.author===author) && (kind==='All media'||(kind==='Photos'?entry.kind==='photo':entry.kind==='video')) &&
    [entry.author,entry.city,toChinese(entry.city),entry.title,toChinese(entry.title)].some(text=>needles.some(needle=>normalized(text).includes(needle))));
  return <View style={common.section}>
    <View><T kind="title">Travel journals</T><T>Photos and films from travellers</T></View>
    <TextInput style={common.input} accessibilityLabel={t('Filter by city or photographer')} placeholder={t('Filter by city or photographer')} value={query} onChangeText={setQuery} />
    <View style={common.wrap}>{['All media','Photos','Videos'].map(mode=><Chip key={mode} label={mode} selected={kind===mode} onPress={()=>setKind(mode)} />)}
      {!!author && <Button mode="soft" icon="close" onPress={()=>setAuthor('')}>{author}</Button>}
      {!!endpoint && <Button mode="plain" onPress={()=>setRevision(v=>v+1)}>Refresh gallery</Button>}
    </View>
    {failed && <T kind="small">Upload service unavailable. Showing the bundled collection.</T>}
    {!entries.length && <T>No matching media.</T>}
    <View style={{flexDirection:'row',flexWrap:'wrap',gap:14}}>
      {entries.map(entry=><Pressable accessibilityRole="button" key={entry.id} onPress={()=>setActive(entry)}
        style={{width:width<650?'100%':'48%',backgroundColor:palette.paper,borderRadius:18,overflow:'hidden',borderColor:palette.line,borderWidth:1}}>
        {(entry.kind==='photo'||entry.cover) ? <Image source={photo(entry.cover ?? entry.media)} style={{width:'100%',height:170}} /> :
          <View style={{height:170,alignItems:'center',justifyContent:'center',backgroundColor:palette.tint}}><T kind="heading">▶</T></View>}
        <View style={{padding:14,gap:3}}><T kind="label">{entry.city} · {entry.kind==='photo'?'Photos':'Videos'} {entry.year}</T>
          <T raw={!entry.original} kind="card">{entry.title}</T><T raw kind="small">{entry.author}</T></View>
      </Pressable>)}
    </View>
    {active && <Sheet title={active.title} detail={active.city} onClose={()=>setActive(undefined)}>
      {active.kind==='video'?<Film media={active.media}/>:<Image source={photo(active.media)} resizeMode="contain" style={{width:'100%',height:290,backgroundColor:'#172130',borderRadius:12}}/>}
      <T raw kind="card">{active.author}</T>
      {active.id==='1937-film' && <T>20-second excerpt from a family travel film. Source credited to John Kees. Excerpt and still under CC BY-SA 3.0.</T>}
      <Button mode="soft" onPress={()=>{setQuery('');setKind('All media');setAuthor(active.author);setActive(undefined);}}>View this traveller’s album</Button>
      {active.original && <Button mode="plain" icon="external" onPress={()=>void Linking.openURL(active.original!)}>View original</Button>}
      {active.terms && <Button mode="plain" icon="external" onPress={()=>void Linking.openURL(active.terms!)}>{active.license!}</Button>}
    </Sheet>}
  </View>;
}
