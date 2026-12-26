import {useId,useState} from 'react';
import {Image,Pressable,ScrollView,StyleSheet,useWindowDimensions,View,type ImageSourcePropType} from 'react-native';
import Svg,{Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {DiscoverPhoto} from './DiscoverPhoto';
import type {CityId} from './catalogTypes';
import {images} from './regionMedia';
import {StopArt} from './StopArt';
import {AtlasSky} from './AtlasSky';
import {tripRange} from './dates';
import {nightLabel} from './CostSummary';
import {useLanguage} from './language';
import {common,depth,Icon,palette,T} from './ui';
import type {DraftStop} from './draftStops';

export function DraftPhoto({source,stop,city}:{source?:ImageSourcePropType;stop?:string;city?:CityId}){
  const id='shade'+useId().replace(/[^a-z0-9]/gi,'');
  const [missing,setMissing]=useState<ImageSourcePropType>();
  return <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill,{backgroundColor:palette.night}]}>
    {!city&&!source&&stop?<StopArt stop={stop}/>:<AtlasSky/>}
    {city&&<DiscoverPhoto cover={{city}}/>}
    {!!source&&source!==missing&&<Image source={source} resizeMode="cover" accessible={false}
      style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]} onError={()=>setMissing(source)}/>}
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0.52" x2="0.34" y1="0" y2="1">
          <Stop offset="0" stopColor="#071731" stopOpacity=".11"/>
          <Stop offset="0.32" stopColor="#101F3E" stopOpacity=".02"/>
          <Stop offset="0.68" stopColor="#051B39" stopOpacity=".46"/>
          <Stop offset="1" stopColor="#021531" stopOpacity=".94"/>
        </LinearGradient>
      </Defs>
      <Rect width="100%" height="100%" fill={'url(#'+id+')'}/>
    </Svg>
  </View>;
}

export function DraftStrip({stops,onView,disabled}:{
  stops:DraftStop[];onView:(day:number)=>void;disabled:boolean;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const {width,height,fontScale}=useWindowDimensions();
  const [pick,setPick]=useState(0);
  const current=stops[pick]??stops[0]!;
  const wide=width>=690,small=width<365||height<720;
  const pad=wide?24:small?15:19;
  const range=(s:DraftStop)=>(zh?'第 ':'Day ')+(s.first+1)+(s.last===s.first?'':'–'+(s.last+1))+(zh?' 天':'');
  const date=tripRange(current.inDate,current.outDate,lang);
  const nights=nightLabel(current.nights,zh);
  const source=!current.city&&current.photo?images[current.photo]?.source:undefined;
  const min=Math.max(75,...stops.map(s=>s.name.length*(zh?15:7.4)+24))*Math.max(1,fontScale);
  const scroll=stops.length*min>Math.min(width-32,768);
  const stations=stops.map((s,i)=>{
    const active=s===current;
    return <Pressable key={s.first} disabled={disabled} accessibilityRole="tab" accessibilityState={{selected:active}} aria-selected={active}
      accessibilityLabel={s.name+' · '+range(s)+' · '+nightLabel(s.nights,zh)}
      onPress={()=>setPick(i)} style={({pressed})=>[styles.stop,scroll?{minWidth:min,paddingHorizontal:12}:{flex:1},pressed&&{opacity:.67}]}>
      <View style={{width:'100%',height:16,alignItems:'center',justifyContent:'center'}}>
        <View style={[styles.rail,{left:i===0?'50%':scroll?-10:0,right:i===stops.length-1?'50%':scroll?-10:0}]}/>
        <View style={[styles.dot,active&&styles.chosen]}/>
      </View>
      <T raw kind="label" style={{color:active?palette.accent:palette.soft,fontSize:15,letterSpacing:-.18,textAlign:'center'}}>{s.name}</T>
    </Pressable>;
  });
  return <View style={[depth.card,{backgroundColor:palette.paper,borderRadius:22,overflow:'hidden'}]}>
    <Pressable accessibilityRole="button" disabled={disabled}
      accessibilityLabel={(zh?'打开行程':'Open itinerary')+' · '+current.name+' · '+range(current)}
      onPress={()=>onView(current.first)}
      style={({pressed})=>({opacity:pressed?.89:1,minHeight:wide?245:small?138:176,justifyContent:'space-between',gap:wide?68:small?20:32,padding:pad})}>
      <DraftPhoto city={current.city} source={source} stop={current.photo}/>
      <View style={[common.row,{alignItems:'flex-start',justifyContent:'space-between',gap:8}]}>
        <View style={[common.row,{borderRadius:999,paddingHorizontal:12,paddingVertical:8,gap:8,backgroundColor:palette.glassSolid,flexShrink:1}]}>
          <Icon size={14} color={palette.deep} name="calendar"/>
          <T raw kind="label" style={{fontSize:13,color:palette.deep,flexShrink:1}}>{range(current)}</T>
        </View>
        <View style={styles.jump}><Icon name="external" size={19} color={palette.onPhoto}/></View>
      </View>
      <View style={{gap:4}}>
        <T raw style={{color:palette.onPhoto,fontWeight:'700',fontSize:wide?44:small?28:34,letterSpacing:zh?0:-1,
          lineHeight:wide?46:small?34:40,textShadowColor:palette.photoShadow,textShadowOffset:{height:1,width:0},textShadowRadius:6}}>{current.name}</T>
        <T raw style={{color:palette.photoSoft,fontSize:wide?17:small?13:15,lineHeight:21,fontWeight:'500'}}>{date} · {nights}</T>
      </View>
    </Pressable>
    {stops.length>1&&<View accessibilityRole="tablist" style={{flexDirection:'row'}}>
      {scroll?<ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled">{stations}</ScrollView>:stations}
    </View>}
  </View>;
}

const styles=StyleSheet.create({
  stop:{alignItems:'center',paddingTop:8,paddingBottom:12,gap:3,minHeight:58},
  rail:{height:2,position:'absolute',backgroundColor:palette.track},
  dot:{backgroundColor:palette.track,width:11,height:11,borderRadius:999,borderWidth:2,borderColor:palette.onPhoto},
  chosen:{backgroundColor:palette.accentFill,width:15,height:15,borderRadius:10,borderWidth:3,borderColor:palette.accentLine},
  jump:{width:33,height:33,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:palette.photoGlass,
    borderColor:palette.photoLine,borderWidth:1},
});
