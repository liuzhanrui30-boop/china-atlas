import {useId,useState} from 'react';
import {StyleSheet,View} from 'react-native';
import Svg,{Circle,Defs,G,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import type {TimeOfDay} from './today';

// Original illustration. Daylight changes by China time, without requesting
// the traveler’s location. Each card has its own SVG resource IDs.
const colors={
  dawn:['#1E3267','#766DBA','#FFC09F','#FFECA9','#A398D3','#7169AE','#434184','#202A62','#E6A184'],
  day:['#073D84','#116FB8','#87DCF2','#FFF6C8','#73C5D2','#32A2BA','#117898','#064763','#76CCD2'],
  sunset:['#212C6F','#75549A','#FA8A7F','#FFF2AD','#EA888D','#AF6390','#644082','#302966','#EC836A'],
  night:['#071431','#112F6C','#426DA7','#DBF2FF','#385994','#243D7B','#112D59','#09193A','#33638E'],
} as const;

export function RailVista({period}:{period:TimeOfDay}){
  const uid='vista'+useId().replace(/[^a-z0-9]/gi,'');
  const [sky,marine,haze,sun,far,middle,ridge,ink,water]=colors[period];
  const [round,ratio]=useState(1);
  const night=period==='night';
  const link=(name:string)=>'url(#'+uid+name+')';
  return <View pointerEvents="none" onLayout={e=>{
    const {width,height}=e.nativeEvent.layout;
    if(width&&height)ratio(Math.sqrt(480*height/(260*width)));
  }} style={[StyleSheet.absoluteFill,{backgroundColor:sky,overflow:'hidden'}]}>
    <Svg width="100%" height="100%" viewBox="0 0 480 260" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={uid+'sky'} x1="5%" y1="0%" x2="62%" y2="96%">
          <Stop offset="0%" stopColor={sky}/><Stop offset="42%" stopColor={marine}/>
          <Stop offset="73%" stopColor={haze}/><Stop offset="94%" stopColor={sun}/>
        </LinearGradient>
        <LinearGradient id={uid+'lake'} x1="50%" y1="0%" x2="50%" y2="100%">
          <Stop offset="0%" stopColor={water}/><Stop offset="100%" stopColor={middle}/>
        </LinearGradient>
        <LinearGradient id={uid+'mist'} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#FFF" stopOpacity={0}/><Stop offset="100%" stopColor="#FFFFF7" stopOpacity={night?.07:.52}/>
        </LinearGradient>
        <LinearGradient id={uid+'shade'} x1="0%" y1="0%" x2="90%" y2="26%">
          <Stop offset="0%" stopColor="#061C51" stopOpacity=".60"/><Stop offset="86%" stopColor="#071D69" stopOpacity={0}/>
        </LinearGradient>
        <LinearGradient id={uid+'train'} x1="0%" y1="0%" x2="0%" y2="100%">
          <Stop offset="0%" stopColor="#FAFBFF"/><Stop offset="0.26" stopColor="#CEDBF0"/>
          <Stop offset="0.45" stopColor="#F7FAFF"/><Stop offset="0.9" stopColor="#B9C7E0"/><Stop offset="1" stopColor="#5376A9"/>
        </LinearGradient>
      </Defs>
      <Rect width="480" height="260" fill={link('sky')}/>
      {night&&Array.from({length:29},(_,i)=><Circle key={i} cx={52+(i*131)%421} cy={9+(i*i*7)%121}
        r={i%3?.68:1.15} opacity={i%4===0?.85:.5} fill="#FFFFFF"/>)}
      <G transform={'translate(371 '+(night?84:period==='day'?92:128)+') scale('+round+' '+1/round+')'}>
        <Circle r="92" fill={sun} opacity=".054"/><Circle r="67" fill={sun} opacity=".084"/>
        <Circle r="45" fill={sun} opacity=".13"/><Circle r="30.5" fill={sun}/>
      </G>
      <G fill="#FFFFFD" opacity={night?.08:.36}>
        <Path d="M236 118Q255 114 273 115L293 114Q305 103 318 112L331 114L343 117L309 118Z"/>
        <Path d="M365 130L409 124L425 125Q442 110 458 114L480 113V130Z"/>
        <Path d="M107 137L162 134Q177 125 194 130L214 132L246 136Z"/>
      </G>
      <Path fill={far} d="M0 156L150 144L174 155L201 150Q215 143 223 153L237 167L258 155Q269 138 281 149L301 135L319 157L343 150L365 161L387 148L412 139L428 150L480 128V220H0Z"/>
      <Path fill={middle} d="M0 164L146 171L166 165L171 156L189 160L210 180L247 165L272 170L279 151L285 145L289 128L297 120L304 122L311 141L317 145L322 157L348 173L370 180L383 174L397 151L403 131L413 126L421 139L426 147L439 125L460 139L480 121V221H0Z"/>
      <Path fill={ridge} d="M314 210L363 184L383 180L388 165L397 158L415 162L421 140L427 134L430 111L439 103L448 71L458 62L468 68L475 79L480 80V222H320Z"/>
      <Path fill={sun} opacity=".2" d="M428 142L436 110L443 104L450 75L457 67L454 99L449 107L439 133Z"/>
      <Rect y="146" width="480" height="69" fill={link('mist')}/>
      <Path fill={ridge} d="M0 133L24 126L43 137L51 152L70 148L87 158L111 155L123 164L149 168L172 185L201 190L246 207L261 215H0Z"/>
      <Path fill={ink} d="M0 146L23 145L48 175L90 179L114 196L167 215H0Z"/>
      <Rect y="211" width="480" height="49" fill={link('lake')}/>
      <Path fill={sun} opacity=".42" d="M324 211H410L350 216L388 219L334 222L383 225L305 228L360 231L324 235L371 237L323 241L337 243L279 247L322 239L282 237L329 232L273 228L333 224L315 221L357 217L325 215Z"/>
      <Path fill={ridge} opacity=".7" d="M480 208L421 204L404 207L386 212L446 218L410 221L384 228L352 230L403 235L480 230Z"/>
      <Rect width="480" height="189" fill={link('shade')}/>
      <G fill="none" stroke={ink} strokeWidth="1.55" strokeLinecap="round" opacity=".85">
        <Path d="M293 83q6 -1 9 4q1 -5 7 -7 M312 74q5 -1 8 4q2 -5 7 -6 M270 101q4 -1 7 3q1 -4 5 -5"/>
      </G>
      <G fill={ink}>
        {Array.from({length:7},(_,i)=><G key={i} transform={'translate('+(24+i*67)+' 0)'}>
          <Path d="M-9 201H9L5 209L4 244L-5 244L-6 209Z"/>
          <Path d="M1 210L5 209L4 244H1Z" opacity=".66" fill={ridge}/>
          <Path d="M-6 245H7L8 247L1 248L4 262H-5L-2 250L-8 248Z" opacity=".43"/>
        </G>)}
        <Path d="M0 194H480V202H0Z"/><Rect y="194" width="480" height="2.5" fill={marine}/>
        <Path d="M0 200H480V201H0Z" fill="#BBE3FF" opacity=".32"/>
      </G>
      <G>
        <Path d="M0 166H261C277 166 287 169 302 177L340 186Q352 189 354 192Q353 195 337 195H0Z" fill={link('train')}/>
        <Path d="M0 169L267 169Q279 169 292 175H0Z" fill="#fff" opacity=".64"/>
        <Path d="M0 174H241L249 184H0Z" fill="#184582"/>
        <Path d="M0 184H233L248 183L270 188H0Z" fill="#0375D8"/>
        <Path d="M0 188H269L300 186L334 187L271 190H0Z" fill="#F67631"/>
        <Path d="M279 171Q293 173 302 178L318 182L305 182L285 179Z" fill="#123673"/>
        <Path d="M311 191L328 188L340 189L330 191Z" fill={ink}/><Path d="M327 189L341 189L344 191L330 191Z" fill="#FFFBC7"/>
        <Path d="M0 193H343L334 196H0Z" fill="#071F50"/>
        {[7,147].map(k=><G key={k} transform={'translate('+k+' 0)'}>
          <Rect x={-6} y={166} width={4} height={27} rx={1} fill="#15386C"/>
          <Rect x={2} y={170} width={9} height={20} rx={1.7} fill="#EAF4FF" stroke="#7296BD" strokeWidth=".55"/>
          <Rect x={4} y={173} width={5} height={9} rx={1} fill="#173B70"/>
        </G>)}
        {Array.from({length:17},(_,i)=><Rect key={i} x={25+i*11.9+(i>=10?20:0)} y={176} width={8} height={5.8} rx={1.45}
          fill={night||i%6===4?'#FFF5C4':'#A8D5F8'} opacity={i%5===3?.73:1}/>)}
        <Rect x="259" y="168" width="8" height="23" rx="1.5" stroke="#4D77AA" strokeWidth=".7" fill="none"/>
      </G>
      <Path fill={ink} d="M0 260V169L22 176L45 198L64 203L93 222L111 222L156 239L179 241L248 260ZM480 160L462 165L456 176L442 179L427 198L408 202L392 221L382 223L371 241L345 249L302 260H480Z"/>
      <Path fill="#051C41" opacity=".84" d="M0 219L44 222L80 242L98 239L155 260H0ZM480 211L456 213L446 226L418 232L412 241L354 260H480Z"/>
    </Svg>
  </View>;
}
