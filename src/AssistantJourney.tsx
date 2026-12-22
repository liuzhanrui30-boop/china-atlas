import {Pressable,useWindowDimensions,View} from 'react-native';
import {RailVista} from './RailVista';
import {chinaClock} from './today';
import {useChinaClock} from './DayCompass';
import {useLanguage} from './language';
import {formatDate} from './planner';
import {common,depth,Icon,palette,T} from './ui';
import type {BookingContext} from './bookings';

export function AssistantJourney({bookings,onNext,onEdit,onFind,active}:{
  bookings:BookingContext;onNext:()=>void;onEdit:()=>void;onFind:()=>void;active:boolean;
}){
  const now=useChinaClock(),clock=chinaClock(now);
  const lang=useLanguage(),zh=lang==='zh';
  const {width,height,fontScale}=useWindowDimensions();
  const wide=width>=720,small=width<365||height<730;
  const days=bookings.days;
  const i=Math.max(0,days.findIndex(d=>d.date===clock.date));
  const day=days[i]!;
  const title=day.name.split(' → ').at(-1)!;
  const button=active?(zh?'看下一站':'What’s next?'):(zh?'查行前准备':'Check readiness');
  const label=active?(zh?'第 '+(i+1)+' 天 · 中国 '+clock.time:'Day '+(i+1)+' · China '+clock.time):
    (zh?'出发 · ':'Starts ')+formatDate(day.date,false,lang);
  const size=wide?39:small?(title.length>12?23:28):title.length>13?27:34;
  return <View style={[depth.card,{borderRadius:27,overflow:'hidden',backgroundColor:palette.paper}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={button+' · '+title+' · '+label} onPress={onNext}
      style={({pressed})=>({minHeight:wide?315:small?195:230,paddingTop:wide?28:small?15:21,paddingHorizontal:wide?30:small?17:22,
        paddingBottom:wide?140:small?78:99,gap:4,alignItems:'flex-start',opacity:pressed?.9:1})}>
      <RailVista period={clock.period}/>
      <T raw kind="label" style={{color:'#F8FCFF',fontSize:wide?16:14,lineHeight:20}}>{label}</T>
      <T raw style={{fontSize:size,lineHeight:size+7,letterSpacing:zh?0:-.9,color:'#FFF',fontWeight:'700',maxWidth:fontScale>1.24?'100%':'84%'}}>{title}</T>
      <View style={[common.row,{gap:6,borderRadius:24,paddingHorizontal:13,minHeight:34,paddingVertical:6,
        borderWidth:1,borderColor:'rgba(255,255,255,.55)',backgroundColor:'rgba(5,31,75,.48)',marginTop:3}]}>
        <T kind="label" raw style={{fontSize:wide?16:14,lineHeight:20,color:'#fff',flexShrink:1}}>{button}</T>
        <Icon name="right" color="#fff" size={15}/>
      </View>
    </Pressable>
    <View style={[common.row,{gap:0,paddingHorizontal:6,paddingVertical:4}]}>
      {([0,1] as const).map(n=><Pressable key={n} accessibilityRole="button"
        accessibilityLabel={n?(zh?'帮我选路线':'Help me choose a route'):active?(zh?'打开行程':'Open my trip'):(zh?'基于我的行程调整':'Start from my trip')}
        onPress={n?onFind:onEdit} style={({pressed})=>[common.row,{flex:n?1:1.16,gap:7,paddingHorizontal:6,minHeight:50,paddingVertical:5,
          justifyContent:'center',opacity:pressed?.56:1}]}>
        <Icon name={n?'route':active?'calendar':'spark'} color={palette.green} size={18}/>
        <T raw kind="label" style={{color:palette.green,fontSize:small?13:14,lineHeight:19,flexShrink:1,textAlign:'center'}}>
          {n?(zh?'选新路线':'New route'):active?(zh?'打开行程':'Open my trip'):(zh?'调整行程':'Edit my plan')}
        </T>
      </Pressable>)}
    </View>
  </View>;
}
