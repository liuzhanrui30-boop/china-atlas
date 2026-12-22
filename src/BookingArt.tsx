import {useId} from 'react';
import {StyleSheet,useWindowDimensions,View} from 'react-native';
import Svg,{Circle,Defs,G,LinearGradient,Path,Rect,Stop} from 'react-native-svg';
import type {BookingKind} from './bookings';
import type {IconName} from './ui';

export const bookingStyle:Record<BookingKind,{en:string;zh:string;icon:IconName;ink:string;sky:string;air:string}>={
  train:{en:'Train',zh:'火车',icon:'train',ink:'#0C3978',sky:'#457CC9',air:'#9ADDFA'},
  flight:{en:'Flight',zh:'航班',icon:'plane',ink:'#25356E',sky:'#6367C7',air:'#FFC9CF'},
  entry:{en:'Entry',zh:'门票',icon:'ticket',ink:'#064C54',sky:'#16968F',air:'#B9EFE0'},
  stay:{en:'Hotel',zh:'住宿',icon:'bed',ink:'#3C275E',sky:'#9770BE',air:'#F4C1A8'},
  meal:{en:'Dining',zh:'用餐',icon:'food',ink:'#782A2A',sky:'#CD6357',air:'#FFE1A3'},
  other:{en:'Other',zh:'其他',icon:'time',ink:'#1E4073',sky:'#397EBA',air:'#B4D8FF'},
};

// Original illustration. A ticket-shaped note never displays a barcode,
// a vendor logo or any mark that might be mistaken for proof of purchase.
export function BookingArt({kind='train'}:{kind?:BookingKind}){
  const id='atlaspass'+useId().replace(/[^a-zA-Z0-9]/g,'');
  const {ink,sky,air}=bookingStyle[kind];
  const {width,fontScale}=useWindowDimensions();
  const narrow=width/fontScale<365;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:ink,overflow:'hidden'}]}>
    <Svg width="100%" height="100%" viewBox="0 0 364 167" preserveAspectRatio="xMaxYMid slice">
      <Defs>
        <LinearGradient id={id} x1="15%" y1="16%" x2="96%" y2="40%">
          <Stop offset="0%" stopColor={ink}/><Stop offset="68%" stopColor={sky}/><Stop offset="100%" stopColor={air}/>
        </LinearGradient>
        <LinearGradient id={id+'f'} x1="30%" y1="40%" x2="100%" y2="45%">
          <Stop offset="0%" stopColor={ink} stopOpacity=".89"/><Stop offset="66%" stopColor={ink} stopOpacity=".56"/>
          <Stop offset="100%" stopColor={ink} stopOpacity=".04"/>
        </LinearGradient>
      </Defs>
      <Rect width={364} height={168} fill={'url(#'+id+')'}/>
      <Circle cx={314} cy={53} r={41} fill="#fff" fillOpacity=".14"/>
      <Circle cx={314} cy={53} r={29} fill="#FFF1CA"/>
      <Path d="M191 90L242 54L281 76L322 49L364 65V167H191Z" fill={air}/>
      <Path d="M118 113L233 69L277 82L304 71L313 76L348 55L364 50V169H118Z" fill={sky} opacity=".76"/>
      <Path d="M160 114L277 85L315 104L364 78V168H160Z" fill={ink} fillOpacity=".56"/>
      <Path d="M150 141Q250 97 327 115L365 92V168H150Z" fill={ink} fillOpacity=".72"/>
      {kind==='flight'?<G transform="translate(299 50) rotate(-20)">
        <Path d="M-39 2L-47-12L-41-13L-29-3L-7-5L-22-33L-15-33L8-6L29-6Q45-3 41 1Q36 5 20 5L7 5L-17 31H-24L-9 5L-33 5Z" fill="#fff"/>
      </G>:kind==='train'?<G transform={narrow?'translate(57 -7)':'translate(24 -2)'}>
        <Path d="M196 141L364 111M231 136V168M292 125V168M347 115V168" fill="none" stroke={ink} strokeWidth={6}/>
        <Path d="M241 119L364 93V111L241 134L217 135Q205 128 241 119Z" fill="#ECFAFF"/>
        <Path d="M232 124Q245 119 265 117L258 123L226 129Z" fill={ink}/>
        <Path d="M218 134L364 106" stroke="#EB5747" strokeWidth={1.55} fill="none"/>
        {Array.from({length:8},(_,i)=><Rect key={i} x={272+i*12} y={115-i*2.45} width={8} height={4} rx={1.6} fill={ink} transform={'rotate(-11 '+(272+i*12)+' '+(115-i*2.45)+')'}/>)}
      </G>:<G fill={ink}>
        <Path d="M307 61L309 75Q322 90 341 88L333 94L321 96V103Q336 113 348 109L340 116L324 119V145H291V119L276 116L268 109Q282 113 295 103V96L284 94L275 88Q293 90 306 75Z"/>
        <Path d="M299 97H317V104H299ZM298 120H318V133H298Z" fill={air}/>
        <Path d="M189 167L251 149L278 145L303 133L327 137L365 119V168Z"/>
      </G>}
      <Rect width={364} height={168} fill={'url(#'+id+'f)'}/>
    </Svg>
  </View>;
}
