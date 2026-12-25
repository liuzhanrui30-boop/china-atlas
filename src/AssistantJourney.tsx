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
  return <View style={[depth.card,{borderRadius:22,overflow:'hidden',backgroundColor:palette.paper}]}>
    <Pressable accessibilityRole="button" accessibilityLabel={button+' · '+title+' · '+label} onPress={onNext}
      style={({pressed})=>({minHeight:wide?315:small?195:230,paddingTop:wide?24:small?16:20,paddingHorizontal:wide?32:small?16:20,
        paddingBottom:wide?140:small?78:99,gap:4,alignItems:'flex-start',opacity:pressed?.9:1})}>
      <RailVista period={clock.period}/>
      <T raw kind="label" style={{color:palette.photoSoft,fontSize:wide?16:15,lineHeight:20}}>{label}</T>
      <T raw style={{fontSize:size,lineHeight:size+7,letterSpacing:zh?0:-.9,color:palette.onPhoto,fontWeight:'700',maxWidth:fontScale>1.24?'100%':'84%'}}>{title}</T>
      <View style={[common.row,{gap:8,borderRadius:22,paddingHorizontal:12,minHeight:34,paddingVertical:8,
        borderWidth:1,borderColor:palette.photoLine,backgroundColor:palette.photoGlass,marginTop:3}]}>
        <T kind="label" raw style={{fontSize:wide?16:15,lineHeight:20,color:palette.onPhoto,flexShrink:1}}>{button}</T>
        <Icon name="right" color={palette.onPhoto} size={15}/>
      </View>
    </Pressable>
    <View style={[common.row,{gap:0,paddingHorizontal:8,paddingVertical:4}]}>
      {([0,1] as const).map(n=><Pressable key={n} accessibilityRole="button"
        accessibilityHint={n?(zh?'按兴趣和日期帮我选路线':'Find routes by interest and date'):active?undefined:(zh?'以此行程为基础调整':'Start from my trip')}
        onPress={n?onFind:onEdit} style={({pressed})=>[common.row,{flex:n?1:1.16,gap:8,paddingHorizontal:8,minHeight:50,paddingVertical:4,
          justifyContent:'center',opacity:pressed?.56:1}]}>
        <Icon name={n?'route':active?'calendar':'message'} color={palette.accent} size={18}/>
        <T raw kind="label" style={{color:palette.accent,fontSize:small?13:15,lineHeight:19,flexShrink:1,textAlign:'center'}}>
          {n?(zh?'看精选路线':'Browse routes'):active?(zh?'打开行程':'Open my trip'):(zh?'调整行程':'Edit my plan')}
        </T>
      </Pressable>)}
    </View>
  </View>;
}
