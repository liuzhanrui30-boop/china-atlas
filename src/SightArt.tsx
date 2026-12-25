import {tokens} from './themeTokens';
import { Image, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect } from 'react-native-svg';
import type { Place } from './catalog';
import { sightPhoto } from './sightPhotos';
import {DiscoverPhoto} from './DiscoverPhoto';

function Motif({ place }: { place: Place }) {
  if(place.outing?.park)return <G stroke={tokens.deep[0]} strokeWidth={4} fill="none">
    <Circle cx={160} cy={76} r={54}/>
    <Path d="M130 148L160 76L190 148M106 76H214M160 22V130M122 38L198 114M122 114L198 38"/>
    {[0,45,90,135,180,225,270,315].map(deg=><Circle key={deg} transform={'rotate('+deg+' 160 76)'} cx={160} cy={22} r={7} fill={tokens.orangePale[0]}/>)}
  </G>;
  if (place.interest === 'Food' || place.id.includes('market')) return <G>
    <Path d="M133 92L201 32M144 93L216 42" stroke="#783F30" strokeWidth="4" />
    <Path d="M100 87Q160 62 220 87Q206 136 160 136Q114 136 100 87" fill="#B94229" />
    <Ellipse cx="160" cy="87" rx="60" ry="10" fill="#FFF2C7" />
    <Path d="M133 72Q122 63 133 51M154 68Q144 57 154 45" stroke="white" strokeWidth="3" fill="none" />
  </G>;
  if (place.interest === 'Nature') return <G>
    <Path d="M48 127L122 51L142 71L183 25L272 127Z" fill="#31716A" />
    <Path d="M146 67L183 25L219 67L188 54L181 65L170 54Z" fill="#FFFAE5" />
    <Path d="M74 131H242L159 137L192 142H118L158 136Z" fill="#FFF6D5" />
  </G>;
  if (place.interest === 'Modern city') return <G fill="#225565">
    <Path d="M81 129V86H108V104H120V58L143 46V129H155V79H172V129H187L180 33L202 46L198 129H214V71H233V129Z" />
    <Path d="M128 66V111M193 52V99M223 82V113" stroke="#FFD685" strokeDasharray="4 5" strokeWidth="6" />
  </G>;
  return <G>
    <Path d="M124 123V78H196V123M136 76V57H184V76" fill="#B04B30" />
    <Path d="M112 59Q145 61 160 28Q175 61 208 59L194 68H126ZM94 79Q132 83 145 68H175Q188 83 226 79L208 91H112ZM112 120H208V130H112Z" fill="#203F3E" />
    <Path d="M139 91V119M160 91V119M181 91V119" stroke="#FFDA8A" strokeWidth="7" />
  </G>;
}

export function SightArt({ place, hero = false }: { place: Place; hero?: boolean }) {
  const photo = sightPhoto(place);
  // A row is named by its sight title. A late thumbnail caption must not rename it.
  if (!hero) return <View aria-hidden importantForAccessibility="no-hide-descendants"
    style={{width:62,height:68,borderRadius:10,overflow:'hidden'}}>
    <DiscoverPhoto cover={{place}}>
      {!photo && <SightArt place={place} hero/>}
    </DiscoverPhoto>
  </View>;
  const seed = [...place.id].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 997, 0);
  return <View pointerEvents="none" testID={photo?undefined:'illustration-'+place.id}
    style={StyleSheet.absoluteFill}>
    {photo ? <Image source={photo} resizeMode="cover" style={{ width: '100%', height: '100%' }} /> :
      <Svg width="100%" height="100%" viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice">
        <Rect width="320" height="180" fill={['#F5DCAD','#FAD4B6','#C6E2D8','#D1E2EA'][seed % 4]} />
        <Circle cx={seed % 2 ? 105 : 215} cy={44 + seed % 20} r="27" fill="#F7965D" />
        <Path d={'M0 89Q66 ' + seed % 80 + ' 147 97T320 72V180H0Z'} fill="#8EBAB0" />
        <Path d="M0 108Q63 69 126 103T320 90V180H0Z" fill="#5C9487" />
        <Motif place={place} />
        <Path d="M0 113Q102 153 184 134T320 120V180H0Z" fill="#1B514A" />
      </Svg>}
  </View>;
}
