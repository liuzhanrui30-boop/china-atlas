import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Icon, palette, radius, type IconName } from './ui';

// Compact, decorative symbols in one colour. Red is kept for emergencies.
// Each surrounding control provides its own accessible name.
export function ToolGlyph({icon,urgent,size=38}:{icon:IconName;urgent?:boolean;size?:number}){
  return <View aria-hidden pointerEvents="none" style={{width:size,height:size,alignItems:'center',justifyContent:'center',
    borderRadius:radius.small,backgroundColor:urgent?palette.rosePale:palette.tint}}>
    <Icon name={icon} size={size*.55} color={urgent?palette.rose:palette.accent}/>
  </View>;
}

export function ReadinessRing({done,total}:{done:number;total:number}){
  const progress=total?Math.min(done/total,1):0, length=2*Math.PI*27;
  return <View accessibilityRole="progressbar" accessibilityValue={{min:0,max:total,now:done}}
      style={{width:66,height:66,alignItems:'center',justifyContent:'center'}}>
    <Svg style={StyleSheet.absoluteFill} width={66} height={66}>
      <Circle cx={33} cy={33} r={27} stroke={palette.track} strokeWidth={6} fill="none"/>
      {progress>0&&<Circle cx={33} cy={33} r={27} stroke={progress===1?palette.success:palette.accent} strokeWidth={6}
        strokeLinecap="round" rotation={-90} origin="33,33" strokeDasharray={[progress*length,length]} fill="none"/>}
    </Svg>
    <Icon name={progress===1?'check':'trip'} size={23}/>
  </View>;
}
