import { useState } from 'react';
import { View } from 'react-native';
import { useLanguage } from './language';
import { directions } from './services';
import { amap } from './visit';
import { Button, common, GroupedList, ListRow, palette, SegmentedControl, Sheet, T } from './ui';

export function Navigate({address,from,hotel,onClose,onCopy,openUrl}: {
  address:string;from?:string;hotel?:string;onClose:()=>void;onCopy:(s:string)=>void;openUrl:(s:string)=>void;
}) {
  const zh=useLanguage()==='zh';
  const modes=['Transit','Walk','Drive'] as const;
  const [mode,pick]=useState<typeof modes[number]>('Transit');
  const appleMode={Transit:'r',Walk:'w',Drive:'d'}[mode];
  const googleMode=({Transit:'transit',Walk:'walking',Drive:'driving'} as const)[mode];
  const [start,chooseStart]=useState('now');
  const origins:{id:string;name:string;value?:string}[]=[{id:'now',name:'My location'}];
  if(from&&from!==address)origins.push({id:'prior',name:'Previous stop',value:from});
  if(hotel&&hotel!==from&&hotel!==address)origins.push({id:'stay',name:zh?'酒店':'Hotel',value:hotel});
  const current=origins.find(item=>item.id===start)??origins[0]!;
  const origin=current.value;
  return <Sheet title="Navigate" onClose={onClose}>
    <T raw selectable kind="heading" style={{lineHeight:30}}>{address}</T>
    <View style={common.wrap}>
      <Button mode="soft" icon="copy" onPress={()=>onCopy(address)}>Copy Chinese address</Button>
    </View>
    <GroupedList>
      <ListRow title="Amap (高德)" icon="pin" subtitle="Open this destination, confirm the entrance and tap directions." onPress={()=>openUrl(amap(address))}/>
    </GroupedList>
    <T kind="card">Route in another map</T>
    {origins.length>1&&<View style={{gap:9}}>
      <SegmentedControl options={origins.map(item=>item.name)} value={current.name} onChange={key=>chooseStart(origins.find(item=>item.name===key)!.id)}/>
      {!!origin&&<T raw kind="small">{zh?'从 ':'From '}{origin}</T>}
      {start==='stay'&&<T raw kind="small">{zh?'打开以下地图时会将酒店地址作为起点传给所选地图应用。':'Opening a map below shares your saved hotel address with that map as the starting point.'}</T>}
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
