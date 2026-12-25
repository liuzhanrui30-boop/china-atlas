import {View} from 'react-native';
import {useLanguage} from './language';
import {T,common} from './ui';
import notices from './softwareNotices.json';

export function Licences(){
  const zh=useLanguage()==='zh';
  return <View style={common.stack}>
    <T raw kind="small">{zh?'以下是应用所用开源软件的许可原文。地图和照片的许可见下方“地图与摄影”。':
      'Original licence notices for open-source software. Map and photo licences are under Map and photographs.'}</T>
    {notices.map(({packages,text})=><View key={packages[0]} style={common.stack}>
      <T raw kind="label">{packages.join(' · ')}</T>
      <T raw selectable kind="small">{text}</T>
    </View>)}
  </View>;
}
