import {useId} from 'react';
import {StyleSheet,View} from 'react-native';
import Svg,{Circle,Defs,G,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import type {TimeOfDay} from './today';

// The same river seen across the day. This is an illustration tied to
// China Standard Time, independent of location, weather or actual sunrise.
const skies={
  dawn:['#344F85','#F3A284','#FFD69D','#F7B49B','#884C69','#482F59','#FFE2A3'],
  day:['#1161AC','#5FC7EB','#E2F9FA','#79C5D3','#158897','#064968','#FFF5CA'],
  sunset:['#392E79','#EE7068','#FFBA64','#D5786B','#8E3B5F','#391E4F','#FFE4A1'],
  night:['#061D51','#26529C','#649DD4','#285997','#163D76','#0B2149','#E9F8FF'],
} as const;

export function TodayScene({period}:{period:TimeOfDay}){
  const id='river'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const [top,middle,glow,lake,mid,ink,sun]=skies[period];
  const night=period==='night';
  const y=night?69:period==='day'?73:93;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:top,overflow:'hidden'}]}>
    <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 380 176">
      <Defs>
        <LinearGradient id={id+'sky'} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={top}/><Stop offset="65%" stopColor={middle}/><Stop offset="100%" stopColor={glow}/>
        </LinearGradient>
        <LinearGradient id={id+'lake'} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor={glow}/><Stop offset="32%" stopColor={lake}/><Stop offset="100%" stopColor={mid}/>
        </LinearGradient>
      </Defs>
      <Rect width={380} height={131} fill={'url(#'+id+'sky)'}/>
      <Rect y={130} width={380} height={46} fill={'url(#'+id+'lake)'}/>
      <Path fill={glow} opacity=".24" d="M0 76Q11 69 56 70L98 64L155 65L107 69H94L69 77ZM208 44L258 37L287 40L380 28V31L299 40L274 44L240 42Z"/>
    </Svg>
    <View style={{position:'absolute',right:0,height:'100%',aspectRatio:380/176}}>
    <Svg width="100%" height="100%" viewBox="0 0 380 176" preserveAspectRatio="none">
      <G opacity={night?.12:.19} fill={sun}>
        <Circle cx="265" cy={y} r="65" opacity=".3"/><Circle cx="265" cy={y} r="42" opacity=".5"/><Circle cx="265" cy={y} r="29"/>
      </G>
      <Circle cx="265" cy={y} r={night?13:19} fill={sun}/>
      {night?<G fill="#fff">
        {[[174,33],[241,14],[194,80],[301,42],[196,19],[221,48],[272,77],[341,17],[235,68],[306,17],[115,10],[365,78],[315,82]].map(([x,y],i)=>
          <Circle key={i} cx={x} cy={y} r={i%3===0?1.3:.85} opacity={i%2?.55:.9}/>)}
        <Path d="M210 13l1 3 3 1-3 1-1 3-1-3-3-1 3-1Z"/>
      </G>:<G fill={ink} opacity=".8">
        <Path d="M209 59q6-3 11 0 3-6 10-7-7 3-9 10-4-4-12-3M232 50q3-2 6 0 2-4 7-5-4 2-6 7-3-2-7-2M225 69q5-2 8 1 1-4 7-6-6 3-6 8-3-3-9-3"/>
      </G>}
      <Path fill={mid} opacity=".32" d="M38 131L138 83L163 95L170 100L201 85L214 79L231 91L238 91L268 120L314 87L326 94L360 72L380 74V131Z"/>
      <Path fill={mid} opacity=".58" d="M42 132L156 100L173 88L206 107L216 107L253 128L303 101L332 113L357 100L380 110V132Z"/>
      <Path fill={mid} opacity=".86" d="M2 131L60 121L96 93L103 95L152 78L191 113L207 112L217 119L224 118L238 132L256 134L183 137ZM267 131L287 118L293 119L335 91L376 75L380 77V131Z"/>
      <Path fill={glow} opacity=".45" d="M196 138H329L280 140H254ZM319 160H369L343 162H319ZM141 168H280L210 170ZM221 152H282L273 153H221Z"/>
      <Path fill={sun} opacity=".74" d="M254 133H278L273 135H253ZM266 136H295L269 137H258ZM250 140H288L268 142H257ZM262 144H278L266 145H258ZM242 147H266L262 148ZM268 149H283L279 150H264Z"/>
      <Path fill={ink} d="M276 136Q311 129 317 117L320 119L328 113L336 114Q345 112 350 105L358 108L362 100L365 101L380 96V139Z"/>
      <G fill={ink}>
        <Path d="M324 56L326 63Q331 69 337 68L334 71H314L311 68Q317 69 322 63ZM316 70H332V114H316Z"/>
        {[0,1,2,3,4].map(i=><G key={i} transform={'translate(324 '+(76+8*i)+') scale('+(1+i*.107)+' 1)'}>
          <Path d="M-7-4Q-12 0-15-2Q-13 2-9 2H9Q13 2 15-2Q12 0 7-4Z"/>
          <Path d="M-10 2H10V3H-10Z"/>
          {night&&<Path d="M-5 3H-3V6H-5ZM-1 3H1V6H-1ZM3 3H5V6H3Z" fill="#FFC975"/>}
        </G>)}
        <G transform="translate(24 0)">
        <Path d="M203 152C221 159 239 156 249 151L240 159H215ZM224 150V125H225V150Z"/>
        <Path d="M225 127Q232 135 235 149Q231 148 225 150Z" fill={sun}/>
        <Path d="M223 134L215 149H223Z" fill={sun} opacity=".73"/>
        <Path d="M220 161H254L229 162H219ZM231 164H260L242 165H228Z" opacity=".5"/>
        </G>
      </G>
    </Svg>
    </View>
    <Svg width="100%" height="100%" viewBox="0 0 380 176" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <Defs><LinearGradient id={id+'shade'} x1="0%" y1="0%" x2="100%" y2="0%">
        <Stop stopColor="#041B43" offset="0%" stopOpacity=".85"/>
        <Stop stopColor="#062453" offset="36%" stopOpacity=".7"/>
        <Stop stopColor="#0D2C58" offset="66%" stopOpacity="0"/>
      </LinearGradient></Defs>
      <Rect width="380" height="176" fill={'url(#'+id+'shade)'}/>
    </Svg>
  </View>;
}
