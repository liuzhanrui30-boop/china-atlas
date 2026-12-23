import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { Icon, palette, type IconName } from './ui';

const useGradient = () => 'art'+useId().replace(/[^a-z0-9_-]/gi,'');
const colors = {
  blue:['#418DFF','#0957CF'], teal:['#20B8AE','#007F87'], amber:['#FFAD42','#DC601C'],
  red:['#FF776C','#D62F48'], green:['#3BC887','#058361'], indigo:['#9380FF','#554AC7'],
  rose:['#FF7898','#E53167'], sky:['#57BFFF','#1477DB'],
} as const;
type Tone = keyof typeof colors;

// Compact, decorative symbols. Each surrounding control provides its own accessible name.
export function ToolGlyph({icon,tone='blue',size=35}:{icon:IconName;tone?:Tone;size?:number}){
  const id=useGradient(), [light,deep]=colors[tone];
  return <View aria-hidden pointerEvents="none" style={{width:size,height:size,alignItems:'center',justifyContent:'center',marginRight:3}}>
    <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
      <Defs><LinearGradient id={id} x1="0" y1="0" x2=".2" y2="1"><Stop stopColor={light}/><Stop offset="1" stopColor={deep}/></LinearGradient></Defs>
      <Rect width={size} height={size} rx={size*.28} fill={'url(#'+id+')'}/>
    </Svg>
    <View style={{zIndex:1}}><Icon name={icon} size={size*.58} color="#FFF"/></View>
  </View>;
}

export type ToolArt = 'language'|'help'|'passport'|'apps';
export function TravelSymbol({kind,wide}:{kind:ToolArt;wide:boolean}){
  const id=useGradient(), warm=kind==='help';
  const [light,dark]=colors[warm?'amber':kind==='passport'?'indigo':'blue'];
  return <View aria-hidden pointerEvents="none">
    <Svg width={wide?99:76} height={wide?80:61} viewBox="0 0 96 76">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2=".32" y2="1">
          <Stop stopColor={light}/><Stop offset="1" stopColor={dark}/>
        </LinearGradient>
        <LinearGradient id={id+'w'} x1="0" y1="0" x2=".2" y2="1">
          <Stop stopColor="#FFF"/><Stop offset="1" stopColor={warm?'#FFE6C1':'#D3E9FF'}/>
        </LinearGradient>
      </Defs>
      {kind==='language' && <>
        <G rotation={-8} origin="33,31">
          <Path d="M9 20Q9 8 22 8H51Q64 8 64 21V39Q64 51 51 51H32L18 60V50Q9 49 9 39Z" fill="#5B9EE0" opacity=".23" y={3}/>
          <Path d="M9 20Q9 8 22 8H51Q64 8 64 21V39Q64 51 51 51H32L18 60V50Q9 49 9 39Z" fill={'url(#'+id+')'}/>
          <Path d="M24 39L32 18H35L43 39M27 32H40" stroke="#FFF" fill="none" strokeLinecap="round" strokeLinejoin="round" strokeWidth={3.6}/>
        </G>
        <G rotation={9} origin="62,46">
          <Path d="M39 37Q39 26 51 26H76Q87 26 87 37V52Q87 62 77 63V71L65 63H51Q39 63 39 52Z" fill="#508ED2" opacity=".25" y={3}/>
          <Path d="M39 37Q39 26 51 26H76Q87 26 87 37V52Q87 62 77 63V71L65 63H51Q39 63 39 52Z" fill="#FFF"/>
          <Path d="M61 34L63 37M52 39H74M57 40Q61 51 73 55M69 40Q65 51 53 55" stroke="#105FC2" strokeWidth={2.7} strokeLinecap="round" fill="none"/>
        </G>
      </>}
      {kind==='help' && <G transform="rotate(-18 47 39)">
        <Circle cx={47} cy={41} r={33} fill="none" stroke="#E79C57" strokeWidth={2.5}/>
        <Circle cx={47} cy={40} r={22} fill="none" stroke="#D7752A" strokeWidth={18}/>
        <Circle cx={47} cy={36} r={22} fill="none" stroke={'url(#'+id+')'} strokeWidth={18}/>
        <Circle cx={47} cy={36} r={22} fill="none" stroke={'url(#'+id+'w)'} strokeWidth={18} strokeDasharray={[15,19.56]} strokeDashoffset={7.5}/>
        <Path d="M22 29A26 26 0 0 1 73 36" stroke="#FFF" strokeOpacity={.56} fill="none" strokeWidth={2.6} strokeLinecap="round"/>
      </G>}
      {kind==='passport' && <G transform="rotate(9 48 38)">
        <Rect x={26} y={6} width={47} height={63} rx={6} fill="#A3B0E7"/>
        <Rect x={24} y={5} width={47} height={62} rx={6} fill="#FFF"/>
        <Rect x={21} y={7} width={48} height={62} rx={6} fill={'url(#'+id+')'}/>
        <G stroke="#FFF3C5" fill="none" strokeWidth={1.7}>
          <Circle cx={46} cy={33} r={13}/><Path d="M33 33H59M46 20Q33 33 46 46Q59 33 46 20M36 25Q46 30 56 25M36 41Q46 36 56 41"/>
          <Path strokeWidth={3.5} strokeLinecap="round" d="M37 55H55"/>
        </G>
      </G>}
      {kind==='apps' && <G transform="rotate(-8 48 38)">
        <Rect x={16} y={7} width={29} height={29} rx={8} fill="#1FBD85"/><Rect x={50} y={7} width={29} height={29} rx={8} fill="#FF9642"/>
        <Rect x={16} y={41} width={29} height={29} rx={8} fill="#2778ED"/><Rect x={50} y={41} width={29} height={29} rx={8} fill="#8465E1"/>
        <Path fill="#FFF" d="M23 21A8 7 0 1 1 31 28H29L25 31L26 27Q23 26 23 21M56 24L74 14L66 31L64 24Z"/>
        <Path d="M25 49L30 55L36 49M25 55H36M25 59H36M30 55V63M58 53Q65 47 72 53M61 57Q65 54 69 57M65 61H65.3" stroke="#FFF" strokeWidth={2.5} strokeLinecap="round" fill="none"/>
      </G>}
    </Svg>
  </View>;
}

// A small screen-printed landscape behind the assistant's welcome. The text remains native.
export function RiverScene(){
  const id=useGradient();
  return <View pointerEvents="none" aria-hidden style={[StyleSheet.absoluteFill,{overflow:'hidden',backgroundColor:'#E5F3FF'}]}>
    <Svg width="100%" height="100%" viewBox="0 0 390 192" preserveAspectRatio="none">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2=".05" y2="1"><Stop stopColor="#D9EDFF"/><Stop offset=".65" stopColor="#F8FBFE"/><Stop offset="1" stopColor="#CAE6FE"/></LinearGradient>
      </Defs>
      <Rect width="390" height="192" fill={'url(#'+id+')'}/>
      <Path fill="#CAE6F9" d="M0 167 Q37 135 60 148 T125 143 Q138 125 152 135 T182 146 Q213 143 230 115 T255 113 Q263 122 290 106 L390 83V192H0Z"/>
      <Path fill="#A7D5F5" d="M0 170 Q33 150 55 156 T125 161 Q142 142 155 149 Q173 154 192 141 T238 127 Q268 119 291 117 L390 113V192H0Z"/>
      <Path fill="#DDF1FB" d="M0 161 Q92 153 230 151L390 143V192H0Z"/>
      <Path fill="#A2D6F4" d="M0 167 L205 154 L101 166 L261 163 L143 183L320 182V192H0Z"/>
      <Path fill="#67ABDD" d="M0 160 Q20 146 46 160 T140 176L64 177L160 192H0Z"/>
      <Path fill="#347AC4" d="M0 172 Q37 175 64 192H0Z"/>
      <Path stroke="#FFF" opacity=".85" strokeLinecap="round" strokeWidth={1.8} d="M85 165L132 164M124 170H155M176 175H245M159 183H191M78 181H105"/>
    </Svg>
    <View style={{position:'absolute',bottom:0,right:0,height:'100%',width:'53%'}}>
      <Svg width="100%" height="100%" viewBox="0 0 206 192" preserveAspectRatio="xMaxYMax meet">
        <Defs>
          <LinearGradient id={id+'s'} x1="0" y1="0" x2=".25" y2="1"><Stop stopColor="#FFB34A"/><Stop offset="1" stopColor="#FFDF9C"/></LinearGradient>
          <LinearGradient id={id+'m'} x1="0" y1="0" x2=".4" y2="1"><Stop stopColor="#3887CB"/><Stop offset="1" stopColor="#103F93"/></LinearGradient>
        </Defs>
        <Circle cx={112} cy={63} r={32} fill={'url(#'+id+'s)'}/>
        <Path d="M52 73Q75 69 84 73H146Q117 78 52 73M110 50Q150 44 174 50Z" fill="#FFFFFF" opacity=".74"/>
        <Path fill="#BDDCF7" d="M0 141Q18 138 36 120Q49 92 59 109L66 106Q76 75 83 91T103 108Q119 83 125 95Q136 114 141 102Q161 59 176 77L206 55V150Z"/>
        <Path fill="#75B1E1" d="M17 148Q52 128 61 139Q83 126 92 111Q105 90 115 105L124 114Q139 78 147 94Q161 79 166 89Q190 48 206 44V147Z"/>
        <Path fill="#448CCA" d="M75 151Q102 142 113 125T134 123Q159 112 171 95T206 74V167Z"/>
        <G fill="#174F92">
          <Path d="M146 110H168L169 131H145ZM147 97H167V108H147ZM149 85H165V97H149ZM151 74H163V86H151Z"/>
          {[0,1,2,3].map(i=><G key={i} transform={'translate(157 '+(75+i*12)+') scale('+(1+i*.21)+')'}>
            <Path d="M0 -8 Q4 -2 15 -1L14 -3Q14 2 9 2H-9Q-14 2 -14 -3L-15 -1Q-4 -2 0 -8"/>
            <Path stroke="#FFD397" strokeWidth={1.7} d="M-4 3V6M0 3V6M4 3V6"/>
          </G>)}
          <Path d="M156 69L157 55L158 69Z"/>
          <Circle cx={157} cy={62} r={1.6}/>
        </G>
        <Path fill={'url(#'+id+'m)'} d="M35 168Q64 157 79 158Q79 153 86 152Q103 153 116 135Q122 123 129 127Q140 109 151 123Q165 122 171 114Q178 105 188 107Q188 98 198 100L206 92V192H19L110 180L73 177L106 173Z"/>
        <Path fill="#174787" d="M73 192Q125 182 146 165Q159 145 175 154L206 128V192Z"/>
        <G transform="translate(8 -8)" stroke="#3476AF" fill="none" strokeLinecap="round" strokeWidth={1.9}>
          <Path d="M39 53Q46 50 51 56Q53 49 60 48M67 35Q72 33 75 37Q77 32 82 32M29 36Q34 36 37 40Q40 36 44 37"/>
        </G>
      </Svg>
    </View>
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
