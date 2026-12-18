import {useState} from 'react';
import {Image,Linking,View} from 'react-native';
import {Button,common,T} from './ui';
import {images,films,type RegionMedia} from './regionMedia';
import {useLanguage} from './language';
import {Film} from './Journals';

function Credit({item}:{item:RegionMedia}){
 const zh=useLanguage()==='zh';
 return <View style={{gap:4}}>
  <T raw kind="small">{item.artist} · {item.license==='Unsplash'?'Unsplash':'Wikimedia Commons'}</T>
  <View style={common.wrap}>{[[zh?'原作':'Source',item.url],[item.license,item.terms]].map(([name,url])=>
   <Button key={name} mode="plain" onPress={()=>void Linking.openURL(url!).catch(()=>{})}>{name!}</Button>)}</View>
 </View>
}
export function LocalMedia({id}:{id:string}){
 const [play,start]=useState(false);
 const zh=useLanguage()==='zh',image=images[id],film=films[id];
 if(!image)return null;
 return <>
 {play&&film?<><Film media={film.source}/><T raw kind="small">{zh?'静音片段 · 转为 MP4':'Silent excerpt · converted to MP4'}</T><Credit item={film}/></>:
 <><Image resizeMode="cover" source={image.source} style={{width:'100%',height:184,backgroundColor:'#122337',borderRadius:14}}/><Credit item={image}/></>}
 {film&&<Button mode="soft" onPress={()=>start(!play)}>{play?(zh?'返回照片':'Back to photo'):(zh?'观看实景短片':'Watch a short film')}</Button>}
 </>
}
