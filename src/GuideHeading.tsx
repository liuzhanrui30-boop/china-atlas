import {View} from 'react-native';
import {common, IconButton, T} from './ui';

export function GuideHeading({title, name, onBack}: {title: string; name: string; onBack: () => void}) {
  return <View style={[common.row, {gap: 8, minHeight: 60}]}>
    <IconButton name="back" label="Back" onPress={onBack}/>
    <View style={{flex: 1}}>
      <T kind="small">{name}</T>
      <T kind="heading">{title}</T>
    </View>
  </View>;
}
