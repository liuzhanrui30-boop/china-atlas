import {View} from 'react-native';
import {useLanguage} from './language';
import type {rulerFor} from './mapMeasure';
import {T} from './ui';

export function RouteScale({ruler}:{ruler:ReturnType<typeof rulerFor>}){
  const zh=useLanguage()==='zh';
  if(!ruler)return null;
  const {km,pixels}=ruler;
  const label=km>=1?Math.round(km)+(zh?' 公里':' km'):Math.round(km*1000)+(zh?' 米':' m');
  return <View pointerEvents="none" style={{position:'absolute',bottom:7,left:8,borderRadius:7,
      paddingHorizontal:6,paddingVertical:4,backgroundColor:'rgba(255,255,255,.86)',gap:1,alignItems:'center'}}>
    <T kind="small" raw style={{fontSize:10,lineHeight:12,color:'#25415C',fontWeight:'600'}}>{label}</T>
    <View style={{width:pixels,height:4,borderBottomWidth:1.4,borderLeftWidth:1.4,borderRightWidth:1.4,borderColor:'#344761'}}/>
  </View>;
}
