import {openLink} from './externalLink';
import {useState} from 'react';
import {Image,Pressable,StyleSheet,useWindowDimensions,View} from 'react-native';
import {Button,common,Icon,palette,PhotoShade,radius,Sheet,T} from './ui';
import {coverSize} from './imageSource';
import {images,illustrations,films,type RegionMedia} from './regionMedia';
import {StopArt} from './StopArt';
import {useLanguage} from './language';
import {Film} from './Journals';

function Credit({item}:{item:RegionMedia}){
 const zh=useLanguage()==='zh';
 return <View style={{gap:4}}>
  <T raw kind="small">{item.artist} · {item.license==='Unsplash'?'Unsplash':'Wikimedia Commons'}</T>
  <View style={common.wrap}>{[[zh?'原作':'Source',item.url],[item.license,item.terms]].map(([name,url])=>
   <Button key={name} mode="plain" onPress={()=>void openLink(url!).catch(()=>{})}>{name!}</Button>)}</View>
 </View>
}
export function LocalMedia({id,headline,caption}:{id:string;headline?:string;caption?:string}){
 const [play,start]=useState(false);
 const [open,expand]=useState(false);
 const {width,height}=useWindowDimensions();
 const [missing,failed]=useState(false);
 const zh=useLanguage()==='zh',image=images[id],film=films[id];
 if(!image)return illustrations[id]?<>
   <StopArt stop={id} style={{width:'100%',height:184,borderRadius:radius.image}}/>
   <T kind="small">Travel illustration · not a site photo</T>
 </>:null;
 if(headline){
   const showFilm=film&&(zh?'观看实景短片':'Watch a short film');
   return <>
     <Pressable testID={'photo-slot-'+id} accessibilityRole="button" accessibilityLabel={(zh?'景点影像 · ':'View media · ')+headline}
       onPress={()=>expand(true)} style={({pressed})=>[{minHeight:width>650?258:186,padding:16,justifyContent:'space-between',gap:40,
         backgroundColor:palette.night},pressed&&{opacity:.9}]}>
       {!missing&&<Image accessible={false} source={image.source} style={[StyleSheet.absoluteFill,coverSize]} onError={()=>failed(true)}/>}
       <PhotoShade id={'media-'+id} strong/>
       <View style={[common.row,{alignSelf:'flex-end',minHeight:35,paddingHorizontal:12,gap:8,borderRadius:22,backgroundColor:palette.photoGlass}]}>
         <Icon name={film?'photo':'expand'} color={palette.onPhoto} size={15}/>
         <T raw kind="label" style={{color:palette.onPhoto}}>{missing?(zh?'来源':'Source'):film?(zh?'照片和视频':'Photo & film'):(zh?'查看照片':'View photo')}</T>
       </View>
       <View style={{gap:4}}>
         <T kind="label" style={{color:palette.onPhoto}}>{caption}</T>
         <T kind="heading" raw style={{color:palette.onPhoto,fontSize:28,lineHeight:36,letterSpacing:-.6}}>{headline}</T>
       </View>
     </Pressable>
     {open&&<Sheet title={headline} onClose={()=>{start(false);expand(false);}}>
       {play&&film?<><Film media={film.source}/><T raw kind="small">{zh?'静音片段 · 转为 MP4':'Silent excerpt · converted to MP4'}</T><Credit item={film}/></>:
        <>{missing?<T raw>{zh?'未能载入照片，仍可查看路线和导航。':'Photo unavailable. Your itinerary and directions are still available.'}</T>:
          <Image source={image.source} accessibilityLabel={headline} resizeMode="contain" style={{height:Math.min(460,height*.49),width:'100%',backgroundColor:palette.night,borderRadius:16}}/>}
          <Credit item={image}/></>}
       {!!film&&<Button icon="photo" onPress={()=>start(!play)}>{play?(zh?'返回照片':'Back to photo'):showFilm!}</Button>}
     </Sheet>}
   </>;
 }
 return <>
 {play&&film?<><Film media={film.source}/><T raw kind="small">{zh?'静音片段 · 转为 MP4':'Silent excerpt · converted to MP4'}</T><Credit item={film}/></>:
 <><Image resizeMode="cover" source={image.source} style={{width:'100%',height:184,backgroundColor:palette.night,borderRadius:16}}/><Credit item={image}/></>}
 {film&&<Button mode="soft" onPress={()=>start(!play)}>{play?(zh?'返回照片':'Back to photo'):(zh?'观看实景短片':'Watch a short film')}</Button>}
 </>
}
