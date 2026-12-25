import {View} from 'react-native';
import type {Province} from './prefectures';
import {useLanguage} from './language';
import {Button,common,T} from './ui';

export function CitySearchHint({guess,provinces,choose}:{
  guess?:{name:string;chinese:string};provinces?:Province[];choose?:(region:Province)=>void;
}){
  const zh=useLanguage()==='zh';
  if(guess)return <T raw kind="small">{zh?'正在显示“'+guess.chinese+'”的搜索结果':'Showing results for '+guess.name}</T>;
  if(!provinces)return null;
  return <View style={common.stack} accessibilityLiveRegion="polite">
    <T raw>{zh?'还没有这座城市的攻略。可以先看看所在地区。':'No city guide yet. Explore the region instead.'}</T>
    {choose&&<View style={common.wrap}>{provinces.map(r=>
      <Button key={r.id} mode="soft" onPress={()=>choose(r)}>{zh?r.chinese:r.name}</Button>)}</View>}
  </View>;
}
