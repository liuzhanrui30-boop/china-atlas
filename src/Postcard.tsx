import type {ReactNode} from 'react';
import {Image,Pressable,StyleSheet,useWindowDimensions,View,type ImageSourcePropType} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {common,Icon,type IconName,palette,T} from './ui';

// Put the scrim behind the copy, so the unshaded part of the image can stay bright.
// Both height and the gradient area grow with text size and longer translations.
export function Postcard({id,source,kicker,icon='pin',onPress,label,title,subtitle,children,large=false}:{
  id:string;source:ImageSourcePropType;kicker:string;icon?:IconName;onPress?:()=>void;
  label?:string;title:string;subtitle?:string;children?:ReactNode;large?:boolean;
}){
  const {width}=useWindowDimensions();
  const pad=width<365?17:width<640?21:30;
  const size=width<365?29:width<640?34:42;
  const art=<>
    <Image source={source} accessible={false} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
    <View style={[common.row,{justifyContent:'space-between',alignItems:'flex-start',padding:pad-5,gap:8}]}>
      <View style={[styles.badge,common.row,{gap:8,flexShrink:1}]}>
        <Icon name={icon} color={palette.deep} size={15}/>
        <T raw kind="label" style={{color:palette.ink,flexShrink:1}}>{kicker}</T>
      </View>
      {!!onPress&&<View style={styles.jump}><Icon name="right" size={19} color={palette.onPhoto}/></View>}
    </View>
    <View style={{padding:pad,paddingTop:70,gap:4}}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs><LinearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <Stop offset="0" stopColor="#07152C" stopOpacity={0}/>
            <Stop offset=".42" stopColor="#08162E" stopOpacity={.61}/>
            <Stop offset="1" stopColor="#041228" stopOpacity={.94}/>
          </LinearGradient></Defs>
          <Rect width="100%" height="100%" fill={'url(#'+id+')'}/>
        </Svg>
      </View>
      <T kind="heading" style={{color:palette.onPhoto,fontSize:size,lineHeight:size+5,letterSpacing:-.95}}>{title}</T>
      {!!subtitle&&<T style={{color:palette.photoSoft,fontSize:15,lineHeight:21,letterSpacing:-.04}}>{subtitle}</T>}
      {children}
    </View>
  </>;
  const shape=[styles.frame,{minHeight:width>=640?(large?328:266):large?300:235}];
  return onPress?<Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({pressed})=>[...shape,pressed&&{opacity:.91}]}>{art}</Pressable>:<View style={shape}>{art}</View>;
}

export function ProgressDial({count,total,size=40}:{count:number;total:number;size?:number}){
  const ratio=total?Math.min(1,Math.max(0,count/total)):0,full=ratio===1;
  const color=full?palette.success:palette.accent;
  return <View aria-hidden style={{width:size,height:size,alignItems:'center',justifyContent:'center'}}>
    <View style={StyleSheet.absoluteFill}><Svg width={size} height={size} viewBox="0 0 44 44">
      <Circle cx={22} cy={22} r={19} stroke={full?palette.successPale:palette.track} strokeWidth={4} fill="none"/>
      {ratio>0&&<Circle cx={22} cy={22} r={19} stroke={color} strokeWidth={4} fill="none"
        strokeLinecap="round" strokeDasharray={[ratio*38*Math.PI,38*Math.PI]} rotation={-90} origin="22,22"/>}
    </Svg></View>
    <Icon name={full?'check':'checklist'} size={size*.39} color={color}/>
  </View>;
}

const styles=StyleSheet.create({
  frame:{backgroundColor:palette.night,justifyContent:'space-between',overflow:'hidden'},
  badge:{backgroundColor:palette.glassSolid,borderRadius:22,paddingHorizontal:12,minHeight:34,paddingVertical:8},
  jump:{backgroundColor:palette.photoGlass,width:35,height:35,borderRadius:22,borderWidth:1,borderColor:palette.photoLine,alignItems:'center',justifyContent:'center'},
});
