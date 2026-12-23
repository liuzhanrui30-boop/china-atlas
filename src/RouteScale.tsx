import {View} from 'react-native';
import {useLanguage} from './language';
import type {rulerFor} from './mapMeasure';
import {palette} from './theme';
import {T} from './ui';

export function RouteScale({ruler}:{ruler:ReturnType<typeof rulerFor>}){
  const zh=useLanguage()==='zh';
  if(!ruler)return null;
  const {km,pixels}=ruler;
  const label=km>=1?Math.round(km)+(zh?' 公里':' km'):Math.round(km*1000)+(zh?' 米':' m');
  return <View pointerEvents="none" style={{position:'absolute',bottom:7,left:8,borderRadius:999,
      paddingHorizontal:8,paddingVertical:4,backgroundColor:palette.glassSolid,gap:1,alignItems:'center'}}>
    <T kind="small" raw style={{fontSize:12,lineHeight:16,color:palette.mapInk,fontWeight:'600'}}>{label}</T>
    <View style={{width:pixels,height:4,borderBottomWidth:1.4,borderLeftWidth:1.4,borderRightWidth:1.4,borderColor:palette.mapInk}}/>
  </View>;
}
