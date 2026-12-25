import {Platform,View} from 'react-native';
import {useLanguage} from './language';
import {Button,T,common} from './ui';
import notices from './softwareNotices.json';
const review=Platform.OS==='android'?require('./playReviewNotice.json'):undefined;

export function Licences({openUrl}:{openUrl:(url:string)=>void}){
  const zh=useLanguage()==='zh';
  return <View style={common.stack}>
    {Platform.OS==='android'&&<>
      <T raw kind="label">{zh?'Google Play 应用内评价':'Google Play In-App Review'}</T>
      <T raw selectable kind="small">{review.module}</T>
      <T raw selectable kind="small">{review.artifact}</T>
      <Button mode="row" icon="external" onPress={()=>openUrl(review.terms)}>
        {zh?'Google Play Core SDK 条款':'Google Play Core SDK terms'}</Button>
    </>}
    <T raw kind="small">{zh?'以下是应用所用开源软件的许可原文。地图和照片的许可见下方“地图与摄影”。':
      'Original licence notices for open-source software. Map and photo licences are under Map and photographs.'}</T>
    {notices.map(({packages,text})=><View key={packages[0]} style={common.stack}>
      <T raw kind="label">{packages.join(' · ')}</T>
      <T raw selectable kind="small">{text}</T>
    </View>)}
  </View>;
}
