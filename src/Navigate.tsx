import { useState } from 'react';
import { View } from 'react-native';
import { useLanguage } from './language';
import { directions } from './services';
import { amap } from './visit';
import { Button, common, GroupedList, ListRow, palette, SegmentedControl, Sheet, T } from './ui';

export function Navigate({address,from,onClose,onCopy,openUrl}: {
  address:string;from?:string;onClose:()=>void;onCopy:(s:string)=>void;openUrl:(s:string)=>void;
}) {
  const zh=useLanguage()==='zh';
  const modes=['Transit','Walk','Drive'] as const;
  const [mode,pick]=useState<typeof modes[number]>('Transit');
  const appleMode={Transit:'r',Walk:'w',Drive:'d'}[mode];
  const googleMode=({Transit:'transit',Walk:'walking',Drive:'driving'} as const)[mode];
  const [previous,usePrevious]=useState(false);
  const origin=previous?from:undefined;
  return <Sheet title="Navigate" onClose={onClose}>
    <T raw selectable kind="heading" style={{lineHeight:30}}>{address}</T>
    <View style={common.wrap}>
      <Button mode="soft" icon="copy" onPress={()=>onCopy(address)}>Copy Chinese address</Button>
    </View>
    <GroupedList>
      <ListRow title="Amap (高德)" icon="pin" subtitle="Open this destination, confirm the entrance and tap directions." onPress={()=>openUrl(amap(address))}/>
    </GroupedList>
    <T kind="card">Route in another map</T>
    {from && <View style={common.stack}>
      <SegmentedControl options={['My location','Previous stop']} value={previous?'Previous stop':'My location'} onChange={key=>usePrevious(key==='Previous stop')}/>
      {previous && <T raw kind="small">{zh?'从 ':'From '}{from}</T>}
    </View>}
    <SegmentedControl options={modes} value={mode} onChange={pick}/>
    <GroupedList>
      <ListRow title="Apple Maps" icon="map"
        onPress={()=>openUrl('https://maps.apple.com/?daddr='+encodeURIComponent(address)+'&dirflg='+appleMode+(origin?'&saddr='+encodeURIComponent(origin):''))}/>
      <ListRow title="Google Maps" icon="map" onPress={()=>openUrl(directions(address,googleMode,origin))}/>
    </GroupedList>
    <T kind="small" style={{color:palette.muted}}>The map app handles location and live directions. Availability varies by city and network. Check the entrance before you leave.</T>
  </Sheet>;
}
