import {useId} from 'react';
import {StyleSheet,View} from 'react-native';
import Svg,{Circle,Defs,LinearGradient,Path,RadialGradient,Rect,Stop} from 'react-native-svg';

// A quiet panoramic lake. The horizon is anchored to the bottom of the panel;
// the sun and boat retain their proportions from compact phones to landscape.
export function AtlasSky(){
  const key='dawn'+useId().replace(/[^a-z0-9]/gi,'');
  const paint=(n:string)=>'url(#'+key+n+')';
  return <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill,{overflow:'hidden',backgroundColor:'#0A2256'}]}>
    <Svg width="100%" height="100%" viewBox="0 0 400 266" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={key+'sky'} x1="0.46" y1="0" x2="0.5" y2="1">
          <Stop stopColor="#071C48"/><Stop offset="0.25" stopColor="#183D82"/>
          <Stop offset="0.49" stopColor="#667FC8"/><Stop offset="0.66" stopColor="#F7B7AD"/>
          <Stop offset="0.766" stopColor="#FFD295"/><Stop offset="0.77" stopColor="#FFDFB4"/>
          <Stop offset="1" stopColor="#779FD2"/>
        </LinearGradient>
        <RadialGradient id={key+'glow'} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop stopColor="#FFF4C9" stopOpacity=".95"/><Stop offset="0.41" stopColor="#FFB997" stopOpacity=".66"/><Stop offset="1" stopColor="#FCA38E" stopOpacity="0"/>
        </RadialGradient>
      </Defs>
      <Rect width="400" height="266" fill={paint('sky')}/>
      <Rect x="48" y="106" width="300" height="156" fill={paint('glow')}/>
      {Array.from({length:52},(_,i)=><Circle key={i} cx={((i*127)+9)%400} cy={6+(i*37+i*i*7)%118}
        r={i%7===0?.94:.56} fill="#FFFDF4" opacity={.25+(i%7)*.087}/>)}
      <Path opacity=".38" fill="#FFD5CF" d="M0 138 Q34 137 49 140 Q72 138 100 143 L134 144 H0ZM400 145L290 146L321 142Q349 136 400 135Z"/>
    </Svg>
    <View style={{position:'absolute',left:0,right:0,bottom:'23%',height:'24%'}}>
      <Svg width="100%" height="100%" viewBox="0 0 400 64" preserveAspectRatio="xMidYMax meet">
        <Circle cx={200} cy={40} r={20} fill="#FFF3C8"/>
        <Path fill="none" strokeWidth="1.35" stroke="#2A426F" strokeLinecap="round" d="M240 21q5 -2 8 2q2 -5 6 -6 M257 27q4 -1 6 2q1 -3 5 -5 M233 30q3 0 5 2q1 -3 4 -4"/>
      </Svg>
    </View>
    <Svg style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 400 266" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={key+'left'} x1="0" y1="0" x2="0.07" y2="1">
          <Stop stopColor="#17346C"/><Stop offset="1" stopColor="#527EC3"/>
        </LinearGradient>
        <LinearGradient id={key+'right'} x1="0" y1="0" x2="0" y2="1">
          <Stop stopColor="#081537"/><Stop offset="1" stopColor="#23539A"/>
        </LinearGradient>
      </Defs>
      <Path fill="#C58597" opacity=".62" d="M0 166L53 176L67 169Q83 160 94 175Q111 181 121 177Q129 171 137 181L153 189Q168 178 176 187L198 197Q230 188 238 178Q248 173 252 181Q260 186 278 175T321 151L400 154V204H0Z"/>
      <Path fill="#886FA2" opacity=".75" d="M0 147 Q36 131 45 149L88 163L109 186L115 184L131 191Q157 184 166 195L192 204H0ZM400 148L350 138L310 155Q294 164 293 170L267 182Q255 175 245 194L212 204H400Z"/>
      <Path fill={paint('left')} d="M0 113L12 116Q22 118 29 139L37 145Q50 136 58 151L62 164L82 173L94 186L115 191L134 201L170 207H0ZM400 132L375 133L345 163L317 165Q305 179 303 185L282 187Q260 203 228 207H400Z"/>
      <Path fill="#FFF2D0" opacity=".88" d="M171 205H239L185 207L224 209L174 212L220 214L194 218L211 219L180 222L227 225L184 228L207 230L157 236L222 241L185 242L201 246L173 248L188 243L149 240L191 232L162 230L207 225L168 222L197 218L163 213L205 209L157 207Z"/>
      <Path d="M0 208L155 210L56 214L118 218L45 218L144 222L98 228L0 232ZM400 214H244L329 218L277 220L400 231Z" fill="#5676B4" opacity=".64"/>
      <Path d="M0 145L16 152L25 166L36 171L50 174L58 191L65 188L80 197L91 198L99 205L138 211H0ZM400 106Q374 118 365 152L360 158Q349 151 340 172L321 185L304 193L295 198L272 205L258 211L400 213Z" fill={paint('right')}/>
      <Path fill="#183D70" d="M0 214L76 215L35 220L69 221L25 226L85 243L21 237L73 253L0 264ZM400 214L286 216L342 219L309 222L387 228L354 234L400 240Z" opacity=".63"/>
      <Path stroke="#FFF" strokeWidth=".85" opacity=".7" d="M101 217H133M159 215H173M254 222H283M287 227H325M221 235H256M82 242H145M177 252H227"/>
      <Path fill="#071D40" d="M0 216Q19 237 33 232Q47 235 55 246L70 245L124 266H0ZM400 182L367 204Q349 221 320 222L288 234L334 235L295 242L238 266H400Z"/>
    </Svg>
    <View style={{position:'absolute',bottom:'10%',height:'17%',left:'50%',width:'20%'}}>
      <Svg width="100%" height="100%" viewBox="0 0 60 46" preserveAspectRatio="xMinYMax meet">
        <Path d="M3 25Q24 29 48 24L43 29L11 30ZM24 25L23 1Q12 10 12 24ZM26 24L25 7Q35 11 36 23Z" fill="#112D56"/>
        <Path fill="#234479" opacity=".52" d="M10 32H45L18 34L35 36L17 39L28 41H13L24 37H8L23 35Z"/>
      </Svg>
    </View>
  </View>;
}
